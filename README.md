# Album rodzinny

Prywatny album z filmami i zdjęciami. Filmy są na YouTube (niepubliczne), zdjęcia w Zdjęciach Google, a tu leży tylko strona i zaszyfrowana lista (`dane.json`).

## Zarządzanie albumami

Na okładce dotknij trzy razy szybko napisu „Album rodzinny”. Otworzą się ustawienia: dodawanie linku do playlisty albo do udostępnionego albumu zdjęć, edycja nazwy i lat, odłączanie i odświeżanie.

Zapis dla wszystkich wymaga jednorazowo klucza: na GitHubie utwórz „fine-grained personal access token” tylko dla tego repozytorium, z uprawnieniem Contents: Read and write, i wklej go w ustawieniach pod „Dodawanie albumów”. Zostaje w pamięci przeglądarki tego urządzenia i jest wysyłany tylko do api.github.com.

- Nazwę playlisty zacznij od daty: `07 2007 Nazwa` albo `2007 Nazwa`. Nazwę albumu zdjęć wpisuje się w ustawieniach w ten sam sposób.
- Playlista i album zdjęć o tej samej nazwie łączą się w jeden album.
- Zdjęcia do albumu dociąga akcja „Dociągnij zdjęcia” po każdej zmianie. Adresy obrazków nie są oficjalnym interfejsem Google: gdyby przestały działać, „Odśwież wszystko” pobiera je na nowo, a odnośnik do Zdjęć Google zostaje w albumie.

## Na własnym komputerze (zamiast Actions)

Potrzebny jest Node.js 20 lub nowszy. Zapisz linki w pliku `playlisty.txt` (git go pomija), uruchom `node skrypt/aktualizuj.mjs` (nadpisuje albumy dodane w ustawieniach), podaj hasło i wyślij zmieniony `dane.json`.

## Warto wiedzieć

- Film niepubliczny może obejrzeć każdy, kto pozna jego link. Hasło chroni listę linków, a nie sam film na YouTube.
- Hasło będące jedną spacją (`HASLO=' '`) wyłącza pytanie: album otwiera się sam każdemu, kto zna adres.
- Zmiana hasła: zaszyfruj listę na nowo skryptem i dodaj sekret `HASLO` dla akcji. Stare wersje pliku zostają w historii repozytorium i nadal otwiera je stare hasło.

Okładka i naklejki to własne rysunki SVG. Kroje: Oooh Baby i Mynerve (licencja OFL, pliki w czcionki/).
