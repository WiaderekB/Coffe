# Bloom

[English documentation](README.md)

Prosty przepiśnik PWA **kawa → objętość → przepis**. Polski interfejs działa na telefonie, tablecie i komputerze bez zewnętrznych usług. Opcjonalny ekran logowania chroni wspólną kolekcję.

**Asystent parzenia** otwiera się przy tabeli zalań lub parzenia. Po wybraniu **Start** masz pięć sekund na przygotowanie. Pod kulką widać bieżącą czynność i pozostały czas, a na pasku postępu numer kroku i następną czynność. Pauza odsłania sterowanie krokami. Jeśli przepis nie ma czasów, przechodzisz dalej ręcznie. Asystent działa offline. Aby słyszeć opcjonalne sygnały, zostaw go na ekranie. Odświeżenie strony kończy sesję.

Kawy i przepisy można dodawać, edytować i usuwać w aplikacji. Każdy wariant ma własne proporcje, mielenie, temperaturę, plan zalewania, kroki oraz uwagi. Ilość wody i gotowego naparu są osobnymi polami. Można zapisać kilka metod dla tej samej objętości. W pustej kolekcji wybierz **Wypróbuj parzenie**, żeby przejść przez przykładowy przepis Parallel 12 na 500 ml. Dopiero **Zachowaj przykład** dodaje tę kawę do kolekcji i menu. Do demonstracji można wrócić przez **Więcej → Aplikacja**.

Bloom zapamiętuje ostatni wariant każdej kawy na tym urządzeniu. Link do konkretnego przepisu ma pierwszeństwo. **Duplikuj przepis** otwiera kopię na kroku **Porcja**. Zmiana ilości wody pozostawia zalania do ręcznej korekty. Dotknij komunikatu przy **Zapisz**, aby przejść do pola wymagającego poprawki.

Kreatory kawy i przepisu przechowują szkic po pierwszej zmianie. Otwórz ponownie ten sam kreator, żeby wznowić pracę od ostatniego kroku lub odrzucić szkic. Po zmianie oryginału możesz wznowić szkic jako kopię. Zapis usuwa szkic. Wylogowanie usuwa lokalne szkice i ostatnie wybory wariantów. Te dane pozostają na urządzeniu, poza synchronizacją, menu i kopią JSON.


Przepisy AeroPress i French press obsługują edytowalną oś czasu: zalewanie, mieszanie, czekanie, przeciskanie i dolewkę z czasem od–do. Opcjonalne pole `timeline` działa w JSON, Markdown, synchronizacji offline i API. Zobacz [przykład](examples/aeropress.md). Starsze przepisy pozostają zgodne.


Możesz oznaczyć brak kawy i później przywrócić jej dostępność bez usuwania przepisów. Lista uwzględnia dostępność i zaparzenia z ostatnich 14 dni. Minuta ciągłego wyświetlania strony kawy liczy się raz na wizytę; aktywność synchronizuje się także po pracy offline. Liczniki są ukryte. Skrót w nagłówku otwiera ustawienia młynków w karcie od dołu; obsługiwane urządzenia reagują delikatną wibracją.


Cold brew jest dostępne jako typ parzenia: temperatura od 0°C, etap filtrowania i czasy godzinowe (`h:mm:ss`). Zobacz [przykład formatu](examples/cold-brew.md).

## Coolify

1. Wypchnij to repozytorium do swojego serwera Git.
2. W Coolify dodaj zasób z repozytorium i wybierz **Docker Compose** jako sposób budowania.
3. Wskaż plik `/compose.yaml` (gdy formularz oczekuje ścieżki względem repozytorium: `compose.yaml`).
4. Do usługi `coffee` przypisz swoją domenę z portem kontenera **8080**, np. `https://kawa.twojadomena.pl:8080`. Port 8080 jest portem wewnętrznym; Coolify wystawi stronę przez HTTPS.
5. Opcjonalnie ustaw w Coolify **APP_USERNAME** i **APP_PASSWORD**, aby włączyć ekran logowania w aplikacji (także w zainstalowanej PWA). Ustaw oba pola naraz. Bez nich każdy, kto ma dostęp do adresu, może czytać i zmieniać przepisy.
6. Wdróż aplikację. Trwały wolumen `coffee-data` przechowuje bazę `/data/coffee.sqlite3` i zachowuje przepisy podczas aktualizacji kontenera.

