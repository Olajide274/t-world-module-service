import { Router } from 'express';
import multer from 'multer';
import { uploadMedia, promoteMedia, listMedia } from '../controllers/media.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { requireObjectId } from '../middleware/objectId.js';

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });
const router = Router();

router.use(requireAuth);
router.get('/', listMedia);
router.post('/upload', upload.single('file'), uploadMedia);
router.post('/:id/promote', requireObjectId(), promoteMedia);

export default router;
