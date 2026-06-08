import multer from 'multer';
import { extname } from 'node:path';
import { randomUUID } from 'node:crypto';

const storage = multer.diskStorage({
  destination: 'uploads/',
  filename: (_req, file, cb) => cb(null, `${randomUUID()}${extname(file.originalname)}`)
});

export const upload = multer({
  storage,
  limits: { fileSize: 1_500_000 },
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype.startsWith('image/')) return cb(new Error('Only image uploads are supported'));
    cb(null, true);
  }
});
