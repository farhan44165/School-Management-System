import express from 'express';
import multer from 'multer';
import { USER_ROLES } from '../../config/env.js';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import * as ctrl from './uploads.controller.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024, files: 10 }, // 15 MB per file (prevents RAM exhaustion)
});

function handleMulter(middleware) {
  return (req, res, next) => {
    middleware(req, res, (err) => {
      if (err) {
        const msg = err.code === 'LIMIT_FILE_SIZE'
          ? 'File is too large. Maximum allowed size is 15 MB.'
          : err.message || 'File upload failed.';
        return res.status(400).json({ success: false, message: msg });
      }
      next();
    });
  };
}

const router = express.Router();
const ALLOWED_UPLOADERS = [USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL, USER_ROLES.STAFF];

router.post('/', authenticate, authorize(...ALLOWED_UPLOADERS), handleMulter(upload.single('file')), ctrl.uploadSingleFile);
router.post('/multiple', authenticate, authorize(...ALLOWED_UPLOADERS), handleMulter(upload.array('files', 10)), ctrl.uploadMultipleFiles);

export default router;
