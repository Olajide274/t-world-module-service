import { Router } from 'express';
import { createContent, listContent, getContent } from '../controllers/content.controller.js';
import { summarize } from '../controllers/ai.controller.js';
import { validate } from '../middleware/validate.js';
import { requireAuth } from '../middleware/auth.js';
import { requireObjectId } from '../middleware/objectId.js';
import { summarizeLimiter } from '../middleware/rateLimit.js';
import { createContentSchema } from '../validators/content.schema.js';
import { summarizeSchema } from '../validators/ai.schema.js';

const router = Router();

router.use(requireAuth);
router.post('/', validate(createContentSchema), createContent);
router.get('/', listContent);
router.get('/:id', requireObjectId(), getContent);
router.post('/:id/ai/summarize', requireObjectId(), summarizeLimiter, validate(summarizeSchema), summarize);

export default router;
