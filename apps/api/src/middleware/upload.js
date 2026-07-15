import multer from 'multer';
import { extname } from 'node:path';
import { randomUUID } from 'node:crypto';

const diskStorage = multer.diskStorage({
  destination: process.env.UPLOAD_DIR || 'uploads/',
  filename: (_req, file, cb) => cb(null, `${randomUUID()}${extname(file.originalname)}`)
});

const sharedLimits = {
  fields: 40,
  fieldNestingDepth: 1
};

export const upload = multer({
  storage: diskStorage,
  limits: { ...sharedLimits, fileSize: 1_500_000, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype.startsWith('image/')) return cb(new Error('Only image uploads are supported'));
    cb(null, true);
  }
});

export const reviewUpload = multer({
  storage: diskStorage,
  limits: { ...sharedLimits, fileSize: 5_000_000, files: 5 },
  fileFilter: (_req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm'];
    if (!allowed.includes(file.mimetype)) return cb(new Error('Only JPEG, PNG, WebP images and MP4/WebM videos are supported'));
    cb(null, true);
  }
});

/** Normalize multer file into a public local upload URL. */
export async function toStoredAsset(file) {
  if (!file) return null;
  return `/uploads/${file.filename}`;
}
