import 'dotenv/config';
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { User } from '../src/models/User.js';
import { TokenTransaction } from '../src/models/TokenLedger.js';
import { recordTransaction } from '../src/services/reward.service.js';

const TEST_URI = process.env.MONGO_TEST_URI || 'mongodb://127.0.0.1:27017/tworld_test';
if (!TEST_URI.includes('test')) throw new Error('Refusing to run tests on a non-test database');

let user;

before(async () => {
  await mongoose.connect(TEST_URI);
  await User.init();
  await TokenTransaction.init();
});

after(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

beforeEach(async () => {
  await User.deleteMany({});
  await TokenTransaction.collection.deleteMany({}); // bypasses the append-only hook for cleanup
  user = await User.create({ name: 'T', email: 't@test.dev', passwordHash: 'x' });
});

const earn = (amount, referenceId) =>
  recordTransaction({ userId: user._id, type: 'EARN', source: 'AI_USAGE', amount, referenceId });
const spend = (amount) =>
  recordTransaction({ userId: user._id, type: 'CONVERT', source: 'MANUAL', amount: -amount });

test('earning credits the balance and records balanceAfter', async () => {
  const { tx, balance } = await earn(5);
  assert.equal(balance, 5);
  assert.equal(tx.balanceAfter, 5);
});

test('overspend is rejected and nothing changes', async () => {
  await earn(10);
  await assert.rejects(() => spend(50), /Insufficient/);
  assert.equal((await User.findById(user._id)).tokenBalance, 10);
  assert.equal(await TokenTransaction.countDocuments({ userId: user._id }), 1);
});

test('concurrent debits cannot overspend', async () => {
  await earn(100);
  const results = await Promise.allSettled(Array.from({ length: 5 }, () => spend(30)));
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 3);
  assert.equal((await User.findById(user._id)).tokenBalance, 10);
});

test('the same reference cannot be rewarded twice', async () => {
  const ref = new mongoose.Types.ObjectId();
  await earn(5, ref);
  await assert.rejects(() => earn(5, ref));
  assert.equal((await User.findById(user._id)).tokenBalance, 5); // rolled back
});

test('ledger amounts always sum to the balance', async () => {
  await earn(50);
  await earn(20);
  await spend(30);
  const [{ total }] = await TokenTransaction.aggregate([
    { $match: { userId: user._id } },
    { $group: { _id: null, total: { $sum: '$amount' } } },
  ]);
  assert.equal(total, (await User.findById(user._id)).tokenBalance);
});

test('ledger rows cannot be updated', async () => {
  await earn(5);
  await assert.rejects(
    () => TokenTransaction.updateOne({ userId: user._id }, { $set: { amount: 999 } }),
    /append-only/
  );
});
