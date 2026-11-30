import { Content } from '../models/Content.js';
import { AiUsage } from '../models/AiUsage.js';
import { User } from '../models/User.js';
import { runSummarize, PROMPT_VERSION } from '../services/ai.service.js';
import { recordTransaction } from '../services/reward.service.js';
import { earnedToday, dailyCap } from '../services/limits.service.js';

const TOKENS_PER_RUN = 5;

export async function summarize(req, res) {
  const content = await Content.findById(req.params.id);
  if (!content) return res.status(404).json({ error: 'Content not found' });

  const { tone, length } = req.body;
  const result = await runSummarize({ text: content.body, tone, length });

  const run = await AiUsage.create({
    contentId: content._id,
    userId: req.user.id,
    promptVersion: PROMPT_VERSION,
    status: result.status,
    output: result.output,
    error: result.error,
    latencyMs: result.latencyMs,
    tone,
    length,
  });

  let tokensAwarded = 0;
  let totalTokenBalance;
  let note;

  if (result.status === 'SUCCESS') {
    const earned = await earnedToday(req.user.id);

    if (earned + TOKENS_PER_RUN > dailyCap()) {
      note = `Daily reward cap of ${dailyCap()} tokens reached. No tokens awarded for this run.`;
      totalTokenBalance = (await User.findById(req.user.id)).tokenBalance;
    } else {
      const { balance } = await recordTransaction({
        userId: req.user.id,
        type: 'EARN',
        source: 'AI_USAGE',
        amount: TOKENS_PER_RUN,
        referenceId: run._id, // unique index: one reward per run
      });
      tokensAwarded = TOKENS_PER_RUN;
      totalTokenBalance = balance;
      run.tokensAwarded = tokensAwarded;
      await run.save();
    }
  } else {
    totalTokenBalance = (await User.findById(req.user.id)).tokenBalance;
  }

  res.json({
    runId: run._id,
    status: result.status,
    output: result.output,
    latencyMs: result.latencyMs,
    tokensAwarded,
    totalTokenBalance,
    ...(note && { note }),
    ...(result.status !== 'SUCCESS' && { fallback: true, error: result.error }),
  });
}

export async function listRuns(req, res) {
  const filter = req.user.role === 'admin' ? {} : { userId: req.user.id };
  const items = await AiUsage.find(filter)
    .sort({ createdAt: -1 })
    .limit(50)
    .populate('contentId', 'title');
  res.json({ items });
}
