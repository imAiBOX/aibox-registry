// Category completeness for every app profile (schema invariant V5).
//
// Why: `category` used to be optional, and 20 of 32 manifests simply omitted it. The aibox.im
// directory groups by category, so those 20 apps silently fell into "other" and the category
// filter looked broken to users. Category is now required in the schema; these tests keep it
// required, keep the taxonomy single-sourced, and keep index.json (what the site renders) in
// agreement with each app.json (what the installer and the landing pages render).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import Ajv from 'ajv';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(here, '..');
const APPS = join(ROOT, 'apps');

const appSchema = JSON.parse(readFileSync(join(ROOT, 'schemas/app.schema.json'), 'utf8'));
const indexSchema = JSON.parse(readFileSync(join(ROOT, 'schemas/index.schema.json'), 'utf8'));
const index = JSON.parse(readFileSync(join(ROOT, 'index.json'), 'utf8'));

const TAXONOMY = indexSchema.properties.apps.items.properties.category.enum;

const appDirs = readdirSync(APPS).filter((d) => statSync(join(APPS, d)).isDirectory());
const apps = appDirs.map((dir) => ({
  id: dir,
  doc: JSON.parse(readFileSync(join(APPS, dir, 'app.json'), 'utf8')),
}));

const ajv = new Ajv({ allErrors: true, strict: false });
const validate = ajv.compile(appSchema);

// A real manifest with only the category swapped, so a rejection can only come from V5.
const template = JSON.parse(readFileSync(join(APPS, 'fooocus/app.json'), 'utf8'));
const fixture = (category) => {
  const doc = structuredClone(template);
  doc.id = 'fixture';
  if (category === undefined) delete doc.category;
  else doc.category = category;
  return doc;
};

test('every app.json declares a category from the shared taxonomy', () => {
  const missing = [];
  const invalid = [];
  for (const { id, doc } of apps) {
    if (doc.category === undefined) missing.push(id);
    else if (!TAXONOMY.includes(doc.category)) invalid.push(`${id}=${JSON.stringify(doc.category)}`);
  }
  assert.deepEqual(missing, [], `apps missing category: ${missing.join(', ')}`);
  assert.deepEqual(invalid, [], `apps with an unknown category: ${invalid.join(', ')}`);
});

test('the schema keeps category required and enums it with the index taxonomy', () => {
  assert.ok(appSchema.required.includes('category'), 'schemas/app.schema.json must require "category"');
  const shape = appSchema.properties.category;
  assert.ok(shape, 'schemas/app.schema.json must declare a "category" property');
  assert.deepEqual(shape.enum, TAXONOMY, 'app.schema.json enum must equal index.schema.json enum');
  // Regression guard: a missing or unknown category must be rejected outright.
  assert.equal(validate(fixture(undefined)), false, 'missing category must fail validation');
  assert.equal(validate(fixture('nonexistent')), false, 'unknown category must fail validation');
  assert.equal(validate(fixture('coding')), true, 'a taxonomy value must pass validation');
});

test('every app profile still passes the whole-document schema gate', () => {
  const bad = apps
    .filter(({ doc }) => !validate(doc))
    .map(({ id }) => `${id}: ${validate.errors?.map((e) => `${e.instancePath || '<root>'} ${e.message}`).join('; ')}`);
  assert.deepEqual(bad, []);
});

test('index.json category equals each app.json category', () => {
  const byId = new Map((index.apps || []).map((a) => [a.id, a]));
  const drift = [];
  for (const { id, doc } of apps) {
    const entry = byId.get(id);
    if (!entry) drift.push(`${id}: missing from index.json`);
    else if (entry.category !== doc.category) drift.push(`${id}: index=${entry.category} app=${doc.category}`);
  }
  assert.deepEqual(drift, []);
});

test('the taxonomy is not collapsed: apps land in more than one category', () => {
  const used = new Set(apps.map(({ doc }) => doc.category));
  assert.ok(used.size >= 5, `expected a spread of categories, got ${[...used].join(', ')}`);
});

// A value added to the enum but used by nothing is dead taxonomy: it shows up in the site's
// category chips/filter with zero results. Every domain bucket must earn its place.
test('every domain-specific bucket is used by at least one app', () => {
  const used = new Set(apps.map(({ doc }) => doc.category));
  const domain = ['audio', 'video', 'image-tool', 'notes', 'translate', 'local-server'];
  const dead = domain.filter((v) => !used.has(v));
  assert.deepEqual(dead, [], `taxonomy values with no app behind them: ${dead.join(', ')}`);
});

// The enum is single-sourced, so a new value is easy to add — and easy to leave unexplained in
// the schema descriptions that both the site editors and app authors read as the definition.
test('every taxonomy value is explained in both schema descriptions', () => {
  const read = (label, schema, pointer) => {
    const desc = pointer(schema)?.description;
    assert.equal(typeof desc, 'string', `${label}: category description missing`);
    const undocumented = TAXONOMY.filter((v) => !new RegExp(`(^|[^a-z-])${v}([^a-z-]|$)`).test(desc));
    assert.deepEqual(undocumented, [], `${label}: taxonomy values with no explanation`);
  };
  read('schemas/app.schema.json', appSchema, (s) => s.properties.category);
  read('schemas/index.schema.json', indexSchema, (s) => s.properties.apps.items.properties.category);
});
