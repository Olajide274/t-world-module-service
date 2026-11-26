import { Router } from 'express';
import { getBalance, getHistory, convert, withdraw, listConversions } from '../controllers/token.controller.js';
import { validate } from '../middleware/validate.js';
import { requireAuth } from '../middleware/auth.js';
import { convertSchema, withdrawSchema } from '../validators/token.schema.js';

const router = Router();

router.use(requireAuth);
router.get('/balance', getBalance);
router.get('/history', getHistory);
router.get('/conversions', listConversions);
router.post('/convert', validate(convertSchema), convert);
router.post('/withdraw', validate(withdrawSchema), withdraw);

export default router;
