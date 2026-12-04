# CLAUDE.md

## What this is

Counter list for **The Last Padawans**, a guild in *Star Wars: Galaxy of Heroes* (SWGOH), for the
**Territory Wars (TW)** game mode. Members look up an enemy defense team (squad or fleet) and see
which offense teams beat it, with difficulty, minimum gear and notes.

**Current stage:** static site on GitHub Pages + Supabase backend. Members sign in with Discord;
counters live in a database table readable only by members. Leaders and officers edit counters in the site
(write RLS, server-side edit stamps, `counters_history`, `units` table for official names/portraits).

## Stack & commands

Vite + TypeScript + SCSS, no framework. Hosted on GitHub Pages at the root of
https://lastpadawans.github.io/ (repo `LastPadawans/lastpadawans.github.io`, `base: '/'` in
`vite.config.ts`). If the URL changes, also update Supabase → Authentication → URL Configuration. Backend: Supabase project `bawvvsgdglhwfkjvnwup` (Discord login,
Postgres, Edge Functions), managed with the Supabase CLI from `supabase/` (`npx supabase …`).

```bash
npm run dev       # local dev server
npm run test      # node:test unit tests (src/**/*.test.ts and the Edge Function)
npm run units     # upsert swgoh.gg units into the units table (writes to the hosted project)
npm run backup    # save all counters to backups/ (git-ignored)
npx supabase db push --remote                   # apply supabase/migrations to the project
npx supabase functions deploy check-membership  # deploy the Edge Function
npm run build     # tsc --noEmit + vite build into dist/
```

CI (`.github/workflows/deploy.yml`) runs tests + build on every PR and push; pushes to `main` deploy.
Remote CLI commands that change the hosted project need `--yes` (agent mode), and only with the
user's go-ahead.

## Layout

- `src/api/types.ts` — domain model. **`Counter` must stay in sync with `public.counter_schema()`.**
- `src/api/counters-api.ts` — `CountersApi` facade; `SupabaseCountersApi` reads the `counters` table
  once and filters in memory (sorted by defense leader).
- `src/api/auth-api.ts` — `AuthApi` facade (signIn, restoreSession, signOut); `SupabaseAuthApi` uses Discord login.
- `src/api/supabase.ts` — the Supabase client (URL and publishable key are public by design).
- `supabase/migrations/` — database schema: `memberships`, `counters` (row = one counter in `data`
  jsonb, validated by `public.counter_schema()` via pg_jsonschema), `counters_history` (trigger),
  `units`, `counter_votes` (one 🏆 1 / 🤔 0 / 🪦 -1 vote per member per offense team), `is_member()` / `is_officer()`,
  RLS and grants.
- `scripts/sync-units.js` — refreshes `units` from the swgoh.gg API.
- `scripts/backup-counters.js` — dumps the `counters` table to `backups/` (git-ignored).
- `supabase/functions/check-membership/` — Edge Function (Deno): asks Discord, via a read-only bot, for
  the user's roles on the guild server and upserts `memberships`. Guild/role IDs in `roles.ts`.
- `src/main.ts` — login gate, then search box + filter tabs (All / Galactic Legends / Others / Fleets), expressed as `CounterQuery`s.
- `src/ui/render.ts` — HTML string rendering of counter cards (+ last edit and "Editar" for officers).
- `src/ui/editor.ts` — officer editor dialog (DOM); `src/ui/counter-form.ts` — pure form ⇄ Counter
  conversion (official names, slug ids, validation messages), unit-tested.
- `src/ui/combobox.ts` — unit-name combobox for leader fields (typing filters; ▾ always shows the
  full list with portraits). Replaces `<datalist>`, which can only show matches of the typed text.
- `src/api/votes.ts` — pure vote-tally arithmetic (unit-tested).
- `src/ui/multiselect.ts` — member picker (chips; suggests units, accepts free text; max 4 via
  `MAX_MEMBERS`, enforced in the UI only so legacy teams with more still save).
- `src/api/search.ts` — search matching (unit-tested): text matches only the enemy team's leader,
  members, tags and factions — never the counters or notes (the guild asked for this). Also the
  reverse lookup for the "Melhor uso de equipa" tab: `findUses` (counters led by / containing a
  team, ranked by `compareUses`) and `findAvoids` ("Não usar" entries, whole words). Acronyms are
  enemy-team tags owned by a single leader, and only match as the whole query.
- `src/ui/html.ts` — `escape` for every value put into HTML.
- `src/ui/loading.ts` — loading state: igniting lightsaber + random Star Wars quote (start-up,
  Discord redirect, first counters load).
- `src/styles/` — SCSS tokens, base and components. Mobile-first.

## Conventions

- **UI only talks to `CountersApi` and `AuthApi`.** Never query Supabase tables or check access
  elsewhere. The future backend is a new implementation of the same interfaces, swapped in at the
  `countersApi` / `authApi` exports.
- **Access comes from Discord roles**, checked server-side on every visit: Lider → leader,
  Officer → officer, Padawans → member, anyone else refused. Never trust role or Discord ID from the
  client or from `user_metadata` (user-editable); the function reads the Discord identity via the
  admin API. Authorization for data belongs in RLS policies, not in the UI.
- **Every new table needs explicit GRANTs** in its migration (the hosted project does not auto-grant
  to `anon`/`authenticated`/`service_role`), plus RLS. Never edit an applied migration; add a new one.
- **Secrets never enter the repo or the site**: the Discord client secret and `DISCORD_BOT_TOKEN`
  live only in Supabase.
- **Guild data never goes in the repo** (it's public, and old data was purged from history):
  no counter data in migrations or files; import/restore with one-off SQL outside the repo.
- **Data model changes:** a new migration replacing `public.counter_schema()` *before* backfilling
  rows (rows are re-checked as they're updated; disable the stamp/history triggers for format-only
  backfills), plus `src/api/types.ts`. Run `npm test` and `npm run build`.
- Counter `id`s are unique lowercase kebab-case. Tags are lowercase kebab-case and searchable
  (character acronyms like `slkr`, `jml` are encouraged).
- The GL / Others filter tabs follow the automatic "Galactic Legend" faction (no tag or checkbox).
- **Escape all data in rendered HTML** with `escape` from `src/ui/html.ts`: content is officer input.
- **Offense teams have a stable `id`** (unique within the counter, DB-enforced); votes reference it.
  Never regenerate or reuse ids on save — the editor carries them through edits and reordering.
- **Saves are optimistic-concurrency writes**: `saveCounter`/`deleteCounter` match on `updated_at`
  (the version the editor loaded); zero rows means someone else changed it — never retry blindly.
- Tests import with explicit `.ts` extensions so `node --test` runs them without a build.
- User-facing text is **European Portuguese (pt-PT)**; code, comments and docs are in English.
  Exception, on purpose: the loading quotes are Star Wars lines in English (`lang="en"`).
- Character and faction names use the official in-game English names (exactly as on swgoh.gg).
  Factions = swgoh.gg categories minus non-factions (Leader, Fleet Commander, Capital/Cargo Ship,
  Droid Destruction Raid), stored per unit by `npm run units`. A defense's `factions` are automatic
  (`factionsFor` in counter-form.ts: the leader's; an unknown leader keeps the old ones if unchanged).
  **Portraits are never stored in counters**: `render.ts` looks each leader up in `units` by
  normalized name (swgoh.gg CDN URLs); the editor rewrites names to the official spelling. swgoh.gg's Cloudflare blocks
  Node's `fetch` — use curl for its API.
