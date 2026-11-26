import mongoose from 'mongoose';

const aiRunSchema = new mongoose.Schema(
  {
    contentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Content', required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    promptVersion: { type: String, required: true },
    status: { type: String, enum: ['SUCCESS', 'FAILED', 'TIMEOUT'], required: true },
    tone: String,
    length: String,
    output: String,
    error: String,
    latencyMs: Number,
    tokensAwarded: { type: Number, default: 0 },
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: 'ai_runs' }
);

export const AiUsage = mongoose.model('AiUsage', aiRunSchema);
