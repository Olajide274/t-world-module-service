import mongoose from 'mongoose';

const conversionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    fromToken: { type: String, default: 'T_TOKEN' },
    toAsset: { type: String, enum: ['MOCK_USDT', 'MOCK_ETH'], required: true },
    amount: { type: Number, required: true },          // tokens spent
    exchangeRate: { type: Number, required: true },    // asset units per token
    convertedAmount: { type: Number, required: true }, // asset units received
    txHashMock: { type: String, required: true },
    status: { type: String, enum: ['CONVERTED', 'WITHDRAWN'], default: 'CONVERTED' },
    withdrawTxHashMock: String,
    withdrawnAt: Date,
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: 'contract_conversions' }
);

export const ContractConversion = mongoose.model('ContractConversion', conversionSchema);
