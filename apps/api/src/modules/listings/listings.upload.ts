import multer from "multer";
import { AppError } from "../../middlewares/error-handler.js";

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);

const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;
const MAX_IMAGES_PER_REQUEST = 10;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_IMAGE_SIZE_BYTES,
    files: MAX_IMAGES_PER_REQUEST,
  },
  fileFilter: (_req, file, callback) => {
    if (!ALLOWED_IMAGE_MIME_TYPES.has(file.mimetype)) {
      callback(
        new AppError(
          "Only JPG, PNG, and WebP images are allowed",
          400,
          "INVALID_FILE_TYPE",
        ),
      );
      return;
    }
    callback(null, true);
  },
});

export const listingImagesUpload = upload.array(
  "images",
  MAX_IMAGES_PER_REQUEST,
);
