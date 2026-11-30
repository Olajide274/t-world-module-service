import 'dotenv/config';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';

// Settings must be applied BEFORE the app is imported (some are read at import time)
process.env.RATE_LIMIT_LOGIN_MAX = '1000';
process.env.RATE_LIMIT_SUMMARIZE_MAX = '1000';
process.env.AI_MOCK_DELAY_MS = '5';
process.env.AI_MOCK_FAIL = 'false';
process.env.AI_TIMEOUT_MS = '2000';
process.env.DAILY_EARN_CAP = '15';

const TEST_URI = process.env.MONGO_TEST_URI_API || 'mongodb://127.0.0.1:27017/tworld_test_api';
if (!TEST_URI.includes('test')) throw new Error('Refusing to run tests on a non-test database');

const { default: app } = await import('../src/app.js');
const { User } = await import('../src/models/User.js');
const { Content } = await import('../src/models/Content.js');
const { AiUsage } = await import('../src/models/AiUsage.js');
const { Media } = await import('../src/models/Media.js');
const { ContractConversion } = await import('../src/models/ContractConversion.js');
const { TokenTransaction } = await import('../src/models/TokenLedger.js');
const { recordTransaction } = await import('../src/services/reward.service.js');

let server, base, aliceToken, adminToken, contentId;

async function call(path, { method = 'GET', token, body, form } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body) headers['Content-Type'] = 'application/json';
  const res = await fetch(base + path, {
    method,
    headers,
    body: form ?? (body ? JSON.stringify(body) : undefined),
  });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}

const login = async (email) =>
  (await call('/auth/login', { method: 'POST', body: { email, password: 'Password123!' } })).body.token;

