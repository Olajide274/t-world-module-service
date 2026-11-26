import { z } from 'zod';

export const verifySignatureSchema = z.object({
  message: z.string().min(1),
  signature: z.string().regex(/^0x[0-9a-fA-F]{130}$/, 'Invalid signature format'),
  address: z.string().regex(/^0x[0-9a-fA-F]{40}$/, 'Invalid address'),
});
