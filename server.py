"""Small, dependency-free coffee recipe server."""
import re
from contextlib import contextmanager
import hmac
import hashlib
import json
import os
import secrets
import time
import unicodedata
from http.cookies import SimpleCookie, CookieError
from pathlib import Path
import sqlite3
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse
from xml.etree import ElementTree

ROOT = Path(__file__).parent
DB_PATH = Path(os.environ.get('DB_PATH', ROOT / 'data' / 'coffee.sqlite3'))
USERNAME = os.environ.get('APP_USERNAME', '')
PASSWORD = os.environ.get('APP_PASSWORD', '')
API_TOKEN = os.environ.get('APP_API_TOKEN', '')
ACCENTS = ('rose', 'lime', 'sky', 'honey', 'lavender', 'cream', 'coral', 'teal')
LEGACY_ACCENTS = {'pearl': 'cream', 'yellow': 'honey', 'orange': 'coral', 'red': 'rose', 'burgundy': 'rose', 'forest': 'lime', 'blue': 'sky', 'indigo': 'lavender', 'plum': 'lavender'}
COFFEE_FIELDS = ('roaster', 'country', 'region', 'variety', 'process', 'roast', 'tasting_notes')
# Only top level scenes in the bundled artwork are selectable. Inner SVG parts stay private.
ILLUSTRATIONS = frozenset(node.attrib['id'] for node in
    ElementTree.parse(ROOT / 'static/menu/coffee.svg').findall('{http://www.w3.org/2000/svg}g'))
SESSION_SECONDS = 30 * 24 * 60 * 60
COOKIE_NAME = 'coffee_session'


def credential_fingerprint():
    return hashlib.sha256(json.dumps([USERNAME, PASSWORD], ensure_ascii=False).encode()).hexdigest()


def default_accent(coffee_id):
    return ACCENTS[(coffee_id - 1) % 5]


SEED = {
    'volume': 500, 'dose': 30, 'temperature': 91,
    'grind': 'Timemore C3S · 17 klików od zera',
    'dripper': 'Hario V60 02 lub 03', 'method': '4:6',
    'duration': '4:00 do 4:40', 'yield': '440 do 450 ml',
    'pours': [
        {'time': '0:00 do 0:15', 'amount': 75},
        {'time': '0:50 do 1:07', 'amount': 125},
        {'time': '1:40 do 1:55', 'amount': 100},
        {'time': '2:30 do 2:45', 'amount': 100},
        {'time': '3:20 do 3:35', 'amount': 100},
    ],
    'steps': [
        'Dokładnie przepłucz filtr i rozgrzej V60 oraz serwer.',
        'Wsyp 30 g kawy zmielonej na 17 klikach i wyrównaj złoże.',
        'Pierwsze 75 g nalej spokojną spiralą. Wykonaj jeden bardzo delikatny obrót dripperem, aby równomiernie zwilżyć kawę.',
        'Następne zalania wykonuj cienkim strumieniem, głównie w środkowych ⅔ złoża. Nie polewaj papieru.',
        'Przed kolejnym zalaniem pozwól, aby poziom wody wyraźnie opadł. Nie musisz czekać na całkowite osuszenie złoża.',
        'Po ostatnim zalaniu nie mieszaj. Zdejmij V60 w czasie 4:00 do 4:40, gdy strumień przejdzie w wolne kapanie.',
        'Zamieszaj napar w serwerze i zaczekaj 4 do 5 minut przed piciem.',
    ],
    'notes': 'Podział 75 + 125 g kieruje smak w stronę słodyczy, a trzy końcowe zalania po 100 g zwiększają aromat i intensywność. Większa porcja ma zachować słodycz i uniknąć kwaśnego, zbyt słabego naparu z pierwszej próby. Część wody zostaje w kawie.',
}


@contextmanager
def connect():
    db = sqlite3.connect(DB_PATH, timeout=10)
    db.row_factory = sqlite3.Row
    db.execute('PRAGMA foreign_keys = ON')
    try:
        with db:
            yield db
    finally:
        db.close()


def init_db():
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    with connect() as db:
        db.executescript('''
            CREATE TABLE IF NOT EXISTS coffees (
                id INTEGER PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL DEFAULT ''
            );
            CREATE TABLE IF NOT EXISTS recipes (
                id INTEGER PRIMARY KEY, coffee_id INTEGER NOT NULL REFERENCES coffees(id) ON DELETE CASCADE,
                data TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS migrations (name TEXT PRIMARY KEY);
            CREATE TABLE IF NOT EXISTS coffee_versions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
                label TEXT NOT NULL, revision TEXT NOT NULL, data TEXT NOT NULL,
                coffee_count INTEGER NOT NULL, recipe_count INTEGER NOT NULL
            );
            CREATE TABLE IF NOT EXISTS brew_events (
                id TEXT PRIMARY KEY, coffee_id INTEGER NOT NULL, at INTEGER NOT NULL
            );
            CREATE INDEX IF NOT EXISTS brew_events_time ON brew_events(at);
            CREATE TABLE IF NOT EXISTS grinder_memory (
                singleton INTEGER PRIMARY KEY CHECK(singleton=1), data TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS menu_link (
                singleton INTEGER PRIMARY KEY CHECK(singleton=1), token TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS sessions (
                token_hash TEXT PRIMARY KEY, expires REAL NOT NULL, fingerprint TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS login_attempts (
                address TEXT PRIMARY KEY, count INTEGER NOT NULL, started REAL NOT NULL
            );
        ''')
        # Older versions seeded a real coffee. Keep those rows and prevent a
        # rollback from inserting a sample into an intentionally empty library.
        db.execute("INSERT OR IGNORE INTO migrations VALUES ('seed')")
        columns = {row['name'] for row in db.execute('PRAGMA table_info(coffees)')}
        if 'accent' not in columns:
            db.execute("ALTER TABLE coffees ADD COLUMN accent TEXT NOT NULL DEFAULT 'rose'")
            for row in db.execute('SELECT id FROM coffees').fetchall():
                db.execute('UPDATE coffees SET accent=? WHERE id=?', (default_accent(row['id']), row['id']))
        if 'info' not in columns:
            db.execute("ALTER TABLE coffees ADD COLUMN info TEXT NOT NULL DEFAULT '{}'")
        # Older/imported SQLite schemas may not have the cascade constraint.
        db.execute('DELETE FROM recipes WHERE NOT EXISTS (SELECT 1 FROM coffees WHERE coffees.id=recipes.coffee_id)')
        record_version(db, 'Stan początkowy')



