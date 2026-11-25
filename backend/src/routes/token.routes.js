import { Router } from 'express';
import { getBalance, getHistory } from '../controllers/token.controller.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth);
router.get('/balance', getBalance);
router.get('/history', getHistory);

export default router;