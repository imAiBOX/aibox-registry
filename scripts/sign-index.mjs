#!/usr/bin/env node
// 给 index.json 生成 Ed25519 分离签名 index.sig.json（与发布清单共用同一把发布公钥）。
// 签名载荷: "aibox-registry-index-v1\n" + sha256(index.json 原始字节 hex)
// 用法: node scripts/sign-index.mjs [--key <pem>] [--check]
import { createPrivateKey, createPublicKey, sign, verify } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const keyArg = process.argv.indexOf('--key');
const keyPath = keyArg >= 0 ? resolve(process.argv[keyArg + 1]) : resolve(root, '../tmp/aibox-release-signing-key.pem');
const check = process.argv.includes('--check');
const KID = 'release-k1';

const indexBytes = readFileSync(resolve(root, 'index.json'));
const digest = createHash('sha256').update(indexBytes).digest('hex');
const payload = Buffer.from(`aibox-registry-index-v1\n${digest}`);

if (check) {
  if (!existsSync(resolve(root, 'index.sig.json'))) { console.error('index.sig.json missing'); process.exit(1); }
  const sigDoc = JSON.parse(readFileSync(resolve(root, 'index.sig.json'), 'utf8'));
  const pubKey = createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x: 'fkzJBL1KoK7ypGX9del4Cc8lda0vD94usT1hWuqpZD0' }, format: 'jwk' });
  const ok = sigDoc.kid === KID && sigDoc.sha256 === digest && verify(null, payload, pubKey, Buffer.from(sigDoc.signature, 'base64url'));
  console.log(ok ? 'index signature OK' : `index signature BAD (sha ${digest === sigDoc.sha256 ? 'same' : 'changed'})`);
  process.exit(ok ? 0 : 1);
}
if (!existsSync(keyPath)) { console.error('missing signing key:', keyPath); process.exit(1); }
const key = createPrivateKey(readFileSync(keyPath, 'utf8'));
const signature = sign(null, payload, key).toString('base64url');
writeFileSync(resolve(root, 'index.sig.json'), JSON.stringify({ kid: KID, alg: 'Ed25519', sha256: digest, signature }, null, 2) + '\n');
console.log('signed index.json; sha256=' + digest.slice(0, 12) + '…');