def get_coffees(db):
    coffees = []
    for row in db.execute('SELECT * FROM coffees ORDER BY name COLLATE NOCASE'):
        coffee = dict(row)
        info = json.loads(coffee.pop('info'))
        coffee.update({key: info.get(key, '') for key in COFFEE_FIELDS})
        if 'illustration' in info:
            coffee['illustration'] = info['illustration']
        if 'out_of_stock' in info:
            coffee['out_of_stock'] = info['out_of_stock']
        coffee['recipes'] = []
        coffees.append(coffee)
    by_id = {c['id']: c for c in coffees}
    for row in db.execute('SELECT * FROM recipes'):
        if row['coffee_id'] in by_id:
            by_id[row['coffee_id']]['recipes'].append(json.loads(row['data']) | {'id': row['id']})
    for coffee in coffees:
        coffee['recipes'].sort(key=lambda r: (r['volume'], r['id']))
    return coffees


def guest_menu(db):
    # This projection is independent of the private collection and its revisions.
    # Never join recipes or pass through arbitrary fields from the info JSON.
    menu = []
    for row in db.execute('SELECT name, description, accent, info FROM coffees ORDER BY name COLLATE NOCASE'):
        info = json.loads(row['info'])
        if info.get('out_of_stock'):
            continue
        accent = LEGACY_ACCENTS.get(row['accent'], row['accent'])
        illustration = info.get('illustration')
        menu.append({'name': row['name'], 'description': row['description'],
                     'accent': accent if accent in ACCENTS else 'rose',
                     **({'illustration': illustration} if isinstance(illustration, str) and illustration in ILLUSTRATIONS else {}),
                     **{field: info.get(field, '') for field in COFFEE_FIELDS}})
    return menu


def brew_snapshot(db):
    cutoff = int(time.time() * 1000) - 14 * 86400000
    db.execute('DELETE FROM brew_events WHERE at < ? OR coffee_id NOT IN (SELECT id FROM coffees)', (cutoff,))
    return {'events': [dict(row) for row in db.execute('SELECT * FROM brew_events ORDER BY at, id')]}


def save_brews(db, events):
    if not isinstance(events, list) or len(events) > 500:
        raise ValueError('Maksymalnie 500 zaparzeń w jednym żądaniu.')
    now = int(time.time() * 1000)
    validated = []
    for event in events:
        if not isinstance(event, dict) or set(event) != {'id', 'coffee_id', 'at'}:
            raise ValueError('Nieprawidłowe zaparzenie.')
        event_id = string(event['id'], 'identyfikator zaparzenia', True, 80)
        if not re.fullmatch(r'[A-Za-z0-9_-]{16,80}', event_id, flags=re.ASCII):
            raise ValueError('Nieprawidłowy identyfikator zaparzenia.')
        coffee_id = number(event['coffee_id'], 'kawa', 1, 2**53-1)
        at = number(event['at'], 'czas zaparzenia', 0, now + 60000)
        if not isinstance(coffee_id, int) or not isinstance(at, int):
            raise ValueError('Id i czas muszą być liczbami całkowitymi.')
        validated.append((event_id, coffee_id, min(at, now)))
    for event_id, coffee_id, at in validated:
        if at >= now - 14 * 86400000 and db.execute('SELECT 1 FROM coffees WHERE id=?', (coffee_id,)).fetchone():
            db.execute('INSERT OR IGNORE INTO brew_events VALUES (?, ?, ?)', (event_id, coffee_id, at))
    return brew_snapshot(db)


def string(value, name, required=False, limit=10000):
    if not isinstance(value, str) or len(value) > limit or (required and not value.strip()):
        raise ValueError(f'Nieprawidłowe pole: {name}.')
    return value.strip()


def number(value, name, minimum, maximum):
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not minimum <= value <= maximum:
        raise ValueError(f'Pole {name}: wpisz liczbę od {minimum} do {maximum}.')
    return value


