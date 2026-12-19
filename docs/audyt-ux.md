# Bloom · audyt interfejsu i obsługi

Punktem odniesienia jest commit `d08da34`. Największy problem pojawiał się na końcu przepisu. Pasek nawigacji przykrywał przyciski, a po otwarciu „Więcej” użytkownik dostawał nawet kilkanaście podobnych akcji. Trzeci problem dotyczył skrótów. Po dotknięciu brakującego ustawienia można było przez pomyłkę zmienić pamięć innego młynka.

## Co się zmieniło

| Obszar | Problem | Poprawka |
| --- | --- | --- |
| Dolna nawigacja | Pasek nachodził na treść i przyciski. | Pływający pasek zawiera „Kawy”, „Dodaj kawę” i „Więcej”. Zapas na końcu strony pozwala przewinąć ostatnie akcje ponad pasek i systemowy obszar gestów. Na telefonie podpisy są pod ikonami, na tablecie obok nich. |
| Więcej | Podobny wygląd wszystkich akcji utrudniał szybki wybór. Import występował dwukrotnie. | Dwa duże skróty prowadzą do menu gości i młynków. Pod nimi są synchronizacja, kopie z historią, import przepisów, instrukcja AI i dostępne opcje aplikacji. Na karcie kawy pozostał skrót „Import do tej kawy”. |
| Powrót | Część ekranów miała przycisk na dole, część w nagłówku. Trudno było odróżnić wyjście od cofnięcia. | Strzałka wraca o jeden poziom, krzyżyk zamyka panel. Klawisz Escape działa jak powrót. Po zamknięciu panelu fokus wraca do przycisku, który go otworzył. |
| Kolekcja | Wyszukiwarka i dodatkowy przycisk dodawania zabierały miejsce nad kawami. | Wyszukiwanie mieści się obok tytułu, na małym ekranie rozszerza się po dotknięciu. Pusty wynik można wyczyścić. Siatka ma od dwóch do czterech kolumn. |
| Przepis | „Dodaj działania” otwierało wybór metody. Bez modelu młynka użytkownik trafiał do pierwszego urządzenia z pamięci. | Skróty prowadzą wprost do „Parzenia” lub „Sprzętu”. Pusty przelew pozwala od razu dodać zalania. Brak wskazówek nie pozostawia pustej kolumny. |
| Młynki | Edytor powtarzał nazwę modelu i miał dwa przyciski zamknięcia. Początek skali wyglądał jak wybrana wartość. | Model jest w tytule. Zmiana zapisuje się automatycznie. W kreatorze skala może podpowiedzieć zapamiętaną pozycję tego modelu. Trzeba ją zatwierdzić dotknięciem lub przesunięciem. |
| Kreatory | Na wąskim telefonie ostatni krok i nazwy czynności były obcięte. Anulowanie usuwania przerywało edycję. | Przyciski kroków mieszczą się na ekranie. Pole czynności dostaje osobny wiersz. Anulowanie przywraca ten sam krok wraz z wpisanym tekstem. |
| Import i historia | Przejścia do instrukcji lub podglądu miały własne wzorce powrotu. Informacje zwrotne mogły zniknąć pod oknem. | Powrót zachowuje treść importu. Po powrocie z wersji zaznaczony jest jej wiersz. Komunikaty panelu są widoczne w nim. Kopię JSON można pobrać także bez historii online. |
| Konto i zapis | Logo powtarzało się na ekranie logowania. Potwierdzenie „Zapisano” zasłaniało akcje przepisu. | Jedno oznaczenie Bloom. Stan w nagłówku otwiera osobne informacje o przepisach i młynkach. Zwykły zapis ma niewizualne potwierdzenie dla czytnika ekranu. |

## Kontrola działania

Próby wykonano w przeglądarce na lokalnych, oddzielnych bazach demonstracyjnych. Sprawdzono szerokości 320, 375, 390, 820 i 1280 px oraz telefon w poziomie 844 × 390 px. Były to próby wybranych ścieżek na różnych szerokościach.

