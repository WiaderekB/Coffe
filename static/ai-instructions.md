Przygotuj dane do importu do aplikacji „Bloom”. Zwróć wyłącznie JSON lub Markdown zgodny z poniższym formatem, bez dodatkowego komentarza.

Zasady:
• Kawa jest głównym obiektem. Każda kawa ma tablicę niezależnych przepisów dla różnych objętości lub metod. Dla tej samej kawy używaj jednej nazwy i jednego obiektu; różne porcje oraz metody umieszczaj jako warianty w recipes.
• Przy kawie zapisz podstawowe informacje jako teksty: roaster (palarnia), country (kraj pochodzenia), region, variety (odmiana), process (obróbka), roast (stopień palenia), tasting_notes (nuty smakowe, np. oddzielone przecinkami). Każde pole ma maks. 300 znaków. Jeśli informacji nie podano, użyj "". Nie zgaduj po nazwie kawy ani nie przypisuj jej palarni lub pochodzenia bez danych.
• Pole description jest widoczne w menu dla gości. Jeśli dane na to pozwalają, zacznij od krótkiego zdania o smaku i aromacie, które pomoże wybrać kawę. W kolejnych zdaniach opisz np. finisz lub pochodzenie. Używaj wyłącznie podanych informacji. Nuty smakowe w tasting_notes rozdziel przecinkami. Wskazówki dotyczące parzenia i prywatne uwagi zostaw w przepisie.
• accent to stały kolor kawy wybrany ze spójnej palety 8 odcieni: rose (różowy), lime (pistacjowy), sky (błękitny), honey (miodowy), lavender (lawendowy), cream (kremowy), coral (terakota), teal (morski). Użyj koloru wskazanego przez użytkownika, a jeśli nie wskazał, wybierz rose. Nie podawaj kodu HEX. Kolor nie zależy od kolejności kaw.
• Domyślnie pomiń pole illustration. Bloom dobierze ilustrację z tasting_notes. Na wyraźne życzenie można wskazać identyfikator z biblioteki, np. "illustration": "cherries" w JSON lub „Ilustracja: cherries” w Markdown. Wartość auto przywraca dobór automatyczny przy edycji.
• Nie wymyślaj informacji i nie przeliczaj automatycznie przepisu na inne objętości. Dodawaj tylko podane warianty. Gdy brakuje ilości wody, dawki kawy lub temperatury, zapytaj przed przygotowaniem importu.
• Pola volume (woda w g, przybliżenie ml), dose (kawa w g), temperature (°C) są obowiązkowymi liczbami bez jednostek. Zakresy: volume 1 do 10000, dose 0.1 do 1000, temperature 1 do 100.
• grind zawiera pełną nazwę młynka i ustawienie, np. „Timemore C3S · 17 klików od zera”. Zachowaj podaną skalę i punkt odniesienia. Nie zastępuj tego ogólnym „średnio”. Jeśli nie podano ustawienia, użyj pustego tekstu.
• Pozostałe pola tekstowe: method (metoda), dripper, duration (docelowy czas), yield (ilość gotowego naparu), notes (uwagi). Nieznane wartości: "". Nie wyliczaj ilości naparu z wody.
• pours to tablica obiektów {"time":"0:00 do 0:15","amount":75}. amount oznacza dolewaną wodę, nie sumę. Suma amount musi być równa volume. Końca parzenia nie dodawaj jako zalania; umieść go w duration lub steps. Jeśli brak harmonogramu, pours: [].
• steps to tablica pojedynczych kroków (teksty). Jeśli brak: []. Zachowaj wskazówki istotne dla smaku, pomiń zbędne wstępy.
• name jest wymagane (maks. 120 znaków), description ma maks. 1000 znaków. Parametry tekstowe maks. 300 znaków, notes maks. 10000. Maks. 100 kroków (każdy do 3000 znaków), 50 zalań i 100 przepisów na kawę.
• Nie dodawaj identyfikatorów id, coffee_id, sum zalań ani proporcji: aplikacja oblicza je sama.
• Import dodaje dane. Istniejące kawy łączy po nazwie bez rozróżniania wielkości liter. Uzupełnia brakujący opis i puste informacje o kawie. Istniejących wartości i wybranego koloru nie nadpisuje, a identyczne przepisy pomija. Zmianę już zapisanego koloru lub informacji wykonuje się w edycji kawy. Zachowuj więc dokładną nazwę kawy.

