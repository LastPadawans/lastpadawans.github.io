// Saves every counter from the Supabase database to backups/counters-<date>.json (git-ignored).
// The free Supabase plan has no automatic backups, so run this before big edits: `npm run backup`.
// Needs the Supabase CLI logged in and linked (see README).
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Run the project's Supabase CLI with node directly: going through a shell (npx on Windows) would
// split the SQL statement into separate arguments.
const cli = fileURLToPath(new URL('../node_modules/supabase/dist/supabase.js', import.meta.url));
const out = execFileSync(
  process.execPath,
  [cli, 'db', 'query', '--remote', '--read-only', '--output-format', 'json',
    'select data, updated_at from public.counters order by id'],
  { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
);
const rows = JSON.parse(out.slice(out.indexOf('{'))).rows;
if (!Array.isArray(rows) || rows.length === 0) throw new Error('No counters returned; nothing saved.');

const counters = rows.map((row) => row.data);
const updated = rows.reduce((latest, row) => (row.updated_at > latest ? row.updated_at : latest), '');
const file = new URL(`../backups/counters-${new Date().toISOString().slice(0, 10)}.json`, import.meta.url);

mkdirSync(new URL('../backups/', import.meta.url), { recursive: true });
writeFileSync(file, JSON.stringify({ updated: updated.slice(0, 10), counters }, null, 2) + '\n');
console.log(`Saved ${counters.length} counters to ${file.pathname}`);