before(async () => {
  await mongoose.connect(TEST_URI);
  await Promise.all([User.init(), TokenTransaction.init()]);
  await Promise.all([
    User.deleteMany({}), Content.deleteMany({}), AiUsage.deleteMany({}),
    Media.deleteMany({}), ContractConversion.deleteMany({}),
    TokenTransaction.collection.deleteMany({}), // raw driver: bypasses the append-only hook
  ]);

  const passwordHash = await bcrypt.hash('Password123!', 4);
  await User.create({ name: 'Admin', email: 'admin@test.dev', passwordHash, role: 'admin' });
  const alice = await User.create({ name: 'Alice', email: 'alice@test.dev', passwordHash });
  await recordTransaction({ userId: alice._id, type: 'EARN', source: 'SYSTEM', amount: 500 });

  await new Promise((resolve) => { server = app.listen(0, resolve); });
  base = `http://127.0.0.1:${server.address().port}`;

  aliceToken = await login('alice@test.dev');
  adminToken = await login('admin@test.dev');
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

test('no token gives 401', async () => {
  assert.equal((await call('/tokens/balance')).status, 401);
});

test('a normal user gets 403 on admin routes, admin gets 200', async () => {
  assert.equal((await call('/admin/users', { token: aliceToken })).status, 403);
  assert.equal((await call('/admin/users', { token: adminToken })).status, 200);
});

test('wrong password and unknown email give the same 401 message', async () => {
  const a = await call('/auth/login', { method: 'POST', body: { email: 'alice@test.dev', password: 'nope' } });
  const b = await call('/auth/login', { method: 'POST', body: { email: 'ghost@test.dev', password: 'nope' } });
  assert.equal(a.status, 401);
  assert.equal(b.status, 401);
  assert.equal(a.body.error, b.body.error);
});

test('invalid input is rejected with 400 and details', async () => {
  const r = await call('/tokens/convert', { method: 'POST', token: aliceToken, body: { toAsset: 'MOCK_USDT', amount: -5 } });
  assert.equal(r.status, 400);
  assert.ok(r.body.details.length > 0);
});

test('summarize awards 5 tokens per success until the daily cap', async () => {
  const created = await call('/content', {
    method: 'POST', token: aliceToken,
    body: { title: 'T', body: 'One. Two. Three.', tags: ['ai'] },
  });
  assert.equal(created.status, 201);
  contentId = created.body._id;

  for (const expected of [505, 510, 515]) {
    const r = await call(`/content/${contentId}/ai/summarize`, { method: 'POST', token: aliceToken, body: {} });
    assert.equal(r.status, 200);
    assert.equal(r.body.tokensAwarded, 5);
    assert.equal(r.body.totalTokenBalance, expected);
  }

  const capped = await call(`/content/${contentId}/ai/summarize`, { method: 'POST', token: aliceToken, body: {} });
  assert.equal(capped.body.status, 'SUCCESS');
  assert.equal(capped.body.tokensAwarded, 0);
  assert.equal(capped.body.totalTokenBalance, 515);
  assert.match(capped.body.note, /Daily reward cap/);
});

test('convert checks balance and applies the mock rates', async () => {
  const tooMuch = await call('/tokens/convert', { method: 'POST', token: aliceToken, body: { toAsset: 'MOCK_USDT', amount: 99999 } });
  assert.equal(tooMuch.status, 400);

  const usdt = await call('/tokens/convert', { method: 'POST', token: aliceToken, body: { toAsset: 'MOCK_USDT', amount: 100 } });
  assert.equal(usdt.status, 201);
  assert.equal(usdt.body.convertedAmount, '1.0 MOCK_USDT');
  assert.match(usdt.body.txHashMock, /^0x[0-9a-f]{64}$/);

  const eth = await call('/tokens/convert', { method: 'POST', token: aliceToken, body: { toAsset: 'MOCK_ETH', amount: 200 } });
  assert.equal(eth.body.convertedAmount, '0.01 MOCK_ETH');
  assert.equal(eth.body.totalTokenBalance, 215);
});

test('withdraw works once; a second withdraw finds nothing', async () => {
  const first = await call('/tokens/withdraw', { method: 'POST', token: aliceToken, body: {} });
  assert.equal(first.status, 200);
  assert.equal(first.body.status, 'SUCCESS');
  assert.equal(first.body.withdrawn.length, 2);

  const second = await call('/tokens/withdraw', { method: 'POST', token: aliceToken, body: {} });
  assert.equal(second.status, 404);
});

test('reconciliation says balances match the ledger', async () => {
  const r = await call('/admin/reconcile', { token: adminToken });
  assert.equal(r.status, 200);
  assert.equal(r.body.consistent, true);
  assert.deepEqual(r.body.mismatches, []);
});

test('reconciliation detects a balance that was changed behind the ledger', async () => {
  await User.updateOne({ email: 'alice@test.dev' }, { $inc: { tokenBalance: 1 } });
  const r = await call('/admin/reconcile', { token: adminToken });
  assert.equal(r.body.consistent, false);
  assert.equal(r.body.mismatches[0].email, 'alice@test.dev');
  await User.updateOne({ email: 'alice@test.dev' }, { $inc: { tokenBalance: -1 } }); // restore
});

test('promote works once, then returns 409', async () => {
  const form = new FormData();
  form.append('file', new Blob(['hello'], { type: 'text/plain' }), 'hello.txt');
  const up = await call('/media/upload', { method: 'POST', token: aliceToken, form });
  assert.equal(up.status, 201);
  assert.equal(up.body.storage, 'CLOUDINARY');

  const first = await call(`/media/${up.body._id}/promote`, { method: 'POST', token: aliceToken });
  assert.equal(first.status, 200);
  assert.equal(first.body.storage, 'S3');

  const second = await call(`/media/${up.body._id}/promote`, { method: 'POST', token: aliceToken });
  assert.equal(second.status, 409);
});

test('disallowed file types are rejected with 415', async () => {
  const form = new FormData();
  form.append('file', new Blob(['x'], { type: 'application/x-msdownload' }), 'bad.exe');
  const r = await call('/media/upload', { method: 'POST', token: aliceToken, form });
  assert.equal(r.status, 415);
});

test('verify-signature accepts a real signature and rejects a tampered message', async () => {
  const { Wallet } = await import('ethers');
  const wallet = Wallet.createRandom();
  const message = 'link-wallet-to-tworld';
  const signature = await wallet.signMessage(message);

  const ok = await call('/web3/verify-signature', {
    method: 'POST', token: aliceToken, body: { message, signature, address: wallet.address },
  });
  assert.equal(ok.body.valid, true);

  const bad = await call('/web3/verify-signature', {
    method: 'POST', token: aliceToken, body: { message: 'changed', signature, address: wallet.address },
  });
  assert.equal(bad.body.valid, false);
});
