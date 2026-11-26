import { z } from 'zod';

export const convertSchema = z.object({
  toAsset: z.enum(['MOCK_USDT', 'MOCK_ETH']),
  amount: z.number().int().positive(),
});

export const withdrawSchema = z.object({
  conversionId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid conversionId').optional(),
});
