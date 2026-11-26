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
