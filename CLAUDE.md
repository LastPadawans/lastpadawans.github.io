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
(see `vite.config.ts` `base`). Backend: Supabase project `bawvvsgdglhwfkjvnwup` (Discord login,
Postgres, Edge Functions), managed with the Supabase CLI from `supabase/` (`npx supabase …`).

```bash
npm run dev       # local dev server
npm run validate  # validate public/data/counters.json against the schema
npm run portraits # fill missing team images from the swgoh.gg API, matched by leader name
npm run test      # node:test unit tests (Discord role mapping)
npx supabase db push                            # apply supabase/migrations to the project
npx supabase functions deploy check-membership  # deploy the Edge Function
npm run build     # tsc --noEmit + vite build into dist/
```

CI (`.github/workflows/deploy.yml`) runs validate + build on every PR and push; pushes to `main` deploy.

## Layout

- `public/data/counters.json` — all counter data (the "database" for now).
- `schema/counters.schema.json` — JSON Schema for that file; `scripts/validate-data.js` also checks unique ids.
- `src/api/types.ts` — domain model. **Must stay in sync with the schema.**
- `src/api/counters-api.ts` — `CountersApi` facade; `JsonCountersApi` fetches the JSON once and filters in memory.
- `src/api/auth-api.ts` — `AuthApi` facade (signIn, restoreSession, signOut); `SupabaseAuthApi` uses Discord login.
- `src/api/supabase.ts` — the Supabase client (URL and publishable key are public by design).
- `supabase/migrations/` — database schema (`memberships` table with RLS).
- `supabase/functions/check-membership/` — Edge Function (Deno): asks Discord, via a read-only bot, for
  the user's roles on the guild server and upserts `memberships`. Guild/role IDs in `roles.ts`.
- `src/main.ts` — login gate, then search box + filter tabs (All / Galactic Legends / Others / Fleets), expressed as `CounterQuery`s.
- `src/ui/render.ts` — HTML string rendering of counter cards.
- `src/styles/` — SCSS tokens, base and components. Mobile-first.

## Conventions

- **UI only talks to `CountersApi` and `AuthApi`.** Never fetch the JSON files or check credentials
  elsewhere. The future backend is a new implementation of the same interfaces, swapped in at the
  `countersApi` / `authApi` exports.
- **Access comes from Discord roles**, checked server-side on every visit: Lider → leader,
  Officer → officer, Padawans → member, anyone else refused. Never trust role or Discord ID from the
  client or from `user_metadata` (user-editable); the function reads the Discord identity via the
  admin API. Authorization for data belongs in RLS policies, not in the UI.
- **Every new table needs explicit GRANTs** in its migration (the hosted project does not auto-grant
  to `anon`/`authenticated`/`service_role`), plus RLS. Never edit an applied migration; add a new one.
- **Secrets never enter the repo or the site**: the Discord client secret and `DISCORD_BOT_TOKEN`
  live only in Supabase. `counters.json` is still public until counters move to the database.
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
