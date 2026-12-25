import { Router } from 'express';
import multer from 'multer';
import { requireAuth } from '../middleware/auth';
import { s3Configured, buildPhotoKey, putObject, signedGetUrl } from '../lib/s3';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB cap after client-side resize
  fileFilter: (_req, file, cb) => {
    const ok = /^image\/(jpeg|png|webp|heic|heif)$/.test(file.mimetype);
    cb(null, ok);
  },
});

const router = Router();
router.use(requireAuth);

// POST /api/uploads  — multipart form-data, field name: "file"
// Returns: { key, url, contentType, sizeBytes }
// Writes to  s3://<bucket>/<companyId>/<YYYY>/<MM>/<uuid>.<ext>
router.post('/', upload.single('file'), async (req, res) => {
  if (!s3Configured()) {
    return res.status(503).json({ error: 'Uploads are not configured on this server (missing AWS creds).' });
  }
  if (!req.file) {
    return res.status(400).json({ error: 'No file uploaded.' });
  }
  const companyId = req.auth!.companyId;
  const key = buildPhotoKey(companyId, req.file.mimetype);
  try {
    await putObject(key, req.file.buffer, req.file.mimetype);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'S3 upload failed.';
    return res.status(502).json({ error: msg });
  }
  const url = await signedGetUrl(key);
  res.json({
    key,
    url,
    contentType: req.file.mimetype,
    sizeBytes: req.file.size,
  });
});

export default router;
