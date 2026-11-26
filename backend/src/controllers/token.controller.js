import crypto from 'node:crypto';
import { User } from '../models/User.js';
import { TokenTransaction } from '../models/TokenLedger.js';
import { ContractConversion } from '../models/ContractConversion.js';
import { recordTransaction } from '../services/reward.service.js';

const httpError = (status, message) => Object.assign(new Error(message), { status });
const mockHash = () => '0x' + crypto.randomBytes(32).toString('hex');

// 100 tokens -> 1 MOCK_USDT ; 200 tokens -> 0.01 MOCK_ETH (so 20000 tokens = 1 ETH)
const RATES = {
  MOCK_USDT: { tokensPerUnit: 100 },
  MOCK_ETH: { tokensPerUnit: 20000 },
};

const formatAmount = (n, asset) => `${Number.isInteger(n) ? n.toFixed(1) : n} ${asset}`;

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

export async function convert(req, res) {
  const { toAsset, amount } = req.body;
  const { tokensPerUnit } = RATES[toAsset];
  const convertedAmount = Number((amount / tokensPerUnit).toFixed(8));
  if (convertedAmount <= 0) throw httpError(400, 'Amount too small to convert');

  const conversion = await ContractConversion.create({
    userId: req.user.id,
    toAsset,
    amount,
    exchangeRate: 1 / tokensPerUnit,
    convertedAmount,
    txHashMock: mockHash(),
  });

  let balance;
  try {
    ({ balance } = await recordTransaction({
      userId: req.user.id,
      type: 'CONVERT',
      source: 'MANUAL',
      amount: -amount,
      referenceId: conversion._id,
    }));
  } catch (err) {
    await ContractConversion.deleteOne({ _id: conversion._id }); // e.g. insufficient balance
    throw err;
  }

  res.status(201).json({
    conversionId: conversion._id,
    txHashMock: conversion.txHashMock,
    convertedAmount: formatAmount(convertedAmount, toAsset),
    totalTokenBalance: balance,
  });
}

export async function withdraw(req, res) {
  const filter = { userId: req.user.id, status: 'CONVERTED' };
  if (req.body.conversionId) filter._id = req.body.conversionId;

  const pending = await ContractConversion.find(filter);
  if (!pending.length) throw httpError(404, 'No converted assets to withdraw');

  const txHashMock = mockHash();
  const withdrawn = [];

  for (const c of pending) {
    // atomic status flip: a double-click can't withdraw the same asset twice
    const updated = await ContractConversion.findOneAndUpdate(
      { _id: c._id, status: 'CONVERTED' },
      { $set: { status: 'WITHDRAWN', withdrawTxHashMock: txHashMock, withdrawnAt: new Date() } },
      { returnDocument: 'after' }
    );
    if (!updated) continue;

    await recordTransaction({
      userId: req.user.id,
      type: 'WITHDRAW',
      source: 'SYSTEM',
      amount: 0, // tokens were already debited at convert time
      referenceId: c._id,
    });
    withdrawn.push(formatAmount(updated.convertedAmount, updated.toAsset));
  }

  res.json({ status: 'SUCCESS', network: 'Ethereum', txHashMock, withdrawn });
}

export async function listConversions(req, res) {
  const items = await ContractConversion.find({ userId: req.user.id }).sort({ createdAt: -1 });
  res.json({ items });
}
