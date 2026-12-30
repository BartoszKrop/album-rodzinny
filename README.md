# Album rodzinny

Prywatny album z filmami, zamknięty na hasło. Filmy są na YouTube (niepubliczne), a tu leży tylko strona i zaszyfrowana lista (`dane.json`). Bez hasła nie da się odczytać ani tytułów, ani linków.

## Jednorazowe ustawienie

1. **Settings → Secrets and variables → Actions → New repository secret**, dodaj dwa sekrety:
   - `HASLO`: hasło do albumu, najlepiej kilka słów (im dłuższe, tym bezpieczniej, bo zaszyfrowany plik jest publiczny),
   - `PLAYLISTY`: linki do playlist, każdy w osobnym wierszu.
2. **Settings → Pages**: Source `Deploy from a branch`, Branch `main`, folder `/ (root)`, Save.

Po chwili album jest pod adresem `https://<twój-login>.github.io/album-rodzinny/`.

## Nowy album

1. Na YouTube zrób niepubliczną playlistę z niepublicznymi filmami. Jedna playlista to jeden album, a jego nazwą w spisie treści jest nazwa playlisty. Zacznij ją od daty: `07 2007 Nazwa` (miesiąc i rok) albo `2007 Nazwa` (sam rok). Spis układa się sam od najstarszych, więc kolejność dodawania nie ma znaczenia; w danym roku albumy bez miesiąca są na końcu. Filmy nazywaj `2009 Zakopane 01`: z nich album bierze rok i kolejność.
2. Skopiuj link do playlisty przyciskiem „Udostępnij”.
3. Dopisz go do sekretu `PLAYLISTY`. GitHub nie pokazuje starej zawartości sekretu, więc trzymaj listę linków także u siebie, np. w notatkach, i wklejaj całą.
4. **Actions → Aktualizuj album → Run workflow**.

Zdjęcia: udostępnij album w Zdjęciach Google linkiem i dopisz ten link w osobnym wierszu, raz na album. Skrypt odczyta nazwę albumu i połączy go z playlistą o tej samej nazwie (wielkość liter, polskie znaki i rok nie muszą się zgadzać). Album bez pary pojawi się w spisie jako same zdjęcia. Nowe zdjęcia w tym samym albumie nie wymagają żadnej zmiany. Połączenie można też wymusić, wpisując oba linki w jednym wierszu:

    <link do playlisty> <link do albumu ze zdjęciami>

## Nowy film w istniejącej playliście

Na okładce (albo na ekranie z hasłem) dotknij trzy razy szybko napisu „Album rodzinny”. Przeglądarka sama odczyta playlisty z YouTube i dołoży nowe filmy, ale tylko na tym urządzeniu. Żeby zobaczyli je wszyscy, uruchom aktualizację w Actions.

## Na własnym komputerze (zamiast Actions)

Potrzebny jest Node.js 20 lub nowszy. Zapisz linki w pliku `playlisty.txt` (git go pomija), uruchom `node skrypt/aktualizuj.mjs`, podaj hasło i wyślij zmieniony `dane.json`.

## Warto wiedzieć

- Film niepubliczny może obejrzeć każdy, kto pozna jego link. Hasło chroni listę linków, a nie sam film na YouTube.
- Hasło będące jedną spacją (`HASLO=' '`) wyłącza pytanie: album otwiera się sam każdemu, kto zna adres.
- Zmiana hasła: zmień sekret `HASLO` i uruchom aktualizację. Stare wersje pliku zostają w historii repozytorium i nadal otwiera je stare hasło.

Okładka i naklejki to własne rysunki SVG. Kroje: Oooh Baby i Mynerve (licencja OFL, pliki w czcionki/).
