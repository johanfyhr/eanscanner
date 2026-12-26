# EAN-skanner

Skanna en EAN-streckkod med mobilen och få SKU-id och varutext från `sku.csv`.

## Publicera på GitHub Pages
1. Skapa ett nytt repository på GitHub, t.ex. `ean-skanner`.
2. **Add file → Upload files**: ladda upp alla filer (direkt i roten) och välj **Commit changes**.
3. **Settings → Pages**: välj *Deploy from a branch*, `main`, `/ (root)` och **Save**.
4. Efter någon minut finns appen på `https://DITTNAMN.github.io/ean-skanner/`.

## Installera
- **iPhone:** öppna adressen i Safari → Dela → *Lägg till på hemskärmen*.
- **Android:** öppna i Chrome → menyn ⋮ → *Installera app* / *Lägg till på startskärmen*.

Tillåt kameran när appen frågar.

## Byt ut sku.csv
Rubrikraden ska vara `EAN;SKU;Varutext` (även `,` eller tabb fungerar).
Formatera EAN-kolumnen som **text** eller heltal utan decimaler i Excel, annars kan koderna bli `7,31E+12`.
Ladda upp den nya filen med samma namn. Öppna sedan appen på nytt med nätanslutning.

## Viktigt
En GitHub Pages-sida är normalt **publik**, även om repot är privat. Lägg inte upp hemliga uppgifter i `sku.csv`.
