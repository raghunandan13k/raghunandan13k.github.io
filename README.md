# Family Tree

Static site for GitHub Pages. Open `index.html` through a web server (GitHub Pages works as-is).

## Structure
- `index.html` – page
- `css/style.css` – styling
- `js/app.js` – loads data, draws the tree (Google Charts OrgChart)
- `data/*.json` – one file per family

## Editing data
Each person is one line in `data/<family>.json`:

    {"id":"20011","name":"SATHISH CHANDRA","parent":"2001","alive":true,"gender":"M"}

Optional fields: `photo` (image URL), `mobile`, `whatsapp`, `email`, `birthday`.
The root person has `"parent": ""`. A parent must appear above their children.
Keep commas between lines and no comma after the last one.

## Links
`index.html#koliwada` shows only that family (the family dropdown is hidden).
Other keys: `kolkunte`, `bellary`, `arsikere`.

## Testing locally
Browsers block `fetch` on `file://`, so run:

    python3 -m http.server 8000

then open http://localhost:8000