Nie dodawaj `compose.local.yaml` do konfiguracji Coolify. Nie trzeba instalować zależności ani konfigurować osobnej bazy. Obraz działa jako zwykły użytkownik z systemem plików tylko do odczytu; zapisy trafiają na wolumen. `/health` jest publicznym punktem kontroli stanu i nie ujawnia przepisów.

## Lokalnie

Z Dockerem:

```sh
docker compose -f compose.yaml -f compose.local.yaml up --build -d
```

Otwórz http://localhost:8080. Opcjonalne zmienne możesz umieścić w `.env`, korzystając z `.env.example`.

Bez Dockera, z Pythonem 3.10 lub nowszym:

```sh
python3 server.py
```

Dane lokalne zapisują się w `data/coffee.sqlite3`. Można zmienić lokalizację przez `DB_PATH`, a port przez `PORT`.

## Telefon, iPad i PWA

Interfejs jest projektowany najpierw na telefon: duże przyciski, dolna nawigacja, poziomy wybór porcji i widoczne ustawienie młynka. Na iPadzie harmonogram i przygotowanie tworzą dwie kolumny. Przygotowanie i uwagi rozwija się osobno. Czcionka i grafiki są lokalnymi zasobami, bez zewnętrznych żądań podczas używania.

Wymagane jest **HTTPS** (lokalnie działa też `localhost`). Na iPhonie i iPadzie w Safari: Udostępnij → Dodaj do ekranu początkowego. Android/Chrome: menu przeglądarki → Zainstaluj aplikację. Wskazówki znajdziesz też w Więcej → Aplikacja → Zainstaluj Bloom. Pozycja jest ukryta w zainstalowanej PWA (tryb standalone, także Safari na iOS), a po zdarzeniu instalacji znika również z otwartego menu.

Po pierwszym udanym połączeniu aplikacja zapisuje przepisy w **IndexedDB**, a service worker zachowuje cały interfejs, grafiki, czcionkę i instrukcję importu. Poczekaj na zakończenie pierwszego ładowania przed odłączeniem internetu. Offline działa przeglądanie, dodawanie, edycja, usuwanie, import i eksport. Zapis lokalny kończy się przed zamknięciem formularza. Niewysłane zmiany przetrwają odświeżenie i ponowne otwarcie strony.

Synchronizacja następuje po odzyskaniu połączenia, powrocie do aplikacji, co 30 sekund w aktywnej aplikacji i ręcznie przez Więcej → Synchronizacja → Synchronizuj teraz. Nie wymaga działającej aplikacji w tle; jeśli system ją zamknie, synchronizacja wznowi się po otwarciu. Wskaźnik na górze pokazuje, czy dane dotarły na serwer, czy czekają na urządzeniu.

**Równoczesne zmiany na kilku urządzeniach:** serwer sprawdza wersję kolekcji w transakcji SQLite. Przy konflikcie nie nadpisuje danych. Aplikacja pokazuje „Dwie wersje” i zachowuje lokalne zmiany. Pobierz ich kopię JSON, wczytaj wersję serwera i zaimportuj brakujące warianty z kopii. Import dodaje przepisy, więc zmodyfikowany wariant może zostać dodany jako drugi przepis tej samej objętości. Nie ma automatycznego rozstrzygania sprzecznych edycji.

Więcej → Aplikacja → Zabezpiecz dane offline prosi przeglądarkę o trwałą pamięć. Decyzja należy do przeglądarki. Dane witryny mogą zostać usunięte przez użytkownika lub system; regularnie pobieraj kopię JSON, szczególnie przed czyszczeniem pamięci. Limit kolekcji: 1000 kaw, po 100 przepisów, do 1,8 MB danych JSON. Import pojedynczego pliku: do 1,5 MB.

Po aktualizacji aplikacji z wersji korzystającej z HTTP Basic wybierz Więcej → Aplikacja → Aktualizuj aplikację, a następnie zaloguj się w nowym ekranie.

