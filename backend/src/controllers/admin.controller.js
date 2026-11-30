import { User } from '../models/User.js';
import { TokenTransaction } from '../models/TokenLedger.js';

export async function listUsers(req, res) {
  const items = await User.find({}, 'name email role tokenBalance createdAt').sort({ createdAt: 1 });
  res.json({ total: items.length, items });
}

export async function userHistory(req, res) {
  const items = await TokenTransaction.find({ userId: req.params.id })
    .sort({ createdAt: -1 })
    .limit(100);
  res.json({ items });
}

// Reconciliation: does every user's balance equal the sum of their ledger?
export async function reconcile(req, res) {
  const sums = await TokenTransaction.aggregate([
    { $group: { _id: '$userId', ledgerTotal: { $sum: '$amount' } } },
  ]);
  const sumByUser = new Map(sums.map((s) => [s._id.toString(), s.ledgerTotal]));

  const users = await User.find({}, 'email tokenBalance');
  const mismatches = users
    .map((u) => ({
      userId: u._id,
      email: u.email,
      tokenBalance: u.tokenBalance,
      ledgerTotal: sumByUser.get(u._id.toString()) ?? 0,
    }))
    .filter((r) => r.tokenBalance !== r.ledgerTotal);

  res.json({ checkedUsers: users.length, consistent: mismatches.length === 0, mismatches });
}