def validate_timeline(value):
    if not isinstance(value, list) or len(value) > 100:
        raise ValueError('Maksymalnie 100 działań.')
    def seconds(value):
        if not isinstance(value, str) or not re.fullmatch(r'(?:[0-9]{1,3}:[0-5][0-9]:[0-5][0-9]|[0-9]{1,3}:[0-5][0-9])', value, flags=re.ASCII):
            raise ValueError('Podaj czas w formacie m:ss lub h:mm:ss.')
        parts = list(map(int, value.split(':')))
        return parts[-2] * 60 + parts[-1] + (parts[0] * 3600 if len(parts) == 3 else 0)
    def clock(value):
        return f'{value // 3600}:{value // 60 % 60:02d}:{value % 60:02d}' if value >= 3600 else f'{value // 60}:{value % 60:02d}'
    result = []
    for step in value:
        if not isinstance(step, dict) or step.get('action') not in ('pour', 'stir', 'wait', 'press', 'dilute', 'filter', 'serve', 'other'):
            raise ValueError('Nieznane działanie.')
        start = seconds(step.get('start'))
        end = seconds(step['end']) if step.get('end') else None
        if end is not None and end < start:
            raise ValueError('Koniec działania musi być po początku.')
        item = {'start': clock(start), 'end': clock(end) if end is not None else '', 'action': step['action'],
                'detail': string(step.get('detail', ''), 'opis działania', step['action'] == 'other', 300)}
        if step['action'] in ('pour', 'dilute'):
            item['amount'] = number(step.get('amount'), 'ilość wody', .1, 10000)
        result.append(item)
    return sorted(result, key=lambda item: seconds(item['start']))


def validate_recipe(data):
    if 'timeline' in data:
        timeline = validate_timeline(data['timeline'])
        data = data | {'timeline': timeline, 'pours': [
            {'time': step['start'] + ('–' + step['end'] if step['end'] else ''), 'amount': step['amount']}
            for step in timeline if step['action'] == 'pour']}
    result = {key: number(data.get(key), label, low, high) for key, label, low, high in [
        ('volume', 'woda', 1, 10000), ('dose', 'kawa', 0.1, 1000), ('temperature', 'temperatura', 0, 100)]}
    for key in ['grind', 'dripper', 'method', 'duration', 'yield', 'notes']:
        result[key] = string(data.get(key, ''), key, limit=10000 if key == 'notes' else 300)
    pours = data.get('pours', [])
    steps = data.get('steps', [])
    if not isinstance(pours, list) or len(pours) > 50 or not isinstance(steps, list) or len(steps) > 100:
        raise ValueError('Zbyt wiele zalań lub kroków.')
    result['pours'] = []
    for pour in pours:
        if not isinstance(pour, dict):
            raise ValueError('Nieprawidłowe zalanie.')
        result['pours'].append({'time': string(pour.get('time'), 'czas zalania', True, 100),
                                'amount': number(pour.get('amount'), 'ilość zalania', 0.1, 10000)})
    if pours and abs(sum(p['amount'] for p in result['pours']) - result['volume']) > 0.01:
        raise ValueError('Suma zalań musi być równa ilości wody.')
    result['steps'] = [string(step, 'krok przygotowania', True, 3000) for step in steps]
    if 'title' in data:
        title = string(data['title'], 'nazwa przepisu', limit=120)
        if title:
            result['title'] = title
    if 'brewer' in data:
        if data['brewer'] not in ('pour_over', 'aeropress', 'french_press', 'cold_brew', 'other'):
            raise ValueError('Nieznany sposób parzenia.')
        result['brewer'] = data['brewer']
    if 'aeropress' in data:
        aero = data['aeropress']
        inferred = 'aeropress' in (data.get('method', '') + ' ' + data.get('dripper', '')).lower().replace(' ', '')
        if (data.get('brewer') != 'aeropress' and not (not data.get('brewer') and inferred)) or not isinstance(aero, dict):
            raise ValueError('Pola AeroPress wymagają metody AeroPress.')
        if aero.get('position', 'standard') not in ('standard', 'inverted'):
            raise ValueError('Nieprawidłowe ułożenie AeroPressu.')
        result['aeropress'] = {'position': aero.get('position', 'standard'),
            'press_start': string(aero.get('press_start', ''), 'początek przeciskania', limit=100),
            'press_duration': string(aero.get('press_duration', ''), 'czas przeciskania', limit=100),
            'dilution': number(aero.get('dilution', 0), 'dolewka', 0, 10000)}
    if 'timeline' in data and 'aeropress' in result:
        presses = [step for step in data['timeline'] if step['action'] == 'press']
        aero = result['aeropress']
        aero['press_start'] = presses[0]['start'] if presses else ''
        aero['press_duration'] = ''
        if len(presses) == 1 and presses[0]['end']:
            def seconds(value):
                parts = list(map(int, value.split(':')))
                return parts[-2] * 60 + parts[-1] + (parts[0] * 3600 if len(parts) == 3 else 0)
            duration = seconds(presses[0]['end']) - seconds(presses[0]['start'])
            aero['press_duration'] = f'{duration // 3600}:{duration // 60 % 60:02d}:{duration % 60:02d}' if duration >= 3600 else f'{duration // 60}:{duration % 60:02d}'
        aero['dilution'] = number(sum(step['amount'] for step in data['timeline'] if step['action'] == 'dilute'), 'dolewka', 0, 10000)
    if 'timeline' in data:
        result['timeline'] = data['timeline']
    return result