Aktualizacja interfejsu jest pobierana w tle; gotową wersję uruchomisz w Więcej → Aplikacja → Aktualizuj aplikację. Zapisane przepisy i oczekujące zmiany pozostają w IndexedDB. Przy wdrażaniu zmian zasobów zwiększ nazwę `CACHE` w `static/sw.js`, aby stary i nowy interfejs miały osobne pamięci podręczne.

## Menu dla gości

Wybierz **Więcej → Menu dla gości**. Pokaż kod QR, wybierz **Kopiuj link** albo otwórz **Podgląd**. Bloom tworzy kod na urządzeniu. Żeby goście mogli go zeskanować na swoim telefonie, otwórz Bloom pod dostępnym dla nich adresem HTTPS. Adres `localhost` działa tylko na tym samym urządzeniu.

Każdy z linkiem zobaczy bez logowania dostępne kawy. Bloom dobiera ilustrację i krótki profil na podstawie nut smakowych. Pierwsze zdanie opisu służy jako zapowiedź. Dotknij karty, żeby przeczytać cały opis i sprawdzić palarnię, pochodzenie, odmianę, obróbkę i stopień palenia. Strzałki pozwalają porównywać kolejne kawy. Menu nie zawiera przepisów, ustawień ani opcji parzenia. Otwarcie menu nie liczy się jako zaparzenie.

Na pierwszym ekranie **Edytuj kawę** otwórz **Ilustracja**, żeby zobaczyć 42 ilustracje na wybranym tle. **Automatycznie** dobiera obrazek do nut smakowych. Ręczny wybór zostaje przy kawie na wszystkich urządzeniach i w menu gości. Przy imporcie nowej kawy możesz użyć `"illustration": "cherries"` w JSON lub `Ilustracja: cherries` w Markdown. Identyfikatory znajdziesz w sekcji `Illustration` w [OpenAPI](static/openapi.json).

**Oznacz brak** ukrywa kawę, a **Mam znowu** ją przywraca. Link i kod pozostają te same. Menu wymaga połączenia i sprawdza zmiany na serwerze co 30 sekund, gdy jest widoczne. **Wyłącz link** unieważnia dotychczasowy adres i kod QR. Ponowne otwarcie udostępniania utworzy nowy link.

## Pamięć ustawienia młynka

Wybierz zapisany młynek, żeby zmienić jego wyświetlaną nazwę lub usunąć go z pamięci. Skala zależy od modelu. Po usunięciu młynka w przepisach pozostają model i zalecane ustawienie.

Na telefonie stuknij młynek przy przepisie lub wybierz **Więcej → Młynki**. Na szerszych ekranach (od 700 px) skala jest też widoczna przy przepisie. Po przestawieniu młynka przeciągnij podziałkę pod wskazówką lub stuknij liczbę. Pamięć aktualizuje się po puszczeniu. Żółta kropka oznacza ustawienie z przepisu. Skrót „Ustaw…” pozwala je zapamiętać jednym dotknięciem. Pozostałe ustawienia można wpisać jako tekst.

W kreatorze skala określa ustawienie zalecane w przepisie. Przycisk **Zapisz** działa na dowolnym kroku po wypełnieniu wymaganych pól.

Pamięć jest wspólna dla przepisów i synchronizuje się między urządzeniami. Zielony komunikat oznacza zgodność zapamiętanego ustawienia z przepisem, żółty ostrzega o różnicy. Brak ustawienia lub nierozpoznany opis nie daje potwierdzenia zgodności. Nie jest to automatyczny odczyt sprzętu: aktualizuj pamięć po każdej fizycznej zmianie. Porównywana jest nazwa młynka, wartość i punkt odniesienia, więc „17 klików” nie jest utożsamiane z „17 klików od zera”. Zalecany opis przepisu: `Timemore C3S · 17 klików od zera`.

Zapis działa offline w IndexedDB, a po powrocie połączenia jest wysyłany na serwer. Okienko pokazuje stan synchronizacji. Sprzeczne zapisy z dwóch urządzeń wymagają porównania i wyboru wersji w okienku. Pamięć jest przechowywana osobno od kolekcji kaw: import, usuwanie kawy lub przywrócenie historii przepisów nie zmienia aktualnego ustawienia sprzętu. Kopia JSON przepisów i historia wersji obejmują kawy, nie pamięć młynków; kopia wolumenu SQLite obejmuje oba rodzaje danych. Wylogowanie usuwa również lokalną pamięć młynków. Maksymalnie 20 młynków, nazwa do 120 i ustawienie do 180 znaków.

