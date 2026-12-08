// categoriesOrder (display order of category chips/groups) — the registry is the SSOT.
//
// Why: until now the order lived as a constant in aibox-site (CATEGORY_ORDER) and, for the
// AiBOX client, was implied by the first appearance of each category in apps[]. That made
// "reorder the categories" impossible from the admin console and let the two surfaces drift
// apart. index.json.categoriesOrder is now the single source; both surfaces fall back to the
// old behaviour when the field is absent, so the field must stay valid when present.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import Ajv from 'ajv';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(here, '..');
const APPS = join(ROOT, 'apps');

const indexSchema = JSON.parse(readFileSync(join(ROOT, 'schemas/index.schema.json'), 'utf8'));
const index = JSON.parse(readFileSync(join(ROOT, 'index.json'), 'utf8'));

const TAXONOMY = indexSchema.properties.apps.items.properties.category.enum;
const ORDER_SCHEMA = indexSchema.properties.categoriesOrder;

const ajv = new Ajv({ allErrors: true, strict: false });
const validate = ajv.compile(ORDER_SCHEMA);

const appDirs = readdirSync(APPS).filter((d) => statSync(join(APPS, d)).isDirectory());
const appCategories = appDirs.map(
  (dir) => JSON.parse(readFileSync(join(APPS, dir, 'app.json'), 'utf8')).category,
);

test('the schema offers categoriesOrder as an optional taxonomy-ordered unique list', () => {
  assert.ok(ORDER_SCHEMA, 'schemas/index.schema.json must declare "categoriesOrder"');
  assert.equal(indexSchema.required.includes('categoriesOrder'), false, 'it must stay optional (older indexes)');
  assert.deepEqual(ORDER_SCHEMA.items.enum, TAXONOMY, 'categoriesOrder must reuse the one taxonomy enum');
  assert.equal(ORDER_SCHEMA.uniqueItems, true);
});

test('the schema rejects an unknown, duplicated or empty order', () => {
  assert.equal(validate(['agent', 'coding']), true);
  assert.equal(validate(['agent', 'agent']), false, 'duplicates must fail');
  assert.equal(validate([]), false, 'an empty order must fail');
  assert.equal(validate(['agent', 'nonexistent']), false, 'unknown categories must fail');
  assert.equal(validate('agent'), false, 'a bare string must fail');
});

test('index.json ships a usable order: every app category listed, other last', () => {
  const order = index.categoriesOrder;
  assert.ok(Array.isArray(order) && order.length > 0, 'index.json must carry categoriesOrder');
  assert.equal(validate(order), true, `categoriesOrder is invalid: ${JSON.stringify(validate.errors)}`);

  const missing = [...new Set(appCategories)].filter((c) => c && !order.includes(c));
  assert.deepEqual(missing, [], `apps use categories missing from categoriesOrder: ${missing.join(', ')}`);

  if (order.includes('other')) {
    assert.equal(order[order.length - 1], 'other', '"other" must be last (both renderers pin it there)');
  }
});

// The order is what users see first: agent/coding are the entry points both surfaces used
// before the field existed. Guard the intent, not an arbitrary serialisation.
test('the order still leads with the entry-point categories', () => {
  const head = index.categoriesOrder.slice(0, 2);
  assert.deepEqual(head, ['agent', 'coding']);
});
