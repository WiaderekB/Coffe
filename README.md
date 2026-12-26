<div align="center">
  <img src="static/bloom.svg" alt="Bloom logo" width="72" height="72">
  <h1>Bloom</h1>
  <p><strong>A small, self-hosted home for your coffee recipes.</strong></p>
  <p>Keep your beans, brewing recipes and grinder settings together.<br>Install it on your phone or tablet. Take your recipes offline.</p>
  <p>
    <a href="https://github.com/WiaderekB/Coffe/actions/workflows/ci.yml"><img src="https://github.com/WiaderekB/Coffe/actions/workflows/ci.yml/badge.svg?branch=main" alt="Tests"></a>
    <img src="https://img.shields.io/badge/Python-3.10%2B-3776AB?logo=python&logoColor=white" alt="Python 3.10 or newer">
    <img src="https://img.shields.io/badge/SQLite-local_storage-003B57?logo=sqlite&logoColor=white" alt="SQLite storage">
    <img src="https://img.shields.io/badge/PWA-offline_ready-A3D477?logo=pwa&logoColor=18271F" alt="Offline-ready PWA">
    <img src="https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white" alt="Docker Compose">
  </p>
  <p>
    <a href="https://coffee.wiaderek.xyz"><strong>Open the app</strong></a> ·
    <a href="#quick-start">Quick start</a> ·
    <a href="static/agent-api.md">Agent API</a> ·
    <a href="https://github.com/WiaderekB/Coffe/issues">Report an issue</a> ·
    <a href="README.pl.md">Polski</a>
  </p>
</div>

![Bloom recipe view with grinder memory, brewing parameters and pour schedule](docs/images/recipe-desktop.jpg)


AeroPress and French press recipes use an editable brewing timeline: pouring, stirring, waiting, pressing and dilution with elapsed start/end times. JSON, Markdown, offline sync and the agent API share the same optional `timeline` format; see [the example](examples/aeropress.md). Existing recipes remain compatible.


Coffee availability can be toggled without removing recipes. The home list prioritizes available coffees and brewing activity from the last 14 days. A continuous visible minute on a coffee page counts once per visit; activity syncs offline and across devices, without displaying counters. Grinder settings open in a bottom sheet from the header shortcut. Haptic feedback is used only on supporting devices.


Cold brew is available as a brewing method, with temperatures down to 0 °C, filtration steps and hour-based timeline entries (`h:mm:ss`). See the [format example](examples/cold-brew.md).

## A recipe book built around the coffee

**Coffee → serving size → recipe.** One coffee can have several independently tuned recipes for different water volumes or brewing methods. Water, coffee dose, grinder setting, temperature, pours and preparation stay together in one view.

The interface is currently **in Polish**. This README and the agent API guide are in English. The linked app is the maintainer's hosted instance; follow the instructions below to run your own collection.

| Feature | What it does |
| --- | --- |
| Coffee library | Store the roaster, origin, variety, processing, roast level and tasting notes, with a persistent accent colour for each coffee. |
| Guest menu | Share the available coffees and their flavour profiles via a read-only link or QR code. |
| Recipe variants | Keep separate recipes for each volume or method, with ratios, pour schedules, preparation and notes. |
| Guided brewing | Open **Asystent parzenia** beside the pour schedule. After a five-second countdown, Bloom shows the current action, the time left in the step and what comes next. Pause to move between timed steps. |
| Grinder memory | Remember the current setting across devices and see whether it matches the selected recipe. Drag the scale or tap a number to adjust the setting. |
| Offline editing | Browse, add, edit, delete, import and export after the first successful load, even without a connection. |
| Device sync | Send local changes when connectivity returns; conflicting edits stay available for review. |
| Version history | Browse and restore the last 20 distinct collection snapshots saved on the server. |
| Portable data | Import JSON or structured Markdown, preview changes and export your collection as JSON. |
| Agent API | Let your agents manage coffees and recipes through a Bearer-token REST API with an OpenAPI specification. |

The guide runs offline and uses the selected recipe's timeline or pour schedule. Untimed instructions advance manually. Keep the screen open for optional sound cues. Reloading ends the session.

Bloom serves its own fonts, icons and illustrations without analytics or third-party runtime services. The server uses **Python's standard library and SQLite**. The frontend is **plain HTML, CSS and JavaScript**. No frontend build or package installation is required.

