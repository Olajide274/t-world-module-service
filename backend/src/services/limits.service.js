import mongoose from 'mongoose';
import { TokenTransaction } from '../models/TokenLedger.js';

export const dailyCap = () => Number(process.env.DAILY_EARN_CAP) || 50;

// Tokens earned from AI usage since 00:00 UTC today
export async function earnedToday(userId) {
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);

  const [row] = await TokenTransaction.aggregate([
    {
      $match: {
        userId: new mongoose.Types.ObjectId(userId),
        type: 'EARN',
        source: 'AI_USAGE',
        createdAt: { $gte: start },
      },
    },
    { $group: { _id: null, total: { $sum: '$amount' } } },
  ]);
  return row?.total ?? 0;
}
