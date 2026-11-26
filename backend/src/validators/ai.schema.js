import { z } from 'zod';

export const summarizeSchema = z.object({
  tone: z.enum(['neutral', 'formal', 'casual', 'friendly']).default('neutral'),
  length: z.enum(['short', 'medium', 'long']).default('medium'),
});
