// Refreshes the `units` table (official character/ship names and portraits) from the swgoh.gg API.
// Run when new units are released: `npm run units`. Needs curl and the linked Supabase CLI.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// curl rather than Node's fetch: swgoh.gg's Cloudflare rejects Node's fetch with 403.
function fetchUnits(endpoint, kind) {
  const body = execFileSync(
    'curl',
    ['--silent', '--show-error', '--fail', '-H', 'Accept: application/json', '-A', 'LastPadawansCounters',
      `https://swgoh.gg/api/${endpoint}/`],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  );
  return JSON.parse(body).map((u) => ({ base_id: u.base_id, name: u.name, kind, image: u.image }));
}

const units = [...fetchUnits('characters', 'character'), ...fetchUnits('ships', 'ship')];
if (units.length < 100) throw new Error(`Only ${units.length} units returned by swgoh.gg; not updating.`);
for (const u of units) {
  if (!u.base_id || !u.name || !u.image?.startsWith('https://')) throw new Error(`Bad unit: ${JSON.stringify(u)}`);
}

const sql = (text) => `'${text.replaceAll("'", "''")}'`;
const statement = `
insert into public.units (base_id, name, kind, image) values
${units.map((u) => `(${sql(u.base_id)}, ${sql(u.name)}, ${sql(u.kind)}, ${sql(u.image)})`).join(',\n')}
on conflict (base_id) do update set name = excluded.name, kind = excluded.kind, image = excluded.image;
`;

// Run the project's Supabase CLI with node directly (no shell), from a temporary SQL file.
const dir = mkdtempSync(join(tmpdir(), 'units-'));
try {
  const file = join(dir, 'units.sql');
  writeFileSync(file, `begin;\n${statement}commit;\n`);
  const cli = fileURLToPath(new URL('../node_modules/supabase/dist/supabase.js', import.meta.url));
  execFileSync(process.execPath, [cli, 'db', 'query', '--remote', '--yes', '-f', file], { stdio: ['ignore', 'ignore', 'inherit'] });
} finally {
  rmSync(dir, { recursive: true, force: true });
}
console.log(`Upserted ${units.length} units.`);