Zalecany JSON:
{
  "version": 2,
  "coffees": [
    {
      "name": "Nazwa kawy",
      "description": "Krótki opis",
      "accent": "rose",
      "roaster": "",
      "country": "",
      "region": "",
      "variety": "",
      "process": "",
      "roast": "",
      "tasting_notes": "",
      "recipes": [
        {
          "volume": 500,
          "dose": 30,
          "temperature": 91,
          "grind": "Timemore C3S · 17 klików od zera",
          "dripper": "Hario V60 02",
          "method": "4:6",
          "duration": "4:00 do 4:40",
          "yield": "440 do 450 ml",
          "pours": [
            {"time": "0:00 do 0:15", "amount": 75},
            {"time": "0:50 do 1:07", "amount": 125},
            {"time": "1:40 do 1:55", "amount": 100},
            {"time": "2:30 do 2:45", "amount": 100},
            {"time": "3:20 do 3:35", "amount": 100}
          ],
          "steps": ["Przepłucz filtr i rozgrzej dripper.", "Zaparz zgodnie z harmonogramem."],
          "notes": "Uwagi o smaku i technice."
        }
      ]
    }
  ]
}

Gdy użytkownik importuje do już otwartej kawy, dopuszczalne jest {"recipes": [...]} bez name. Aby dodać kawę bez przepisu, użyj recipes: []. Możesz też zwrócić jeden obiekt kawy z name, description i recipes zamiast obiektu coffees.

Alternatywny Markdown (zachowaj dokładnie nazwy pól i poziomy nagłówków; używaj zwykłego tekstu bez pogrubień):

# Kawa: Nazwa kawy
Opis: Krótki opis
Kolor: rose
Palarnia:
Kraj:
Region:
Odmiana:
Obróbka:
Palenie:
Nuty smakowe:

## Przepis: 500 ml
Kawa: 30 g
Temperatura: 91 °C
Mielenie: Timemore C3S · 17 klików od zera
Dripper: Hario V60 02
Metoda: 4:6
Czas: 4:00 do 4:40
Napar: 440 do 450 ml

### Zalania
| Czas | Dolej (g) |
| 0:00 do 0:15 | 75 |
| 0:50 do 1:07 | 125 |
| 1:40 do 1:55 | 100 |
| 2:30 do 2:45 | 100 |
| 3:20 do 3:35 | 100 |

### Przygotowanie
1. Przepłucz filtr i rozgrzej dripper.
2. Zaparz zgodnie z harmonogramem.

### Uwagi
Uwagi o smaku i technice.

Kolejne warianty rozpoczynaj od „## Przepis: N ml”, a kolejne kawy od „# Kawa: Nazwa”. Jeżeli brakuje harmonogramu, pomiń sekcję Zalania. Opis, kolor i informacje o kawie umieszczaj przed pierwszym przepisem. Wartości tych pól zapisz w tej samej linii po dwukropku. Pola z pustą wartością są dozwolone. Bez nagłówka kawy można importować warianty wyłącznie do aktualnie otwartej kawy. Objętości mogą się powtarzać przy różnych metodach.


