import mongoose from 'mongoose';
import { User } from '../models/User.js';
import { TokenTransaction } from '../models/TokenLedger.js';

const httpError = (status, message) => Object.assign(new Error(message), { status });

const buildFilter = (userId, amount) => {
  const filter = { _id: userId };
  if (amount < 0) filter.tokenBalance = { $gte: -amount }; // guard: enough tokens?
  return filter;
};

async function failure(userId, session) {
  const exists = await User.exists({ _id: userId }).session(session ?? null);
  return exists ? httpError(400, 'Insufficient token balance') : httpError(404, 'User not found');
}

// Mode A: Atlas / replica set. Balance change + ledger row commit together or not at all.
async function recordInTransaction({ userId, type, source, amount, referenceId }) {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      const user = await User.findOneAndUpdate(
        buildFilter(userId, amount),
        { $inc: { tokenBalance: amount } },
        { returnDocument: 'after', session }
      );
      if (!user) throw await failure(userId, session);

      const [tx] = await TokenTransaction.create(
        [{ userId, type, source, amount, referenceId, balanceAfter: user.tokenBalance }],
        { session }
      );
      result = { tx, balance: user.tokenBalance };
    });
    return result;
  } finally {
    await session.endSession();
  }
}

// Mode B: standalone MongoDB (no transactions). Atomic balance update + compensating rollback.
async function recordWithRollback({ userId, type, source, amount, referenceId }) {
  const user = await User.findOneAndUpdate(
    buildFilter(userId, amount),
    { $inc: { tokenBalance: amount } },
    { returnDocument: 'after' }
  );
  if (!user) throw await failure(userId);

  try {
    const tx = await TokenTransaction.create({
      userId, type, source, amount, referenceId, balanceAfter: user.tokenBalance,
    });
    return { tx, balance: user.tokenBalance };
  } catch (err) {
    await User.updateOne({ _id: userId }, { $inc: { tokenBalance: -amount } });
    throw err;
  }
}

/**
 * Apply one signed change to a user's balance and record it in the ledger.
 * Debits are guarded so the balance can never go negative.
 */
export function recordTransaction(args) {
  return process.env.MONGO_TRANSACTIONS === 'true'
    ? recordInTransaction(args)
    : recordWithRollback(args);
}
