// Validates public/data/counters.json against the schema. Run in CI so a bad edit never deploys.
import { readFileSync } from 'node:fs';
import Ajv2020 from 'ajv/dist/2020.js';

const read = (path) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'));

const schema = read('schema/counters.schema.json');
const data = read('public/data/counters.json');

const validate = new Ajv2020({ allErrors: true }).compile(schema);
const errors = validate(data) ? [] : validate.errors.map((e) => `${e.instancePath || '/'} ${e.message}`);

// JSON Schema can't express "unique by field", so check ids here.
const seen = new Set();
for (const { id } of data.counters ?? []) {
  if (seen.has(id)) errors.push(`duplicate counter id "${id}"`);
  seen.add(id);
}

if (errors.length) {
  console.error('counters.json is invalid:\n' + errors.map((e) => `  - ${e}`).join('\n'));
  process.exit(1);
}
console.log(`counters.json is valid (${data.counters.length} counters).`);
