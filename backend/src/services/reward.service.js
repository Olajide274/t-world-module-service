import { User } from '../models/User.js';
import { TokenTransaction } from '../models/TokenLedger.js';

const httpError = (status, message) => Object.assign(new Error(message), { status });

/**
 * Apply one signed change to a user's balance and record it in the ledger.
 * Debits are guarded so the balance can never go negative.
 */
export async function recordTransaction({ userId, type, source, amount, referenceId }) {
  const filter = { _id: userId };
  if (amount < 0) filter.tokenBalance = { $gte: -amount }; // guard: enough tokens?

  // One atomic step: check + change + return the NEW balance
  const user = await User.findOneAndUpdate(
    filter,
    { $inc: { tokenBalance: amount } },
    { returnDocument: 'after' }
  );

  if (!user) {
    const exists = await User.exists({ _id: userId });
    throw exists ? httpError(400, 'Insufficient token balance') : httpError(404, 'User not found');
  }

  try {
    const tx = await TokenTransaction.create({
      userId, type, source, amount, referenceId, balanceAfter: user.tokenBalance,
    });
    return { tx, balance: user.tokenBalance };
  } catch (err) {
    // Ledger write failed (e.g. duplicate reward): undo the balance change
    await User.updateOne({ _id: userId }, { $inc: { tokenBalance: -amount } });
    throw err;
  }
}