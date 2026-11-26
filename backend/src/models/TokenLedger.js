import mongoose from 'mongoose';

const tokenTransactionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: { type: String, enum: ['EARN', 'CONVERT', 'WITHDRAW'], required: true },
    source: { type: String, enum: ['AI_USAGE', 'MANUAL', 'SYSTEM'], required: true },
    amount: { type: Number, required: true }, // signed: + credit, - debit
    balanceAfter: { type: Number, required: true, min: 0 },
    referenceId: { type: mongoose.Schema.Types.ObjectId }, // ai run / conversion id
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: 'token_transactions' }
);

// History queries: newest first for one user
tokenTransactionSchema.index({ userId: 1, createdAt: -1 });

// Idempotency: one ledger row per (type, source, reference).
// The same AI run can never be rewarded twice.
tokenTransactionSchema.index(
  { type: 1, source: 1, referenceId: 1 },
  { unique: true, partialFilterExpression: { referenceId: { $exists: true } } }
);

// Append-only: block every update/delete path
const blocked = () => {
  throw new Error('Ledger is append-only');
};
tokenTransactionSchema.pre(
  ['updateOne', 'updateMany', 'findOneAndUpdate', 'replaceOne',
   'deleteOne', 'deleteMany', 'findOneAndDelete'],
  blocked
);
tokenTransactionSchema.pre('save', function () {
  if (!this.isNew) blocked();
});

export const TokenTransaction = mongoose.model('TokenTransaction', tokenTransactionSchema);