| Próba | Wynik |
| --- | --- |
| Wyszukiwanie, wyczyszczenie, otwarcie przepisu i powrót | Filtr zostaje po powrocie. Ostatnie akcje można przewinąć ponad pasek. |
| Menu, szybki powrót, Escape, historia | Działa nawigacja w obu kierunkach. Po zamknięciu aktywny jest odpowiedni przycisk. |
| AeroPress, V60, Cold brew, French press | Sprawdzono zmianę wariantu, edycję zalań i osi czasu oraz zapis nowego przepisu już na kroku porcji. |
| Fellow Ode 2 i Timemore C3S | Zmiana pokrętła, zgodność z przepisem, powrót do wartości z przepisu oraz widok obu modeli po ponownym otwarciu. |
| Asystent | Sprawdzono odliczanie, pierwszą czynność, interakcję z kulą, wyciszenie, pauzę, potwierdzenie zakończenia i powrót. |
| Import | Błędne dane pokazują komunikat. Po powrocie z instrukcji i podglądu poprawny JSON pozostaje w polu. |
| Logowanie | Sprawdzono błędne hasło, poprawne logowanie, anulowanie wylogowania i ostrzeżenia o niewysłanych danych. |
| PWA bez dostępu do serwera | Po odłączeniu serwera strona otworzyła się ponownie. Dodana kawa i zmiana młynka przetrwały kolejne odświeżenie. Po przywróceniu dostępu, ręcznej synchronizacji, wylogowaniu i zalogowaniu oba zapisy wróciły z serwera. |
| Aktualizacja PWA | Nową wersję uruchomiono z „Więcej” → „Aplikacja”. Zachowano kolekcję oraz otwarty przepis. |
| Menu dla gości | Na siedem kaw w kolekcji gość widział sześć dostępnych. Sprawdzono powiększenie, następny profil i brak funkcji właściciela. Bez serwera udostępnianie pokazuje możliwość ponowienia próby. |

### Dolna nawigacja w zainstalowanej aplikacji

W symulacji ekranu 402 × 874 px skrócono zarówno obszar pozycjonowania stałych elementów, jak i `100dvh` do 812 px. Górny i dolny margines systemowy wynosiły odpowiednio 62 i 34 px. Ten układ odpowiada [zgłoszeniu WebKit 313800](https://bugs.webkit.org/show_bug.cgi?id=313800). Sama zmiana marginesów w podglądzie pomija ten przypadek.

Przed poprawką pod paskiem zostawało 96 px. Po zmianie odstęp wyniósł 28 px do ramki i 34 px do przycisków. Taki sam wynik uzyskano, gdy pasek systemowy znajdował się poza obszarem aplikacji i górny margines wynosił 0 px. Po przewinięciu do końca przepisu nad nawigacją pozostały 24 px.

## Co sprawdzić na urządzeniach

1. **iPhone z Bloom na ekranie początkowym.** Sprawdzić położenie paska przy systemowym obszarze gestów i klawiaturze ekranowej podczas wyszukiwania oraz importu. Sprawdzić ukrycie opcji instalacji po uruchomieniu z ikony.
2. **iPad i drugi telefon.** Przesunąć skalę palcem, obrócić ekran i porównać ustawienie na drugim urządzeniu. Zeskanować QR z domeny osiągalnej dla gościa. Adres lokalny wskazuje urządzenie, które go otwiera.
3. **Dostępność.** Sprawdzić VoiceOver, powiększony tekst systemowy i ograniczenie ruchu. Powrót klawiaturą przetestowano w przeglądarce, a przerwanie animacji i ograniczenie ruchu pokrywają testy automatyczne.

Audyt dotyczy interfejsu i działania aplikacji. Nie obejmował wdrożenia na produkcję ani zmian w prywatnej kolekcji.
