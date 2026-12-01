// Fills missing `image` fields in public/data/counters.json with portraits from the swgoh.gg API,
// matched by the team leader's official in-game name. Existing images are never overwritten.
// Run manually after adding counters: `npm run portraits`.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const DATA = new URL('../public/data/counters.json', import.meta.url);
const ENDPOINTS = ['https://swgoh.gg/api/characters/', 'https://swgoh.gg/api/ships/'];

// Uses curl rather than Node's fetch: swgoh.gg's Cloudflare rejects Node's fetch with 403.
function fetchUnits(url) {
  const body = execFileSync(
    'curl',
    ['--silent', '--show-error', '--fail', '-H', 'Accept: application/json', '-A', 'LastPadawansCounters', url],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  );
  return JSON.parse(body);
}

const units = ENDPOINTS.flatMap(fetchUnits);
const portraits = new Map(units.map((unit) => [unit.name, unit.image]));

const data = JSON.parse(readFileSync(DATA, 'utf8'));
let added = 0;
const missing = new Set();

/** Returns the team with `image` inserted right after `faction` (or `leader`) to keep the file tidy. */
function withPortrait(team) {
  if (team.image) return team;
  const image = portraits.get(team.leader);
  if (!image) {
    missing.add(team.leader);
    return team;
  }
  added++;
  const anchor = 'faction' in team ? 'faction' : 'leader';
  return Object.fromEntries(
    Object.entries(team).flatMap((entry) => (entry[0] === anchor ? [entry, ['image', image]] : [entry])),
  );
}

for (const counter of data.counters) {
  counter.defense = withPortrait(counter.defense);
  counter.offense = counter.offense.map(withPortrait);
}

writeFileSync(DATA, JSON.stringify(data, null, 2) + '\n');
console.log(`Added ${added} portrait(s).`);
if (missing.size) {
  console.warn(`No swgoh.gg unit named (check spelling, or set "image" by hand):\n  - ${[...missing].join('\n  - ')}`);
}