`GET /api/v1/grinders` zwraca `{grinders, revision}`. Przez `POST /api/v1/grinders` wyślij pełną listę z ostatnią rewizją. Każdy wpis zawiera model `name`, ustawienie `setting` oraz opcjonalną nazwę wyświetlaną `label`. Zachowaj ją przy aktualizacji. Konflikt rewizji zwraca 409. Pamięć młynków ma własną rewizję.

## Logowanie w aplikacji

Ustaw `APP_USERNAME` i `APP_PASSWORD` w Coolify. Aplikacja ma własny ekran logowania. Po włączeniu logowania dostęp do przepiśnika i edycja wymagają sesji. Osobny link do menu pozwala gościom odczytać profile dostępnych kaw. Bez ustawionych danych logowania każdy, kto zna adres główny aplikacji, może także edytować przepiśnik.

Sesja trwa 30 dni, jest przechowywana w ciasteczku **HttpOnly, SameSite=Lax** i zapamiętywana również po zamknięciu PWA. Za proxy Coolify ciasteczko otrzymuje **Secure**, gdy `X-Forwarded-Proto` wskazuje HTTPS. W produkcji używaj domeny HTTPS. Serwer zapisuje wyłącznie skrót losowego tokenu sesji w SQLite. Sesje przetrwają restart kontenera. Zmiana loginu lub hasła w zmiennych środowiskowych unieważnia wcześniejsze sesje. Po 10 błędnych próbach logowania z jednego adresu następuje przerwa do 5 minut; za wspólnym proxy limit może obejmować kilka urządzeń.

Po pierwszym zalogowaniu zapisane przepisy są dostępne offline na tym urządzeniu. To celowe zachowanie osobistego przepiśnika — lokalna kopia nie jest szyfrowana osobnym hasłem. Wygasła sesja nie usuwa niewysłanych zmian: ekran logowania umożliwia ponowne zalogowanie bez utraty danych. Hasło nie jest zapisywane w IndexedDB ani w pamięci podręcznej service workera.

Więcej → Aplikacja → Wyloguj się unieważnia sesję i usuwa lokalną kopię przepisów, także z pozostałych otwartych kart tego samego profilu i adresu. Jeśli są niewysłane zmiany, aplikacja ostrzega i pozwala pobrać JSON przed potwierdzeniem. Wylogowanie wymaga połączenia z serwerem, aby zakończyć sesję; dane na serwerze pozostają. Na współdzielonym urządzeniu wyloguj się po użyciu.

Bez obu zmiennych aplikacja działa bez logowania. To jedna wspólna kolekcja, bez oddzielnych kont użytkowników.

## Informacje i kolor kawy

Każda kawa ma nazwę, opis, stały akcent z palety 8 spójnych odcieni (`rose`, `lime`, `sky`, `honey`, `lavender`, `cream`, `coral`, `teal`) oraz opcjonalne pola: palarnia (`roaster`), kraj (`country`), region (`region`), odmiana (`variety`), obróbka (`process`), stopień palenia (`roast`) i nuty smakowe (`tasting_notes`). Pola informacyjne są tekstami do 300 znaków. Nieznane wartości pozostają puste.

Kolor wybiera się podczas dodawania lub edycji kawy. Jest zapisywany przy kawie i synchronizowany między urządzeniami; sortowanie, filtrowanie oraz zmiana nazwy nie wpływają na niego. Istniejące kawy przy pierwszym uruchomieniu nowej wersji otrzymują stały kolor z migracji. Ich przepisy pozostają zachowane. Wcześniejsze lokalne zmiany są migrowane bez nadpisywania danych z drugiego urządzenia; ewentualny konflikt nadal wymaga porównania kopii.

Dane o kawie można rozwinąć pod jej nagłówkiem w sekcji „O kawie”. Palarnia i kraj pojawiają się też na karcie głównej, gdy są podane.

## Import JSON / Markdown i współpraca z AI

Wybierz **Więcej → Import przepisów**. Wklej tekst albo wybierz `.json` / `.md`. Sprawdź podgląd i zatwierdź dodanie. Otwierając import wewnątrz kawy, możesz użyć skróconego JSON `{"recipes": [...]}` lub Markdown zaczynającego się od `## Przepis: 500 ml`.

