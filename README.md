# MeteorSMP: strona eventów

Kinowe intro w stylu Minecrafta i ogłoszenie dwóch eventów z 27 grudnia: Golden Hour i Wojny Magazynów.
Zwykłe pliki statyczne, bez instalowania i budowania. Działa na GitHub Pages i po dwukliku w `index.html`.

Poprzednia wersja („Już niedługo”) leży w całości w `kopia-juz-niedlugo`. Żeby do niej wrócić, skopiuj zawartość tego folderu na wierzch.

## Wrzucenie na GitHub Pages

1. Załóż nowe repozytorium na github.com (publiczne).
2. „Add file” → „Upload files” i przeciągnij zawartość tego folderu (`index.html` musi być na samej górze repozytorium). Folderu `kopia-juz-niedlugo` nie trzeba wrzucać.
3. „Settings” → „Pages” → Source: „Deploy from a branch”, gałąź `main`, folder `/ (root)`, „Save”.
4. Po chwili adres strony pojawi się w tym samym miejscu.

## Co gdzie zmienić

- Daty do odliczania: `js/events.js` (na samej górze)
- Nazwy, godziny, opisy i IP na ekranie końcowym: `index.html`
- Godziny i opisy w trakcie filmu: funkcja `caption` w `js/main.js`
- Nazwy eventów w kosmosie: `signSets` w `js/main.js`, litery w `F` w `js/acts.js`
- Napis MeteorSMP przy logo: `WORD` i `GLYPHS` w `js/title.js`
- Czasy ujęć: `CUT` w `js/main.js`
- Dźwięk (syntezowany, bez plików): `js/sound.js`

Podgląd dowolnej sekundy w konsoli przeglądarki: `METEOR.seek(12)`, wznowienie: `METEOR.play()`.

Użyte: Three.js (MIT), Pixelify Sans (OFL), kontury lądów Natural Earth (domena publiczna).
