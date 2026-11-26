import { Router } from 'express';
import { listUsers, userHistory } from '../controllers/admin.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { requireObjectId } from '../middleware/objectId.js';

const router = Router();

router.use(requireAuth, requireRole('admin'));
router.get('/users', listUsers);
router.get('/users/:id/history', requireObjectId(), userHistory);

export default router;
