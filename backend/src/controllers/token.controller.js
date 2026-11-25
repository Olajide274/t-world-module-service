import { User } from '../models/User.js';
import { TokenTransaction } from '../models/TokenLedger.js';

export async function getBalance(req, res) {
  const user = await User.findById(req.user.id);
  res.json({ userId: user._id, tokenBalance: user.tokenBalance });
}

export async function getHistory(req, res) {
  const page = Math.max(parseInt(req.query.page) || 1, 1);
  const limit = Math.min(parseInt(req.query.limit) || 20, 100);

  const [items, total] = await Promise.all([
    TokenTransaction.find({ userId: req.user.id })
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    TokenTransaction.countDocuments({ userId: req.user.id }),
  ]);

  res.json({ page, limit, total, items });
}