- Pełny przykład JSON: [examples/parallel-12.json](examples/parallel-12.json).
- Ten sam przepis jako zwykły Markdown: [examples/parallel-12.md](examples/parallel-12.md).
- Gotowy dopisek do wiadomości dla agenta AI: [static/ai-instructions.md](static/ai-instructions.md). Dostępny także w aplikacji pod przyciskiem „Instrukcja dla AI”, z kopiowaniem jednym kliknięciem.

Import dopasowuje kawy po nazwie bez rozróżniania wielkości liter. Dodaje nowe kawy i warianty, pomija identyczne przepisy i uzupełnia puste informacje oraz brakujący opis. Nie nadpisuje istniejących wartości ani wybranego koloru. Import obejmujący tylko informacje o kawie również ma podgląd i może być zatwierdzony. Starsze pliki bez nowych pól nadal są obsługiwane (domyślnie kolor `rose` i puste informacje). Suma zalań musi odpowiadać ilości wody, a parametry liczbowe są sprawdzane przed dodaniem. W Markdown przed pierwszym przepisem można podać `Kolor:`, `Palarnia:`, `Kraj:`, `Region:`, `Odmiana:`, `Obróbka:`, `Palenie:` i `Nuty smakowe:`. Surowy Markdown ma ustalony format opisany w instrukcji; obsługiwany jest też Markdown z blokiem `json`.

Więcej → Kopie i historia → Pobierz kopię JSON eksportuje bieżącą kolekcję, także ze zmianami niewysłanymi na serwer. Plik można później zaimportować do tej samej lub nowej instalacji.

## Usuwanie kaw i historia wersji

Usunięcie kawy usuwa jej aktywne przepisy na urządzeniu i podczas synchronizacji na serwerze. Jeśli starsze dane zawierają kilka wpisów z tą samą nazwą, potwierdzenie informuje o ich wspólnym usunięciu. Porównanie nazw ignoruje wielkość liter, dodatkowe odstępy i równoważne znaki Unicode. Formularz nie pozwala utworzyć drugiej kawy o tej samej nazwie — zamiast tego dodaj wariant do istniejącej kawy. Import sprawdza świeżą lokalną kopię danych przed wyświetleniem podglądu, więc usunięcie w innej karcie nie powinno powodować pozornych duplikatów.

Serwer jawnie usuwa przepisy powiązane z usuwaną kawą, również dla starszej bazy bez reguły `ON DELETE CASCADE`. Przy starcie usuwa osierocone przepisy, które nie mają już powiązanej kawy. Opóźniona odpowiedź synchronizacji nie cofa numeru nowszej zapisanej wersji.

**Więcej → Kopie i historia** pokazuje ostatnie 20 różnych stanów kolekcji zapisanych na serwerze. Każdy wpis ma datę, opis i liczbę kaw oraz przepisów. Historia zaczyna się od stanu zastanego przy pierwszym uruchomieniu tej wersji aplikacji; nie odzyska danych usuniętych przed jej włączeniem. Odświeżanie i ponowienie tego samego zapisu nie tworzą dodatkowych wersji.

Wybierz wpis, aby zobaczyć jego kawy i przepisy. „Przywróć tę wersję” zastępuje bieżącą kolekcję na urządzeniu i po synchronizacji zapisuje nowy stan historii. Przed zatwierdzeniem możesz pobrać bieżącą kopię JSON. Przywrócenie zastępuje też niewysłane zmiany, dlatego wymaga wyraźnego zatwierdzenia w podglądzie. Historia dotyczy całego przepiśnika.

Przeglądanie historii wymaga połączenia z serwerem. Zmiany wykonane offline trafiają do historii po synchronizacji; nie jest to osobna wersja każdego naciśnięcia przycisku offline. Poprzednie kopie usuniętej kawy mogą pozostać w historii, ale nie uczestniczą w imporcie ani w wykrywaniu duplikatów. Historia jest zapisywana w tym samym trwałym wolumenie SQLite i podlega temu samemu logowaniu co przepisy. Nie zastępuje kopii zapasowej wolumenu.

## API dla agentów AI

