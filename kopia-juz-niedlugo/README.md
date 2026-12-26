# Strona „Już niedługo”

Kinowe intro w stylu Minecrafta: kosmos, meteor, Ziemia, wybuch, logo i napis.
Zwykłe pliki statyczne, bez instalowania i budowania. Działa na GitHub Pages i po dwukliku w `index.html`.

## Wrzucenie na GitHub Pages

1. Załóż nowe repozytorium na github.com (publiczne).
2. „Add file” → „Upload files” i przeciągnij zawartość tego folderu (`index.html` musi być na samej górze repozytorium).
3. „Settings” → „Pages” → Source: „Deploy from a branch”, gałąź `main`, folder `/ (root)`, „Save”.
4. Po chwili adres strony pojawi się w tym samym miejscu.

## Co gdzie zmienić

- Mały tekst pod napisem i tytuł karty: `index.html`
- Duży napis: `WORDS` i litery `GLYPHS` w `js/title.js`
- Tekst na starcie („Kliknij, aby rozpocząć”): `index.html`. Pojawia się tylko wtedy, gdy przeglądarka blokuje dźwięk.
- Dźwięk (syntezowany, bez plików): `js/sound.js`
- Czasy ujęć (np. kiedy pojawia się meteor): `CUT` w `js/main.js`

Podgląd dowolnej sekundy w konsoli przeglądarki: `METEOR.seek(12)`, wznowienie: `METEOR.play()`.

Użyte: Three.js (MIT), Pixelify Sans (OFL), kontury lądów Natural Earth (domena publiczna).