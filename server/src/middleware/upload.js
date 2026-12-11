import multer from 'multer';
import { AppError } from '../utils/AppError.js';

const MB = 1024 * 1024;

export const MAX_RESUME_BYTES = 2 * MB;
export const MAX_CSV_BYTES = 1 * MB;

// Accepts exactly one file in the given field, up to maxBytes
function singleFile(field, maxBytes) {
  const parser = multer({
    // Keep the file in memory: nothing is written to the server's disk
    storage: multer.memoryStorage(),
    limits: { fileSize: maxBytes, files: 1, fields: 0 },
    // Read non-English file names correctly
    defParamCharset: 'utf8',
  }).single(field);

  // Runs multer and turns its errors into clear client errors
  return (req, res, next) => {
    parser(req, res, (error) => {
      if (!error) return next();

      if (error.code === 'LIMIT_FILE_SIZE') {
        return next(new AppError(413, `The file must be ${maxBytes / MB} MB or smaller`));
      }

      // Anything else here means the request itself was badly formed
      next(new AppError(400, `Send exactly one file in the "${field}" field`));
    });
  };
}

export const uploadResumeFile = singleFile('resume', MAX_RESUME_BYTES);
export const uploadCsvFile = singleFile('file', MAX_CSV_BYTES);