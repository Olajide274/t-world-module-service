import { Router } from 'express';
import multer from 'multer';
import { uploadMedia, promoteMedia, listMedia } from '../controllers/media.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { requireObjectId } from '../middleware/objectId.js';

const ALLOWED_TYPES = [
  'image/png', 'image/jpeg', 'image/webp', 'image/gif',
  'application/pdf', 'text/plain', 'application/json',
];

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB
  fileFilter: (req, file, cb) => {
    if (ALLOWED_TYPES.includes(file.mimetype)) return cb(null, true);
    cb(Object.assign(new Error(`File type not allowed: ${file.mimetype}`), { status: 415 }));
  },
});

const router = Router();

router.use(requireAuth);
router.get('/', listMedia);
router.post('/upload', upload.single('file'), uploadMedia);
router.post('/:id/promote', requireObjectId(), promoteMedia);

export default router;
