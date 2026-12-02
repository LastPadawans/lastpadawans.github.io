# LastPadawansCounters

Mobile-first Territory Wars counters for the LastPadawans guild (Star Wars: Galaxy of Heroes).
Static site (Vite + TypeScript + SCSS) on GitHub Pages, with a Supabase backend for Discord login.

## Development

```bash
npm install
npm run dev       # local dev server
npm run validate  # check public/data/counters.json against the schema
npm run portraits # fill missing avatar images from swgoh.gg (needs curl)
npm run test      # unit tests (Discord role mapping)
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

## Members and login

Members sign in with Discord. Access depends on their role on the guild's Discord server:
**Lider** → leader, **Officer** → officer, **Padawans** → member; anyone else is refused.

- Supabase Auth runs the Discord sign-in (project `bawvvsgdglhwfkjvnwup`).
- The `check-membership` Edge Function ([`supabase/functions/check-membership`](supabase/functions/check-membership))
  asks Discord, through a read-only bot, for the member's roles on every visit, and records the
  result in the `memberships` table ([`supabase/migrations`](supabase/migrations)). Someone who
  leaves the server, or loses the role, is refused on their next visit. The guild ID and role IDs
  live in [`roles.ts`](supabase/functions/check-membership/roles.ts).
- Secrets stay in Supabase, never in this repo: the Discord client secret (Auth → Providers →
  Discord) and `DISCORD_BOT_TOKEN` (Edge Functions → Secrets). The URL and publishable key in
  [`src/api/supabase.ts`](src/api/supabase.ts) are public by design.

Deploying backend changes (after `npx supabase login` and `npx supabase link --project-ref bawvvsgdglhwfkjvnwup`):

```bash
npx supabase db push                               # apply new migrations
npx supabase functions deploy check-membership     # deploy the Edge Function
```

**Still to do:** `counters.json` is a public file, so the counters themselves aren't protected yet.
They move into the database (readable only by members) in the next phase.

## Architecture

The UI only talks to two facades: `CountersApi` in [`src/api/counters-api.ts`](src/api/counters-api.ts)
(static JSON for now) and `AuthApi` in [`src/api/auth-api.ts`](src/api/auth-api.ts) (Supabase + Discord).
To change where data or login comes from, implement the same interface and swap the exported
`countersApi` / `authApi`.

## Deploy

Every push to `main` validates, builds and deploys via `.github/workflows/deploy.yml`.
One-time setup: repo **Settings → Pages → Source: GitHub Actions**.
