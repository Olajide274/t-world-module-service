import { Router } from 'express';
import { verifySignature } from '../controllers/web3.controller.js';
import { validate } from '../middleware/validate.js';
import { requireAuth } from '../middleware/auth.js';
import { verifySignatureSchema } from '../validators/web3.schema.js';

const router = Router();

router.post('/verify-signature', requireAuth, validate(verifySignatureSchema), verifySignature);

export default router;
