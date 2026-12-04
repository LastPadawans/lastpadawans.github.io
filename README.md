# The Last Padawans — TW Counters

Mobile-first Territory Wars counters for The Last Padawans guild (Star Wars: Galaxy of Heroes).
Static site (Vite + TypeScript + SCSS) on GitHub Pages, with a Supabase backend: Discord login, and
the counters stored in a database that only guild members can read.

## Development

```bash
npm install
npm run dev       # local dev server
npm run test      # unit tests (editor form logic, Discord role mapping)
npm run units     # refresh official unit names/portraits from swgoh.gg into Supabase (needs curl)
npm run backup    # save all counters to backups/ (git-ignored; needs the linked Supabase CLI)
npm run build     # type-check + production build into dist/
```

## Melhor uso de equipa

The second tab (`#uso`) answers "where should I use this team?": type one of your teams (leader,
member, or the leader's acronym such as `jmk`) to list every enemy team it counters, best first
(vote balance 🏆 − 🪦, then easier, then tested), plus the enemy teams whose "Não usar" list
mentions it. "Ver equipa" opens that enemy team's full card in the Counters tab.

## Editing counters

Officers (Discord roles **Officer** and **Lider**) edit counters in the site: each card has an
**Editar** button and a "Editado por … em …" line, and **+ Nova equipa inimiga** adds a team.
**Factions** are automatic: on every save the enemy team gets its leader's factions (swgoh.gg
categories, stored per unit in `units.factions` by `npm run units`). They aren't in the form.
The search box only looks at the enemy team itself — its leader's name, its members, its tags
(acronyms such as `slkr`) and its factions — so "SLKR", "supreme" and "hux" all find the SLKR card,
and a unit mentioned only as a counter doesn't pull in other cards.

**Team members** (enemy team and each counter) are picked with a search box that suggests units
with portraits and also accepts free text ("Mara Jade (omicron)"), up to 4 per team.

Leader names come from a list of official swgoh.gg names (the `units` table, refreshed with
`npm run units`). Portraits aren't stored in counters: each card looks up its leaders in `units`
by name, so `npm run units` updates every portrait at once. A name that isn't a known unit shows
initials.

- If two officers edit the same team at once, the second save is refused instead of overwriting.
- Every member can rate each counter 🏆 **Funcionou** / 🤔 **Talvez funcione** (e.g. weak teams, not sure) /
  🪦 **Não funcionou** (icon buttons with counts,
  the words in the tooltip; one vote per member per
  counter; pressing it again removes it). Votes are in `counter_votes`, keyed by the offense team's
  `id`, so they survive edits and reordering; removing an offense team removes its votes.
- Every update and delete keeps the previous version in `counters_history` (with who made it).
  To restore one, copy its `data` back into `counters` in the Supabase SQL editor. Versions saved
  before offense ids existed need an `"id"` on each offense team (`public.new_offense_id()`).
- The free plan has no automatic backups: run `npm run backup` now and then.

Counters live in the `counters` table on Supabase: one row per enemy team, with the whole counter
in the `data` column (JSON).

The database validates every row against a JSON Schema (`public.counter_schema()` in
[`supabase/migrations`](supabase/migrations)) and refuses malformed edits. A row's `data`:

```jsonc
{
  "id": "slkr",                      // unique, lowercase-kebab; must equal the row's id column
  "type": "squad",                   // "squad" | "fleet"
  "defense": {
    "leader": "Supreme Leader Kylo Ren",
    "factions": ["First Order", "Galactic Legend"],  // automatic: the leader's factions; shown under the name
    "members": ["General Hux", "..."],
    "tags": ["slkr", "kylo"]         // searchable acronyms and nicknames
  },
  "notes": "Matar o Hux primeiro.",  // optional: tips for attacking this defense
  "offense": [
    {
      "id": "3f9a1c2b7d",              // stable, unique in this counter; the editor generates it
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

Use the official in-game English names (as on swgoh.gg). The **Galactic Legends / Outras** filter
tabs follow the "Galactic Legend" faction, which comes automatically from the enemy leader. Teams are listed alphabetically by leader.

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
npx supabase db push --remote                      # apply new migrations
npx supabase functions deploy check-membership     # deploy the Edge Function
```

Row Level Security lets only members confirmed by Discord in the last 24 hours read `counters`
(`public.is_member()`), and only leaders/officers write (`public.is_officer()`); anonymous visitors
get nothing. Triggers stamp `updated_at`/`updated_by`/`updated_by_name` on the server.

## Architecture

The UI only talks to two facades: `CountersApi` in [`src/api/counters-api.ts`](src/api/counters-api.ts)
(Supabase `counters` table, filtered in memory) and `AuthApi` in [`src/api/auth-api.ts`](src/api/auth-api.ts) (Supabase + Discord).
To change where data or login comes from, implement the same interface and swap the exported
`countersApi` / `authApi`.

## Deploy

Live at **https://lastpadawans.github.io/** (organization Pages site: repo
`LastPadawans/lastpadawans.github.io`, served from the root, so `base: '/'` in `vite.config.ts`).
The site URL must also be allowed in Supabase → **Authentication → URL Configuration** (Site URL
and Redirect URLs), or Discord sign-in sends people back to the wrong address.


Every push to `main` runs the tests, builds and deploys via `.github/workflows/deploy.yml`.
One-time setup: repo **Settings → Pages → Source: GitHub Actions**.
