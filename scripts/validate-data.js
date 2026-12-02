// Validates the data files in public/data against their schemas. Run in CI so a bad edit never deploys.
import { readFileSync } from 'node:fs';
import Ajv2020 from 'ajv/dist/2020.js';

const read = (path) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'));
const ajv = new Ajv2020({ allErrors: true });

/** `list` and `key` name the array whose items must be unique by that field (JSON Schema can't say this). */
const FILES = [
  { data: 'public/data/counters.json', schema: 'schema/counters.schema.json', list: 'counters', key: 'id' },
  { data: 'public/data/members.json', schema: 'schema/members.schema.json', list: 'members', key: 'id' },
];

let failed = false;
for (const file of FILES) {
  const data = read(file.data);
  const validate = ajv.compile(read(file.schema));
  const errors = validate(data) ? [] : validate.errors.map((e) => `${e.instancePath || '/'} ${e.message}`);

  const seen = new Set();
  for (const item of data[file.list] ?? []) {
    if (seen.has(item[file.key])) errors.push(`duplicate ${file.key} "${item[file.key]}"`);
    seen.add(item[file.key]);
  }

  if (errors.length) {
    failed = true;
    console.error(`${file.data} is invalid:\n` + errors.map((e) => `  - ${e}`).join('\n'));
  } else {
    console.log(`${file.data} is valid (${data[file.list].length} ${file.list}).`);
  }
}
if (failed) process.exit(1);