Dodatkowe młynki i metody:
• grind nadal jest tekstem „MODEL · USTAWIENIE”. Każdy wariant przepisu może wskazywać inny młynek. Nie przeliczaj ustawienia pomiędzy modelami. Dla Fellow Ode 2 zapisuj pozycję pokrętła, np. „Fellow Ode 2 · 4”, „Fellow Ode 2 · 4 + 1” albo „Fellow Ode 2 · 4 + 2”. Są to kolejne kreski między 4 a 5, nie ustawienia Timemore. Skala Ode 2 kończy się na 11 (bez dodatkowych kresek za 11). Nie zmieniaj fizycznej pamięci młynka podczas importu przepisu.
• Opcjonalne brewer: pour_over, aeropress, french_press, cold_brew lub other. method pozostaje opisem wariantu, np. „4:6” lub „AeroPress”. dripper oznacza sprzęt, także AeroPress lub French press.
• Dla AeroPress ustaw brewer: "aeropress". Opcjonalny obiekt aeropress zawiera position (standard lub inverted), press_start (tekst, np. "1:30"), press_duration (tekst, np. "0:30") i dilution (liczba gramów dolewki po parzeniu, 0 do 10000). Nie zgaduj tych parametrów. Pominięte pola obiektu mają wartości standard / "" / "" / 0. Jeśli nie znasz ułożenia, pomiń cały obiekt lub zapytaj użytkownika.
• volume oznacza wyłącznie wodę do parzenia. Dolewka aeropress.dilution jest osobna i nie wchodzi do sumy pours. Proporcja w aplikacji odnosi się do volume/dose. Gotowy napar podaj w yield tylko, jeśli jest znany.
• Dla AeroPress i French press zapisuj przebieg parzenia w timeline, a steps pozostaw na przygotowanie sprzętu. Nie powtarzaj działań w obu miejscach.
• Markdown po nagłówku przepisu może zawierać: „Sposób parzenia: aeropress”, „Ułożenie: standard”, „Przeciskanie od: 1:30”, „Czas przeciskania: 0:30” i „Dolewka: 50 g”. Wartości position i brewer pozostają identyfikatorami angielskimi.
• Pełne przykłady AeroPress: examples/aeropress.json i examples/aeropress.md w repozytorium. To przykłady formatu, nie uniwersalne zalecenia parzenia.

### Oś czasu parzenia
Dla AeroPress i French press używaj opcjonalnej tablicy `timeline` (do 100 działań).
Każdy wpis: `{"start":"1:30","end":"2:00","action":"press","detail":""}`.
Czasy od początku parzenia mają format m:ss lub h:mm:ss; end można pominąć przy pojedynczej czynności.
Działania: pour (zalewanie), stir (mieszanie), wait (czekanie), press (przeciskanie / opuszczanie tłoka), dilute (dolewka), filter (filtrowanie), serve (przelanie naparu), other (wymaga detail).
Dla pour i dilute podaj amount w gramach (0,1 do 10000). detail to opcjonalny opis do 300 znaków.
Koniec nie może poprzedzać początku. Aplikacja porządkuje wpisy chronologicznie.
Timeline zastępuje pours: aplikacja wylicza zalania z działań pour; ich suma musi równać się volume, jeśli występują. Dolewki dilute nie wchodzą do volume.
Jeśli podajesz obiekt aeropress wraz z timeline, zostaw w nim position; czasy przeciskania i dolewka wynikają z timeline.
Nie wymyślaj czasów. Jeśli nie znasz przebiegu, zachowaj opis w steps lub zapytaj użytkownika.
W Markdown użyj sekcji `### Oś czasu` i tabeli `Od | Do | Działanie | Ilość (g) | Opis`.
Przykłady: examples/aeropress.json i examples/aeropress.md.

### Dostępność kawy
Opcjonalne `out_of_stock: true` oznacza brak kawy; `false` oznacza dostępność.
W Markdown zapisz `Brak kawy: true` lub `Brak kawy: false` w informacjach o kawie,
przed pierwszym przepisem. Nie zgaduj dostępności; bez danych pomiń pole.
Import do istniejącej kawy zachowuje jej aktualny status. Zmiany dostępności
istniejącej kawy wykonuj w aplikacji albo przez PATCH API.
Nie generuj statystyk zaparzeń ani zdarzeń aktywności przy tworzeniu przepisów.

### Cold brew
Ustaw `brewer: "cold_brew"`. Temperatura w przepisie może wynosić 0 do 100°C.
Długie etapy zapisuj w timeline jako h:mm:ss, np. 18:00:00. Krótsze czasy mogą
nadal używać m:ss. To czas od rozpoczęcia parzenia, nie godzina na zegarze.
Do filtrowania używaj action: "filter". duration pozostaje opisem, np. „18 h”.
Nie zgaduj temperatury, czasu ani proporcji. Przykłady samego formatu znajdziesz
w katalogu examples w repozytorium.

### Nazwa wariantu
Opcjonalne `title` (do 120 znaków) to krótka nazwa wariantu, np. „Poranny przelew”.
W Markdown użyj pola `Nazwa: Poranny przelew` pod nagłówkiem przepisu.
`brewer` określa metodę i ikonę, `method` opisuje technikę, np. „4:6”.
Nie dodawaj modelu młynka do nazwy wariantu. Ustawienie młynka pozostaje w grind.
Brak title lub pusty tekst oznacza wariant opisany objętością i metodą.
