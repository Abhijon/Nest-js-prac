import { BadRequestException } from '@nestjs/common';
import { memoryStorage } from 'multer';
import { extname } from 'path';
import { MulterOptions } from '@nestjs/platform-express/multer/interfaces/multer-options.interface';

const ALLOWED_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'];

const ALLOWED_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
];

const MAX_FILE_SIZE = 7 * 1024 * 1024; // 7 MB
const MAX_FILES = 5;

export const multerOptions: MulterOptions = {
  storage: memoryStorage(),

  limits: {
    fileSize: MAX_FILE_SIZE,
    files: MAX_FILES,
  },

  fileFilter: (req, file, callback) => {
    const extension = extname(file.originalname).toLowerCase();

    const isValidExtension = ALLOWED_EXTENSIONS.includes(extension);
    const isValidMimeType = ALLOWED_MIME_TYPES.includes(file.mimetype);

    if (!isValidExtension || !isValidMimeType) {
      return callback(
        new BadRequestException(
          'Only JPG, JPEG, PNG, and WEBP images are allowed.',
        ),
        false,
      );
    }

    callback(null, true);
  },
};