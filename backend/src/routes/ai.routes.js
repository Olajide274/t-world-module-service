import { Router } from 'express';
import { listRuns } from '../controllers/ai.controller.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth);
router.get('/runs', listRuns);

export default router;
