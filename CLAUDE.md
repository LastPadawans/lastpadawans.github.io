# CLAUDE.md

## What this is

Counter list for **The Last Padawans**, a guild in *Star Wars: Galaxy of Heroes* (SWGOH), for the
**Territory Wars (TW)** game mode. Members look up an enemy defense team (squad or fleet) and see
which offense teams beat it, with difficulty, minimum gear and notes.

**Current stage: prototype.** Data is a single static JSON file edited by hand and deployed to
GitHub Pages. **Planned:** a backend + database so guild officers can update counters themselves
without editing JSON. Keep today's code simple, but don't make choices that block that move.

## Stack & commands

Vite + TypeScript + SCSS, no framework. Hosted on GitHub Pages under `/LastPadawansCounters/`
(see `vite.config.ts` `base`).

```bash
npm run dev       # local dev server
npm run validate  # validate public/data/counters.json against the schema
npm run portraits # fill missing team images from the swgoh.gg API, matched by leader name
npm run build     # tsc --noEmit + vite build into dist/
```

CI (`.github/workflows/deploy.yml`) runs validate + build on every PR and push; pushes to `main` deploy.

## Layout

- `public/data/counters.json` — all counter data (the "database" for now).
- `schema/counters.schema.json` — JSON Schema for that file; `scripts/validate-data.js` also checks unique ids.
- `src/api/types.ts` — domain model. **Must stay in sync with the schema.**
- `src/api/counters-api.ts` — `CountersApi` facade; `JsonCountersApi` fetches the JSON once and filters in memory.
- `src/main.ts` — search box + filter tabs (All / Galactic Legends / Others / Fleets), expressed as `CounterQuery`s.
- `src/ui/render.ts` — HTML string rendering of counter cards.
- `src/styles/` — SCSS tokens, base and components. Mobile-first.

## Conventions

- **UI only talks to `CountersApi`.** Never fetch the JSON or filter data elsewhere. The future backend
  is a new implementation of the same interface (filtering moves server-side), swapped in at the
  `countersApi` export.
- **Data model changes touch three places:** `schema/counters.schema.json`, `src/api/types.ts`, and the
  data file. Run `npm run validate` and `npm run build`.
- Counter `id`s are unique lowercase kebab-case. Tags are lowercase kebab-case and searchable
  (character acronyms like `slkr`, `jml` are encouraged).
- The `galactic-legend` tag on a defense drives the GL / Others filter tabs.
- **Escape all data in rendered HTML** with the `escape` helper in `render.ts`; the content will
  eventually come from officer input via the backend.
- User-facing text is **European Portuguese (pt-PT)**; code, comments and docs are in English.
- Character and faction names use the official in-game English names (exactly as on swgoh.gg):
  `npm run portraits` matches leader names to swgoh.gg units and fills `image` with their CDN URL.
  It shells out to curl because swgoh.gg's Cloudflare blocks Node's `fetch`. Not run in CI.
