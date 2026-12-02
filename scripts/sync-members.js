// Rebuilds public/data/members.json from the guild's swgoh.gg roster. Run when members join or leave:
// `npm run members`. Ally codes are never written: each member stores SHA-256("<id>:<allyCode>"),
// which src/api/auth-api.ts recomputes at login.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';

const GUILD_ID = 'dqrfxnJ3S_WspJ5krHm8NA';
const OUT = new URL('../public/data/members.json', import.meta.url);
const ROLES = { 4: 'leader', 3: 'officer', 2: 'member' };

// curl rather than Node's fetch: swgoh.gg's Cloudflare rejects Node's fetch with 403.
const body = execFileSync(
  'curl',
  ['--silent', '--show-error', '--fail', '-H', 'Accept: application/json', '-A', 'LastPadawansCounters',
    `https://swgoh.gg/api/guild-profile/${GUILD_ID}/`],
  { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 },
);
const { members } = JSON.parse(body).data;

const hash = (id, allyCode) => createHash('sha256').update(`${id}:${allyCode}`).digest('hex');

const data = {
  $schema: '../../schema/members.schema.json',
  updated: new Date().toISOString().slice(0, 10),
  members: members
    .map((m) => ({
      id: m.player_id,
      name: m.player_name,
      role: ROLES[m.member_level] ?? 'member',
      passwordHash: hash(m.player_id, m.ally_code),
    }))
    .sort((a, b) => a.name.localeCompare(b.name)),
};

writeFileSync(OUT, JSON.stringify(data, null, 2) + '\n');
console.log(`Wrote ${data.members.length} members.`);