<details>
<summary><strong>See the mobile view</strong></summary>
<br>
<img src="docs/images/recipe-mobile.jpg" alt="Mobile recipe view with a compact grinder status and bottom navigation" width="320">
</details>

## Quick start

### Docker Compose

```sh
git clone https://github.com/WiaderekB/Coffe.git
cd Coffe
cp .env.example .env
docker compose -f compose.yaml -f compose.local.yaml up --build -d
```

Open **[localhost:8080](http://localhost:8080)**. The local override binds the port to `127.0.0.1`; the base Compose file only exposes the container port for a reverse proxy. Recipes persist in the `coffee-data` volume.

A new collection opens with a **Parallel 12 / 500 ml / V60 4:6** demo. Choose **Wypróbuj parzenie** to run it privately or **Zachowaj przykład** to add it to the collection. The demo is also available under **Więcej → Aplikacja**. Existing collections stay intact.

### Working with variants and drafts

* Each coffee reopens on the last variant viewed on this device. A direct recipe link takes priority.
* **Duplikuj przepis** opens a separate copy at the serving size step. The original stays intact. If the water amount changes, use the validation shortcut by **Zapisz** to adjust the pours.
* Coffee and recipe editors keep unfinished changes on this device, including the current step. Reopen the same editor to resume or discard a draft. If the original changed in the meantime, you can resume as a copy.
* Saving clears that draft. Signing out clears all drafts and variant choices for this account on the device. Both are excluded from sync, guest menus and JSON backups.

### Run directly with Python

Requires **Python 3.10+**. The Docker image uses Python 3.13.

```sh
python3 server.py
```

No `pip install` or `npm install` step is needed. Local data is stored in `data/coffee.sqlite3`.

## Deploy on Coolify

1. Add this Git repository as a **Docker Compose** resource.
2. Select `compose.yaml` as the Compose file. Do not include `compose.local.yaml`.
3. Assign an HTTPS domain to the `coffee` service, targeting container port **8080**. In Coolify's service-domain field this can be entered as `https://coffee.example.com:8080`; the public app is served through the proxy over HTTPS.
4. Set `APP_USERNAME` and `APP_PASSWORD` together to enable the in-app login. Optionally set `APP_API_TOKEN` for agent access.
5. Deploy and retain the `coffee-data` volume. The database is stored at `/data/coffee.sqlite3`.

The container runs as a non-root user with a read-only root filesystem, dropped capabilities and a built-in health check at `/health`. Run **one service instance per database volume**.

### Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `APP_USERNAME` | Empty | Shared collection login. Set together with `APP_PASSWORD`. |
| `APP_PASSWORD` | Empty | Password for the in-app login, including the installed PWA. |
| `APP_API_TOKEN` | Empty | Separate agent API secret, at least 32 characters. Empty disables `/api/v1`. |
| `DB_PATH` | `data/coffee.sqlite3` locally; `/data/coffee.sqlite3` in Docker | SQLite file location. |
| `PORT` | `8080` | HTTP server port. |

**Without the username/password pair, anyone who can reach the app can read and change its collection.** This is one shared collection, not a multi-user account system. The login does not require an HTTP Basic Auth browser prompt.

Generate an agent token locally and store it in your deployment's secret configuration:

```sh
python3 -c "import secrets; print(secrets.token_urlsafe(32))"
```

Copy the values you need into `.env` for a local deployment or into Coolify's environment settings. The supplied Compose file forwards the three `APP_*` variables; `DB_PATH` and `PORT` can be overridden when running Python directly or by editing the container environment and matching port/volume configuration. Never commit `.env` or a real token.

## Install and use offline

The PWA requires **HTTPS**, except on `localhost`.

- **iPhone / iPad:** Safari → Share → Add to Home Screen.
- **Android / desktop:** use the browser's installation action when offered.

Open the app online once and let it finish loading before disconnecting. The service worker caches the interface and assets; IndexedDB stores your local collection and pending edits. Installation help is hidden when the app is already running as an installed PWA.

Synchronization runs on reconnection, when returning to the app, every 30 seconds while active, and through **Więcej → Synchronizacja → Synchronizuj teraz**. It resumes when the app is reopened; it does not rely on the OS allowing continuous background execution. Conflicting device edits are kept locally rather than silently overwritten.

New app versions download in the background. Activate one through **Więcej → Aplikacja → Aktualizuj aplikację**. Pending edits stay on the device. Browser storage can still be cleared by the user or the OS, so retain backups of important recipes.

## Share a menu with guests

Open **Więcej → Menu dla gości**. Show the QR code, tap **Kopiuj link** to copy the address or choose **Podgląd** to see the guest view. Bloom generates the code locally. Use the HTTPS domain your guests can reach. A link created on `localhost` only works on that computer.

Anyone with the link can see the names, descriptions, tasting notes, roasters, origins, varieties, processing methods and roast levels of available coffees. The menu has no login prompt, recipes, brewing controls or edit actions. Viewing it never counts as a brew. Enable `APP_USERNAME` and `APP_PASSWORD` to protect the main app.

Each card previews the first sentence of the description. Bloom picks an illustration and a short flavour label from the tasting notes. Tap a card to read the full profile. Use the arrows to compare coffees without returning to the list.

On the first step of **Edytuj kawę**, open **Ilustracja** to preview 42 built-in drawings on the coffee's colour. **Automatycznie** follows the tasting notes. A manual choice stays with the coffee across devices and in the guest menu. For new coffees, JSON accepts `"illustration": "cherries"` and Markdown accepts `Ilustracja: cherries`. The available IDs are listed under `Illustration` in [OpenAPI](static/openapi.json).

**Oznacz brak** hides a coffee and **Mam znowu** brings it back under the same link. The menu needs a connection and checks for synced changes every 30 seconds while visible. **Wyłącz link** invalidates the link and its QR code. Opening sharing again creates a fresh link.

## Bring your own recipes

Open **Więcej → Import przepisów** to paste JSON/Markdown or choose a file, review the preview and confirm. Use these working references:

- [Complete JSON example](examples/parallel-12.json)
- [The same recipe in structured Markdown](examples/parallel-12.md)
- [Instructions to give an AI when preparing an import](static/ai-instructions.md)

```json
{
  "version": 2,
  "coffees": [
    {
      "name": "My coffee",
      "accent": "lime",
      "recipes": [
        {
          "volume": 250,
          "dose": 15,
          "temperature": 92,
          "grind": "Timemore C3S · 17 klików od zera",
          "method": "V60",
          "pours": [],
          "steps": []
        }
      ]
    }
  ]
}
```

This is an example data shape, not a brewing recommendation. Import matches coffee names without case differences, adds variants, fills empty metadata and skips identical recipes. Existing metadata and colours are preserved. If a pour schedule is supplied, its added-water amounts must sum to `volume`.

**Więcej → Kopie i historia → Pobierz kopię JSON** exports the current collection, including unsynced recipe edits. Grinder memory is stored separately: importing or restoring recipes does not change the remembered physical grinder setting. JSON recipe exports and recipe history do not include grinder memory.

## API for AI agents

After setting `APP_API_TOKEN`, use your instance's `/api/v1` base path:

```sh
# Set COFFEE_URL to your own app's origin and COFFEE_API_TOKEN to its secret.
curl "$COFFEE_URL/api/v1/coffees" \
  -H "Authorization: Bearer $COFFEE_API_TOKEN"
```

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET`, `POST` | `/api/v1/coffees` | List or create coffees. |
| `GET`, `PATCH`, `PUT`, `DELETE` | `/api/v1/coffees/{id}` | Read, update or delete a coffee and its active recipes. |
| `GET`, `POST` | `/api/v1/coffees/{id}/recipes` | List or add recipes for a coffee. |
| `GET`, `PATCH`, `PUT`, `DELETE` | `/api/v1/recipes/{id}` | Read, update, replace or delete a recipe. |
| `GET`, `POST` | `/api/v1/grinders` | Read or save grinder memory using its independent revision. |
| `GET` | `/api/v1/history` | List collection versions. |
| `GET` | `/api/v1/history/{id}` | Read a historical collection. |

Start with the **[agent guide](static/agent-api.md)** and **[OpenAPI specification](static/openapi.json)**. Every instance also serves these publicly at `/agent-api.md` and `/api/openapi.json`; they contain no credentials or collection data.

Writes use the same storage and conflict protection as the PWA. Recipe changes appear in collection history. Use the returned `ETag` in `If-Match` to reject stale writes. The agent token grants full access to the shared collection and is independent of the browser session; replacing it and redeploying revokes the old token. See the agent guide for the distinction between file-import JSON and API request bodies.

## Equipment configuration and alternative brewing

**Więcej → Młynki → Dodaj młynek** adds another grinder. Saved models have independent,
synchronised settings. Select a saved grinder to give it a display name or remove
it from memory. Recipes retain the model and target setting. The dial continues to
use the original model for calibration. Existing free-text grind descriptions remain supported.

On phones, tap the grinder in a recipe to open its settings. On wider screens,
the dial also appears next to the recipe. Drag the numbers under the fixed
needle or tap a number. Bloom remembers the setting on release. The gold dot
marks the recipe target. In the recipe editor, the dial changes the target only.
Both coffee and recipe editors let you save from any step once required fields are complete.

The Fellow Ode 2 preset uses [Fellow's 31 dial positions](https://fellowproducts.com/collections/grinders/products/ode-brew-grinder-gen-2):
`4 → 4 + 1 → 4 + 2 → 5`. Intermediate marks are preserved when stepping or comparing
settings; they are not treated as Timemore click counts. No current physical
setting is guessed when a grinder is added.

The recipe editor supports pour-over/V60, AeroPress, French press and other methods.
AeroPress has optional position, pressing start/duration and post-brew dilution
fields. Brewing water and dilution are separate; the displayed ratio uses brewing
water. The [JSON](examples/aeropress.json) and [Markdown](examples/aeropress.md)
examples demonstrate the format, not a recommended recipe.

[static/config.json](static/config.json) configures the supplied model presets,
aliases and scales plus labels for the four supported brewing categories. Click
scales define `min`, `max` and `suffix`; stepped scales define `min`, `max` and
`subdivisions`. A setting `4 + 1` is one subdivision after 4. Custom physical grinder
settings belong in the app, not this public configuration file. Redeploy after
changing configuration and bump the service-worker cache for installed clients.

## Backups and limits

Back up the persistent SQLite volume. For a consistent file copy, stop the service first or use SQLite's backup mechanism. **Do not run `docker compose down -v` unless you intend to delete the volume.**

The server retains the last **20 distinct collection versions**. Restoring a version creates a new saved state; history is not a substitute for an off-server backup. Deleting a coffee removes its active recipes, while earlier snapshots may still contain it.

| Item | Limit |
| --- | --- |
| Collection | 1,000 coffees; 100 recipes per coffee; 1.8 MB JSON |
| Import file | 1.5 MB |
| Grinder memory | 20 grinders |
| Browser session | 30 days |

Offline data is stored on the device without separate encryption. Signing out requires a server connection, revokes the session and clears the local collection and grinder memory. See [SECURITY.md](SECURITY.md) for deployment considerations.

## Development

```sh
python3 -m unittest discover -s tests -v
node --test tests/*.test.mjs
```

Node.js 20+ is used only for frontend logic tests. It is not required to run the app or its Docker image. GitHub Actions runs the backend and JavaScript test suites for pushes and pull requests.

```text
server.py              HTTP server, SQLite storage, authentication and API
static/                PWA interface, service worker, assets and import instructions
examples/              Matching JSON and Markdown recipe examples
tests/                 Backend and frontend logic tests
compose.yaml           Deployment service and persistent volume
compose.local.yaml     Local-only port binding
docs/images/           Screenshots from a local instance with example data
```

When changing cached frontend assets, increment `CACHE` in `static/sw.js`. See [CONTRIBUTING.md](CONTRIBUTING.md) for local development and pull request guidance.

## Project links and credits

[Hosted app](https://coffee.wiaderek.xyz) · [Issues](https://github.com/WiaderekB/Coffe/issues) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [Polish guide](README.pl.md)

Built and maintained by [Bartosz Wiaderek](https://github.com/WiaderekB). The bundled [Barlow Condensed font](https://github.com/google/fonts/tree/main/ofl/barlowcondensed) is distributed under the [SIL Open Font License](static/fonts/OFL.txt).
QR codes use the bundled [uqr](https://github.com/unjs/uqr) library under the [MIT license](static/vendor/uqr-LICENSE.txt).