Ustaw w Coolify **APP_API_TOKEN** (osobny losowy sekret, co najmniej 32 znaki) i wdróż ponownie. Możesz go wygenerować lokalnie: `python3 -c "import secrets; print(secrets.token_urlsafe(32))"`. Compose przekazuje tę zmienną do kontenera. Puste pole wyłącza API agentów, niezależnie od logowania do PWA.

Agent wysyła `Authorization: Bearer TOKEN` do **`https://TWOJA-DOMENA/api/v1`**. Może odczytywać, dodawać, edytować i usuwać kawy oraz ich przepisy, a także czytać historię. Token daje pełny dostęp do wspólnej kolekcji. Przechowuj go w sekretach agenta; zmiana lub usunięcie tokenu i ponowne wdrożenie odbiera dostęp. Token nie trafia do interfejsu ani eksportu JSON. Sesje przeglądarki działają niezależnie.

- Instrukcja do przekazania agentowi: [static/agent-api.md](static/agent-api.md), dostępna po wdrożeniu pod **`/agent-api.md`**.
- Specyfikacja OpenAPI: [static/openapi.json](static/openapi.json), dostępna pod **`/api/openapi.json`**. Oba dokumenty są publiczne, bez danych i sekretów.
- Tworzenie kawy i dodawanie jej przepisów to osobne żądania. Odpowiedź utworzenia zawiera identyfikator nowego obiektu. Nie używaj formatu importu plików jako treści żądania API.
- `PATCH` zmienia podane pola. `ETag` i opcjonalny `If-Match` chronią przed nadpisaniem nowszych zmian (412). Powtórzone utworzenie kawy o tej samej nazwie lub identycznego przepisu zwraca 409 z identyfikatorem istniejącego obiektu.

Zmiany są zapisywane w tej samej bazie i historii wersji. PWA pobierze je przy kolejnej synchronizacji; niewysłane zmiany lokalne nadal podlegają ochronie przed konfliktem. API wymaga połączenia z serwerem i HTTPS w produkcji. Nie wymaga dodatkowego portu ani usługi w Coolify.

## Kopie zapasowe

Włącz w Coolify kopię trwałego wolumenu. Przy ręcznym kopiowaniu pliku bazy zatrzymaj usługę na czas kopiowania albo użyj mechanizmu SQLite backup. Nie uruchamiaj `docker compose down -v`, jeśli chcesz zachować przepisy — opcja `-v` usuwa wolumen. Uruchamiaj jedną instancję usługi na jednym wolumenie.

## Sprawdzenie

```sh
python3 -m unittest discover -s tests -v
node --test tests/*.test.mjs
```

Node służy wyłącznie do testów importera; aplikacja i obraz Dockera go nie wymagają.

Backend korzysta wyłącznie z biblioteki standardowej Pythona, frontend z HTML, CSS i JavaScript, a trwałe dane z SQLite.

Czcionka [Barlow Condensed](https://github.com/google/fonts/tree/main/ofl/barlowcondensed) jest dołączona lokalnie na licencji SIL Open Font License; treść licencji: `static/fonts/OFL.txt`.


## Wiele młynków i AeroPress

Wybierz **Więcej → Młynki → Dodaj młynek**. Fellow Ode 2 ma preset z pozycjami pośrednimi (np. `4`, `4 + 1`, `4 + 2`, `5`), a każdy zapisany młynek zachowuje osobne ustawienie. W formularzu przepisu wybierasz model oraz jego ustawienie; nie przeliczamy ustawień między modelami.

Formularz obsługuje Przelew/V60, AeroPress, French press i inną metodę. AeroPress ma pola ułożenia, początku i czasu przeciskania oraz dolewki po parzeniu. Dolewka nie wchodzi do `volume`, sumy zalań ani proporcji wody do kawy podczas parzenia. Przykłady formatu: [JSON](examples/aeropress.json) i [Markdown](examples/aeropress.md).

Presety, aliasy, skale młynków i etykiety metod znajdują się w [static/config.json](static/config.json). Plik [static/config.schema.json](static/config.schema.json) opisuje dozwoloną konfigurację. Bieżące ustawienia fizycznych młynków zapisuj w aplikacji — są synchronizowane osobno od publicznej konfiguracji.
