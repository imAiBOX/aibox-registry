// Closed-source apps (e.g. Cursor) have no public GitHub Releases / npm stream for
// asset-level drift checks. Their upstream block may instead carry a scalar `source`
// and/or a `versionSource` descriptor; GitHub/npm drift loops simply skip them.
// An empty upstream object is still invalid — every app must name *something*.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(here, '..');
const schema = JSON.parse(readFileSync(join(ROOT, 'schemas/app.schema.json'), 'utf8'));
const template = JSON.parse(readFileSync(join(ROOT, 'apps/cursor/app.json'), 'utf8'));
const ajv = new Ajv({ allErrors: true, strict: false });
addFormats(ajv);
const validate = ajv.compile(schema);
const withUpstream = (u) => ({ ...structuredClone(template), upstream: u });

test('github upstream remains valid', () => {
  assert.equal(validate(withUpstream({ github: [{ repo: 'acme/demo', tag: 'v1.0.0' }] })), true);
});
test('vendor-only upstream is valid', () => {
  assert.equal(validate(withUpstream({ source: 'cursor official downloads API' })), true);
  assert.equal(validate(withUpstream({
    source: 'cursor official downloads API',
    versionSource: { kind: 'vendor-api', url: 'https://www.cursor.com/api/download?platform=win32-x64-user&releaseTrack=stable' },
  })), true);
});
test('empty upstream is rejected', () => {
  assert.equal(validate(withUpstream({})), false);
});
