import multer from 'multer';
import { AppError } from '../utils/AppError.js';

export const MAX_RESUME_BYTES = 2 * 1024 * 1024; // 2 MB

const parser = multer({
  // Keep the file in memory: nothing is written to the server's disk
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_RESUME_BYTES, files: 1, fields: 0 },
  // Read non-English file names correctly
  defParamCharset: 'utf8',
}).single('resume');

// Runs multer and turns its errors into clear client errors
export function uploadResumeFile(req, res, next) {
  parser(req, res, (error) => {
    if (!error) return next();

    if (error.code === 'LIMIT_FILE_SIZE') {
      return next(new AppError(413, 'The file must be 2 MB or smaller'));
    }

    // Anything else here means the request itself was badly formed
    next(new AppError(400, 'Send exactly one PDF file in the "resume" field'));
  });
}