# LastPadawansCounters

Mobile-first Territory Wars counters for the LastPadawans guild (Star Wars: Galaxy of Heroes).
Static site (Vite + TypeScript + SCSS) hosted for free on GitHub Pages.

## Development

```bash
npm install
npm run dev       # local dev server
npm run validate  # check public/data/counters.json against the schema
npm run portraits # fill missing avatar images from swgoh.gg (needs curl)
npm run build     # type-check + production build into dist/
```

## Editing counters

All data lives in [`public/data/counters.json`](public/data/counters.json), validated by
[`schema/counters.schema.json`](schema/counters.schema.json). Editors with JSON Schema support
(VS Code) autocomplete and flag mistakes; CI blocks deploys of invalid data.

```jsonc
{
  "id": "slkr",                      // unique, lowercase-kebab
  "type": "squad",                   // "squad" | "fleet"
  "defense": {
    "leader": "Supreme Leader Kylo Ren",
    "faction": "First Order",        // shown under the name
    "image": "images/slkr.png",      // optional: https://… or a file in public/images/
    "members": ["General Hux", "..."],
    "tags": ["slkr", "galactic-legend", "first-order"]  // searchable; acronyms welcome
  },
  "notes": "Matar o Hux primeiro.",  // optional: tips for attacking this defense
  "offense": [
    {
      "leader": "...",
      "condition": "sem Dark Rey",   // optional: which defense variant this is for
      "difficulty": "easy",          // optional: "easy" | "medium" | "hard"
      "untested": true,              // optional: shows a "Por testar" badge
      "minGear": "R7",
      "notes": "Hera com omicron."   // spell omicrons out, e.g. "com omicron"
    }
  ],
  "avoid": ["Sith Trio (testado, falhou)"]  // optional: "Não usar" list
}
```

The `galactic-legend` tag on the defense drives the **Galactic Legends / Outras** filter tabs.

## Architecture

The UI only talks to the `CountersApi` facade in [`src/api/counters-api.ts`](src/api/counters-api.ts).
Today it reads the static JSON and filters in memory; to move to a backend, implement the same
interface against the API and swap the exported `countersApi`.

## Deploy

Every push to `main` validates, builds and deploys via `.github/workflows/deploy.yml`.
One-time setup: repo **Settings → Pages → Source: GitHub Actions**.
