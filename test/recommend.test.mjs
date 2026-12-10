// `recommend`（「为你推荐」的运营干预）—— registry 是 SSOT，后台改这里，客户端只读。
//
// 为什么放在 registry 而不是新开一张 KV/D1 表：
// - 客户端本来就要拉 index.json（推荐块的候选数据就在里面），多一个字段 = 零新增请求；
// - 客户端离线快照也天然带上（断网时推荐仍按上次配置走，不会突然变回默认）；
// - 一处真源，避免「后台改了但客户端读的是另一张表」的经典分叉。
//
// 校验边界（写错的配置比没有配置更危险）：
// - 只认两个字段 pin / hide，多写字段直接报错（防止有人手写 `pinned` 静默不生效）；
// - id 必须真的在 apps[] 里（删了应用却留着推荐位 → 后台/客户端都得跳过，不如在 CI 拦住）；
// - 同一个 id 不能同时出现在 pin 和 hide（客户端以 hide 为准，但这是配置错误，应该改配置的人知道）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import Ajv from 'ajv';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(here, '..');

const schema = JSON.parse(readFileSync(join(ROOT, 'schemas/index.schema.json'), 'utf8'));
const index = JSON.parse(readFileSync(join(ROOT, 'index.json'), 'utf8'));

const ajv = new Ajv({ allErrors: true, strict: false });
const validate = ajv.compile(schema);
const RECOMMEND_SCHEMA = schema.properties.recommend;
const validateRecommend = ajv.compile(RECOMMEND_SCHEMA);

const appIds = new Set(index.apps.map((a) => a.id));

test('schema 声明 recommend 为可选对象，只允许 pin / hide 两个数组', () => {
  assert.ok(RECOMMEND_SCHEMA, 'schemas/index.schema.json 必须声明 "recommend"');
  assert.equal(schema.required.includes('recommend'), false, '必须可选（老 index 没有这个字段）');
  assert.equal(RECOMMEND_SCHEMA.additionalProperties, false, '多写字段必须报错，不能静默不生效');
  assert.deepEqual(Object.keys(RECOMMEND_SCHEMA.properties).sort(), ['hide', 'pin']);
});

test('schema 拒绝未知字段 / 重复 id / 非法 id 形状', () => {
  assert.equal(validateRecommend({ pin: [], hide: [] }), true);
  assert.equal(validateRecommend({ pinned: ['aidog'] }), false, 'pinned 是错拼，必须报错');
  assert.equal(validateRecommend({ pin: ['aidog', 'aidog'] }), false, '重复 id 必须报错');
  assert.equal(validateRecommend({ pin: ['AiDog'] }), false, 'id 必须小写 kebab-case');
  assert.equal(validateRecommend({ pin: 'aidog' }), false, '必须是数组');
});

test('index.json 的 recommend 合法且 id 都真实存在', () => {
  assert.equal(validate(index), true, JSON.stringify(validate.errors));
  const rec = index.recommend ?? { pin: [], hide: [] };
  for (const id of [...(rec.pin ?? []), ...(rec.hide ?? [])]) {
    assert.ok(appIds.has(id), `recommend 引用了不存在的应用 id: ${id}`);
  }
});

test('同一个 id 不能同时置顶和隐藏', () => {
  const rec = index.recommend ?? { pin: [], hide: [] };
  const both = (rec.pin ?? []).filter((id) => (rec.hide ?? []).includes(id));
  assert.deepEqual(both, [], `这些 id 同时出现在 pin 和 hide：${both.join(', ')}`);
});