def validate_coffee(data):
    illustration = data.get('illustration', 'auto')
    if not isinstance(illustration, str) or (illustration != 'auto' and illustration not in ILLUSTRATIONS):
        raise ValueError('Wybierz ilustrację z biblioteki.')
    if 'out_of_stock' in data and not isinstance(data['out_of_stock'], bool):
        raise ValueError('Dostępność kawy musi być wartością true lub false.')
    accent = data.get('accent', 'rose')
    if not isinstance(accent, str) or (accent not in ACCENTS and accent not in LEGACY_ACCENTS):
        raise ValueError('Wybierz kolor z dostępnej palety.')
    return {**({'illustration': illustration} if 'illustration' in data else {}),
            **({'out_of_stock': data['out_of_stock']} if 'out_of_stock' in data else {}), 'name': string(data.get('name'), 'nazwa kawy', True, 120),
            'description': string(data.get('description', ''), 'opis', limit=1000),
            'accent': accent,
            **{key: string(data.get(key, ''), key, limit=300) for key in COFFEE_FIELDS}}


def coffee_key(name):
    return ' '.join(unicodedata.normalize('NFKC', name).lower().split())


def coffee_values(coffee):
    return (coffee['name'], coffee['description'], coffee['accent'],
            json.dumps({key: coffee[key] for key in (*COFFEE_FIELDS, 'out_of_stock', 'illustration') if key in coffee}, ensure_ascii=False))


def snapshot(db):
    # Coffee rows and their recipes must come from the same database snapshot.
    if not db.in_transaction:
        db.execute('BEGIN')
    coffees = get_coffees(db)
    def digest(collection):
        canonical = sorted((c | {'recipes': sorted(c['recipes'], key=lambda r: r['id'])} for c in collection), key=lambda c: c['id'])
        return hashlib.sha256(json.dumps(canonical, sort_keys=True, ensure_ascii=False).encode()).hexdigest()
    # Allows an older offline client to migrate pending changes without losing them.
    legacy = [{key: c[key] for key in ('id', 'name', 'description', 'recipes')} for c in coffees]
    return {'coffees': coffees, 'revision': digest(coffees), 'legacyRevision': digest(legacy)}


def record_version(db, label):
    current = snapshot(db)
    last = db.execute('SELECT revision FROM coffee_versions ORDER BY id DESC LIMIT 1').fetchone()
    if last and last['revision'] == current['revision']:
        return
    db.execute('INSERT INTO coffee_versions(label, revision, data, coffee_count, recipe_count) VALUES (?, ?, ?, ?, ?)',
               (label, current['revision'], json.dumps(current['coffees'], ensure_ascii=False), len(current['coffees']),
                sum(len(c['recipes']) for c in current['coffees'])))
    db.execute('DELETE FROM coffee_versions WHERE id NOT IN (SELECT id FROM coffee_versions ORDER BY id DESC LIMIT 20)')


def validate_snapshot(coffees):
    if not isinstance(coffees, list) or len(coffees) > 1000:
        raise ValueError('Nieprawidłowa kolekcja kaw (maksymalnie 1000).')
    result, coffee_ids, recipe_ids = [], set(), set()
    def identifier(value, used):
        if isinstance(value, bool) or not isinstance(value, int) or not 1 <= value < 2**53 or value in used:
            raise ValueError('Nieprawidłowy lub powtórzony identyfikator.')
        used.add(value)
        return value
    for coffee in coffees:
        if not isinstance(coffee, dict):
            raise ValueError('Nieprawidłowa kawa.')
        item = validate_coffee(coffee) | {'id': identifier(coffee.get('id'), coffee_ids), 'recipes': []}
        recipes = coffee.get('recipes', [])
        if not isinstance(recipes, list) or len(recipes) > 100:
            raise ValueError('Maksymalnie 100 przepisów na kawę.')
        for recipe in recipes:
            if not isinstance(recipe, dict):
                raise ValueError('Nieprawidłowy przepis.')
            item['recipes'].append(validate_recipe(recipe) | {'id': identifier(recipe.get('id'), recipe_ids)})
        result.append(item)
    return result


def grinder_snapshot(db):
    row = db.execute('SELECT data FROM grinder_memory WHERE singleton=1').fetchone()
    items = json.loads(row['data']) if row else []
    revision = hashlib.sha256(json.dumps(items, ensure_ascii=False, sort_keys=True).encode()).hexdigest()
    return {'grinders': items, 'revision': revision}


def validate_grinders(items):
    if not isinstance(items, list) or len(items) > 20:
        raise ValueError('Maksymalnie 20 młynków.')
    result, names = [], set()
    for item in items:
        if not isinstance(item, dict):
            raise ValueError('Nieprawidłowy młynek.')
        name = string(item.get('name'), 'nazwa młynka', True, 120)
        setting = string(item.get('setting'), 'ustawienie młynka', True, 180)
        label = string(item.get('label', ''), 'nazwa wyświetlana', False, 120)
        keys = {coffee_key(name), coffee_key(label or name)}
        if keys & names:
            raise ValueError('Ten młynek jest na liście więcej niż raz.')
        names.update(keys)
        result.append({'name': name, 'setting': setting, **({'label': label} if label else {})})
    return sorted(result, key=lambda item: coffee_key(item['name']))


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT / 'static'), **kwargs)

    def end_headers(self):
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('X-Frame-Options', 'DENY')
        self.send_header('Referrer-Policy', 'same-origin')
        self.send_header('Content-Security-Policy', "default-src 'self'; style-src 'self'; font-src 'self'; script-src 'self'; img-src 'self' data:; connect-src 'self'; manifest-src 'self'; worker-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'")
        self.send_header('Cache-Control', 'no-store' if self.path.startswith('/api/') else 'no-cache')
        super().end_headers()

    def session_token(self):
        try:
            cookie = SimpleCookie()
            cookie.load(self.headers.get('Cookie', ''))
            value = cookie.get(COOKIE_NAME)
            return value.value if value else ''
        except CookieError:
            return ''

    def authenticated(self):
        if not PASSWORD:
            return True
        token = self.session_token()
        if not token or len(token) > 100:
            return False
        with connect() as db:
            row = db.execute('SELECT expires, fingerprint FROM sessions WHERE token_hash=?',
                             (hashlib.sha256(token.encode()).hexdigest(),)).fetchone()
        return bool(row and row['expires'] > time.time() and hmac.compare_digest(row['fingerprint'], credential_fingerprint()))

    def agent_api(self):
        path = urlparse(self.path).path
        return path == '/api/v1' or path.startswith('/api/v1/')

    def api_path(self):
        path = urlparse(self.path).path
        return '/api' + path[len('/api/v1'):] if self.agent_api() else path

    def authorized(self):
        if self.agent_api():
            if not API_TOKEN:
                self.respond(503, {'error': 'API agentów jest wyłączone. Ustaw APP_API_TOKEN.'})
                return False
            scheme, _, token = self.headers.get('Authorization', '').partition(' ')
            if scheme.lower() == 'bearer' and hmac.compare_digest(token.encode(), API_TOKEN.encode()):
                return True
            self.respond(401, {'error': 'Wymagany poprawny token Bearer.'}, {'WWW-Authenticate': 'Bearer'})
            return False
        if self.authenticated():
            return True
        self.respond(401, {'error': 'Zaloguj się w aplikacji, aby uzyskać dostęp do przepisów.'})
        return False

    def cookie_header(self, token='', clear=False):
        secure = self.headers.get('X-Forwarded-Proto', '').split(',')[0].strip() == 'https'
        return f'{COOKIE_NAME}={token}; Path=/; HttpOnly; SameSite=Lax; Max-Age={0 if clear else SESSION_SECONDS}' + ('; Secure' if secure else '')

    def respond(self, status, data, headers=None):
        body = json.dumps(data, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        for name, value in (headers or {}).items():
            self.send_header(name, value)
        self.end_headers()
        self.wfile.write(body)

    def login(self, data):
        if not PASSWORD:
            return self.respond(200, {'authenticated': True, 'required': False, 'username': ''})
        address, now = self.client_address[0], time.time()
        # Serialize attempts so parallel requests cannot bypass the short login limit.
        with connect() as db:
            db.execute('BEGIN IMMEDIATE')
            db.execute('DELETE FROM login_attempts WHERE started < ?', (now - 300,))
            row = db.execute('SELECT count FROM login_attempts WHERE address=?', (address,)).fetchone()
            if row and row['count'] >= 10:
                return self.respond(429, {'error': 'Za dużo prób. Spróbuj ponownie za 5 minut.'}, {'Retry-After': '300'})
            username, password = data.get('username'), data.get('password')
            valid = isinstance(username, str) and isinstance(password, str)
            valid = valid and len(username) <= 300 and len(password) <= 1000
            valid = valid and hmac.compare_digest(username.encode(), USERNAME.encode()) and hmac.compare_digest(password.encode(), PASSWORD.encode())
            if not valid:
                db.execute('INSERT INTO login_attempts(address, count, started) VALUES (?, 1, ?) ON CONFLICT(address) DO UPDATE SET count=count+1', (address, now))
                result = (401, {'error': 'Nieprawidłowy login lub hasło.'}, {})
            else:
                token = secrets.token_urlsafe(32)
                db.execute('DELETE FROM login_attempts WHERE address=?', (address,))
                db.execute('DELETE FROM sessions WHERE expires <= ? OR fingerprint != ?', (now, credential_fingerprint()))
                db.execute('INSERT INTO sessions VALUES (?, ?, ?)', (hashlib.sha256(token.encode()).hexdigest(), now + SESSION_SECONDS, credential_fingerprint()))
                result = (200, {'authenticated': True, 'required': True, 'username': USERNAME}, {'Set-Cookie': self.cookie_header(token)})
        self.respond(*result)

    def do_GET(self):
        path = self.api_path()
        if path == '/sample.json':
            return self.respond(200, {'name': 'Parallel 12', 'accent': 'honey', 'illustration': 'flowers',
                                      'description': 'Słodki, aromatyczny przelew.', 'recipes': [SEED]})
        if path == '/api/menu' and not self.agent_api():
            # The guest page sends only the fragment of its link, never an owner session.
            token = self.headers.get('X-Bloom-Menu', '')
            with connect() as db:
                db.execute('BEGIN')
                link = db.execute('SELECT token FROM menu_link').fetchone()
                if not link or not hmac.compare_digest(token.encode(), link['token'].encode()):
                    return self.respond(404, {'error': 'Link do menu jest nieaktywny.'})
                return self.respond(200, guest_menu(db))
        if path == '/api/openapi.json' and not self.agent_api():
            return self.respond(200, json.loads((ROOT / 'static' / 'openapi.json').read_text()))
        if path == '/health':
            try:
                with connect() as db:
                    db.execute('SELECT 1 FROM coffees LIMIT 1')
                return self.respond(200, {'ok': True})
            except sqlite3.Error:
                return self.respond(503, {'ok': False})
        if path == '/api/auth' and not self.agent_api():
            authenticated = self.authenticated()
            return self.respond(200, {'required': bool(PASSWORD), 'authenticated': authenticated,
                                      'username': USERNAME if authenticated and PASSWORD else ''})
        if (self.agent_api() or path.startswith('/api/')) and not self.authorized():
            return
        if path == '/api/brews':
            with connect() as db:
                return self.respond(200, brew_snapshot(db))
        if path == '/api/grinders':
            with connect() as db:
                current = grinder_snapshot(db)
                return self.respond(200, current, {'ETag': '"' + current['revision'] + '"'})
        if path == '/api/state':
            with connect() as db:
                current = snapshot(db)
                return self.respond(200, current, {'ETag': '"' + current['revision'] + '"'})
        if path == '/api/history':
            with connect() as db:
                versions = [dict(row) for row in db.execute('SELECT id, created_at, label, revision, coffee_count, recipe_count FROM coffee_versions ORDER BY id DESC')]
                return self.respond(200, versions)
        parts = path.strip('/').split('/')
        if self.agent_api() and any(part.isdigit() and (len(part) > 16 or not 1 <= int(part) < 2**53) for part in parts[2:]):
            return self.respond(404, {'error': 'Nie znaleziono.'})
        if len(parts) == 3 and parts[:2] == ['api', 'history'] and parts[2].isdigit():
            with connect() as db:
                version = db.execute('SELECT * FROM coffee_versions WHERE id=?', (int(parts[2]),)).fetchone()
                if not version:
                    return self.respond(404, {'error': 'Ta wersja nie jest już dostępna.'})
                result = dict(version)
                result['coffees'] = json.loads(result.pop('data'))
                return self.respond(200, result)
        if path == '/api/coffees' or (len(parts) in (3, 4) and parts[:2] == ['api', 'coffees'] and parts[2].isdigit()):
            with connect() as db:
                current = snapshot(db)
                result = current['coffees']
                if len(parts) >= 3:
                    result = next((c for c in result if str(c['id']) == parts[2]), None)
                    if result is None:
                        return self.respond(404, {'error': 'Nie znaleziono kawy.'})
                    if len(parts) == 4:
                        if parts[3] != 'recipes':
                            return self.respond(404, {'error': 'Nie znaleziono.'})
                        result = result['recipes']
                return self.respond(200, result, {'ETag': '"' + current['revision'] + '"'})
        if len(parts) == 3 and parts[:2] == ['api', 'recipes'] and parts[2].isdigit():
            with connect() as db:
                current = snapshot(db)
                result = next((r | {'coffee_id': c['id']} for c in current['coffees'] for r in c['recipes'] if str(r['id']) == parts[2]), None)
                if result is None:
                    return self.respond(404, {'error': 'Nie znaleziono przepisu.'})
                return self.respond(200, result, {'ETag': '"' + current['revision'] + '"'})
        if self.agent_api() or path.startswith('/api/'):
            return self.respond(404, {'error': 'Nie znaleziono.'})
        if path == '/':
            self.path = '/index.html'
        super().do_GET()

    def do_HEAD(self):
        if not urlparse(self.path).path.startswith('/api/') or self.authorized():
            super().do_HEAD()

    def do_POST(self):
        self.mutate('POST')

    def do_PUT(self):
        self.mutate('PUT')

    def do_PATCH(self):
        self.mutate('PATCH')

    def do_DELETE(self):
        self.mutate('DELETE')

    def mutate(self, method):
        path = self.api_path()
        if (self.agent_api() or path not in ('/api/login', '/api/logout')) and not self.authorized():
            return
        # JSON-only writes plus rejection of cross-site requests prevent form-based CSRF.
        if self.headers.get('Sec-Fetch-Site') == 'cross-site':
            return self.respond(403, {'error': 'Niedozwolone źródło żądania.'})
        if method != 'DELETE' and self.headers.get('Content-Type', '').split(';')[0] != 'application/json':
            return self.respond(415, {'error': 'Wymagany format JSON.'})
        try:
            size = int(self.headers.get('Content-Length', '0'))
            if not (0 <= size <= 2000000 and (size or method == 'DELETE')):
                return self.respond(413, {'error': 'Nieprawidłowy rozmiar danych.'})
            data = json.loads(self.rfile.read(size)) if size else {}
            if not isinstance(data, dict):
                raise ValueError('Nieprawidłowe dane.')
            parts = path.strip('/').split('/')
            if self.agent_api():
                if parts[:2] not in (['api', 'coffees'], ['api', 'recipes'], ['api', 'grinders'], ['api', 'brews']):
                    return self.respond(404, {'error': 'Nie znaleziono.'})
                for part in parts[2:]:
                    if part.isdigit() and (len(part) > 16 or not 1 <= int(part) < 2**53):
                        return self.respond(404, {'error': 'Nie znaleziono.'})
                fields = {'events'} if parts == ['api', 'brews'] else {'grinders', 'revision'} if parts == ['api', 'grinders'] else set(('name', 'description', 'accent', 'illustration', 'out_of_stock', *COFFEE_FIELDS)) if parts[:2] == ['api', 'coffees'] and len(parts) <= 3 else set(SEED) | {'brewer', 'aeropress', 'timeline', 'title'}
                unknown = set(data) - (set() if method == 'DELETE' else fields)
                if unknown:
                    raise ValueError('Nieznane pola: ' + ', '.join(sorted(unknown)))
            if path == '/api/login' and method == 'POST':
                return self.login(data)
            if path == '/api/logout' and method == 'POST':
                with connect() as db:
                    token_hash = hashlib.sha256(self.session_token().encode()).hexdigest()
                    db.execute('DELETE FROM sessions WHERE token_hash=?', (token_hash,))
                return self.respond(200, {'ok': True}, {'Set-Cookie': self.cookie_header(clear=True)})
            with connect() as db:
                db.execute('BEGIN IMMEDIATE')
                if path == '/api/menu-link' and method == 'POST':
                    db.execute('INSERT OR IGNORE INTO menu_link VALUES (1, ?)', (secrets.token_urlsafe(24),))
                    token = db.execute('SELECT token FROM menu_link').fetchone()['token']
                    db.commit()
                    return self.respond(200, {'token': token})
                if path == '/api/menu-link/revoke' and method == 'POST':
                    # A stale tab must never revoke a newer link.
                    token = string(data.get('token'), 'link', True, 64)
                    db.execute('DELETE FROM menu_link WHERE token=?', (token,))
                    db.commit()
                    return self.respond(200, {'ok': True})
                if parts == ['api', 'brews'] and method == 'POST':
                    result = save_brews(db, data.get('events'))
                    db.commit()
                    return self.respond(200, result)
                if parts == ['api', 'grinders'] and method == 'POST':
                    items = validate_grinders(data.get('grinders'))
                    current = grinder_snapshot(db)
                    expected = self.headers.get('If-Match')
                    if expected is not None and expected != '"' + current['revision'] + '"':
                        return self.respond(412, {'error': 'Ustawienia młynków zmieniły się. Odczytaj je ponownie.'})
                    if (data.get('revision') != current['revision'] and items != current['grinders']
                            and not (data.get('revision') is None and not current['grinders'])):
                        return self.respond(409, {'error': 'Inne urządzenie zmieniło ustawienie młynka.', **current})
                    db.execute('INSERT INTO grinder_memory VALUES (1, ?) ON CONFLICT(singleton) DO UPDATE SET data=excluded.data',
                               (json.dumps(items, ensure_ascii=False),))
                    result = grinder_snapshot(db)
                    # Independent memory: adjusting hardware must not invalidate recipe edits.
                    db.commit()
                    return self.respond(200, result, {'ETag': '"' + result['revision'] + '"'})
                expected = self.headers.get('If-Match')
                if expected is not None and expected != '"' + snapshot(db)['revision'] + '"':
                    return self.respond(412, {'error': 'Dane zmieniły się. Pobierz aktualne dane i ponów zmianę.'})
                resource, location = None, None
                if parts == ['api', 'sync'] and method == 'POST':
                    collection = validate_snapshot(data.get('coffees'))
                    label = string(data.get('label', 'Zmieniono przepisy'), 'opis wersji', limit=120) or 'Zmieniono przepisy'
                    # Lock before checking the revision: concurrent devices cannot overwrite each other.
                    current = snapshot(db)
                    if data.get('revision') != current['revision']:
                        # An interrupted response can be retried without creating duplicates.
                        canonical = lambda cs: sorted((c | {'recipes': sorted(c['recipes'], key=lambda r: r['id'])} for c in cs), key=lambda c: c['id'])
                        if canonical(collection) == canonical(current['coffees']):
                            return self.respond(200, current)
                        return self.respond(409, {'error': 'Przepisy zmieniły się na innym urządzeniu. Twoje zmiany są bezpieczne na tym urządzeniu.'})
                    db.execute('DELETE FROM recipes')
                    db.execute('DELETE FROM coffees')
                    for coffee in collection:
                        db.execute('INSERT INTO coffees(id, name, description, accent, info) VALUES (?, ?, ?, ?, ?)',
                                   (coffee['id'], *coffee_values(coffee)))
                        for recipe in coffee['recipes']:
                            db.execute('INSERT INTO recipes(id, coffee_id, data) VALUES (?, ?, ?)',
                                       (recipe['id'], coffee['id'], json.dumps({k: v for k, v in recipe.items() if k != 'id'}, ensure_ascii=False)))
                    brew_snapshot(db)
                    result = snapshot(db)
                elif parts == ['api', 'coffees'] and method == 'POST':
                    coffee = validate_coffee(data)
                    if self.agent_api():
                        duplicate = next((c for c in get_coffees(db) if coffee_key(c['name']) == coffee_key(coffee['name'])), None)
                        if duplicate:
                            return self.respond(409, {'error': 'Kawa o tej nazwie już istnieje.', 'id': duplicate['id']})
                        if db.execute('SELECT count(*) FROM coffees').fetchone()[0] >= 1000:
                            raise ValueError('Maksymalnie 1000 kaw.')
                    new_id = db.execute('INSERT INTO coffees(name, description, accent, info) VALUES (?, ?, ?, ?)', coffee_values(coffee)).lastrowid
                    resource = next(c for c in get_coffees(db) if c['id'] == new_id)
                    location = f'/api/v1/coffees/{new_id}'
                elif len(parts) == 3 and parts[:2] == ['api', 'coffees'] and parts[2].isdigit() and method in ('PUT', 'PATCH', 'DELETE'):
                    coffee_id = int(parts[2])
                    if not db.execute('SELECT 1 FROM coffees WHERE id=?', (coffee_id,)).fetchone():
                        return self.respond(404, {'error': 'Nie znaleziono kawy.'})
                    if method == 'DELETE':
                        db.execute('DELETE FROM brew_events WHERE coffee_id=?', (coffee_id,))
                        db.execute('DELETE FROM recipes WHERE coffee_id=?', (coffee_id,))
                        db.execute('DELETE FROM coffees WHERE id=?', (coffee_id,))
                    else:
                        existing = next(c for c in get_coffees(db) if c['id'] == coffee_id)
                        coffee = validate_coffee(existing | data)
                        if self.agent_api():
                            duplicate = next((c for c in get_coffees(db) if c['id'] != coffee_id and coffee_key(c['name']) == coffee_key(coffee['name'])), None)
                            if duplicate:
                                return self.respond(409, {'error': 'Kawa o tej nazwie już istnieje.', 'id': duplicate['id']})
                        resource = existing | coffee
                        db.execute('UPDATE coffees SET name=?, description=?, accent=?, info=? WHERE id=?',
                                   (*coffee_values(coffee), coffee_id))
                elif len(parts) == 4 and parts[:2] == ['api', 'coffees'] and parts[2].isdigit() and parts[3] == 'recipes' and method == 'POST':
                    coffee_id = int(parts[2])
                    if not db.execute('SELECT 1 FROM coffees WHERE id=?', (coffee_id,)).fetchone():
                        return self.respond(404, {'error': 'Nie znaleziono kawy.'})
                    recipe = validate_recipe(data)
                    if self.agent_api():
                        recipes = [json.loads(r['data']) | {'id': r['id']} for r in db.execute('SELECT * FROM recipes WHERE coffee_id=?', (coffee_id,))]
                        duplicate = next((r for r in recipes if {k: v for k, v in r.items() if k != 'id'} == recipe), None)
                        if duplicate:
                            return self.respond(409, {'error': 'Identyczny przepis już istnieje.', 'id': duplicate['id']})
                        if len(recipes) >= 100:
                            raise ValueError('Maksymalnie 100 przepisów na kawę.')
                    new_id = db.execute('INSERT INTO recipes(coffee_id, data) VALUES (?, ?)', (coffee_id, json.dumps(recipe, ensure_ascii=False))).lastrowid
                    resource = recipe | {'id': new_id, 'coffee_id': coffee_id}
                    location = f'/api/v1/recipes/{new_id}'
                elif len(parts) == 3 and parts[:2] == ['api', 'recipes'] and parts[2].isdigit() and method in ('PUT', 'PATCH', 'DELETE'):
                    recipe_id = int(parts[2])
                    existing = db.execute('SELECT * FROM recipes WHERE id=?', (recipe_id,)).fetchone()
                    if not existing:
                        return self.respond(404, {'error': 'Nie znaleziono przepisu.'})
                    if method == 'DELETE':
                        db.execute('DELETE FROM recipes WHERE id=?', (recipe_id,))
                    else:
                        payload = data
                        if method == 'PATCH':
                            previous = json.loads(existing['data'])
                            payload = previous | data
                            if isinstance(data.get('aeropress'), dict):
                                payload['aeropress'] = previous.get('aeropress', {}) | data['aeropress']
                        recipe = validate_recipe(payload)
                        db.execute('UPDATE recipes SET data=? WHERE id=?', (json.dumps(recipe, ensure_ascii=False), recipe_id))
                        resource = recipe | {'id': recipe_id, 'coffee_id': existing['coffee_id']}
                else:
                    return self.respond(404, {'error': 'Nie znaleziono.'})
                if self.agent_api():
                    if len(json.dumps(get_coffees(db), ensure_ascii=False, separators=(',', ':')).encode()) > 1800000:
                        raise ValueError('Kolekcja przekracza limit 1,8 MB. Skróć notatki lub usuń niepotrzebne dane.')
                    label = 'API agenta: ' + method + ' ' + path
                elif parts != ['api', 'sync']:
                    label = 'Usunięto kawę i jej przepisy' if method == 'DELETE' and parts[:2] == ['api', 'coffees'] else 'Zmieniono przepisy'
                record_version(db, label)
                revision = snapshot(db)['revision']
            headers = {'ETag': '"' + revision + '"'}
            if self.agent_api():
                if location:
                    headers['Location'] = location
                self.respond(201 if location else 200, {'ok': True, 'revision': revision, 'data': resource}, headers)
            else:
                self.respond(200, result if parts == ['api', 'sync'] else {'ok': True}, headers)
        except (ValueError, TypeError, UnicodeDecodeError) as error:
            self.respond(400, {'error': str(error) or 'Nieprawidłowe dane.'})
        except sqlite3.Error:
            self.respond(500, {'error': 'Nie udało się zapisać danych. Spróbuj ponownie.'})


if __name__ == '__main__':
    if bool(USERNAME) != bool(PASSWORD):
        raise SystemExit('Ustaw jednocześnie APP_USERNAME i APP_PASSWORD albo pozostaw oba puste.')
    if API_TOKEN and len(API_TOKEN) < 32:
        raise SystemExit('APP_API_TOKEN musi mieć co najmniej 32 znaki.')
    init_db()
    port = int(os.environ.get('PORT', '8080'))
    print(f'Bloom: http://localhost:{port}', flush=True)
    ThreadingHTTPServer(('0.0.0.0', port), Handler).serve_forever()
