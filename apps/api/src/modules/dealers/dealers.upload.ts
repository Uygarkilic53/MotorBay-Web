import multer from "multer";
import { AppError } from "../../middlewares/error-handler.js";

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);

const MAX_LOGO_SIZE_BYTES = 5 * 1024 * 1024;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_LOGO_SIZE_BYTES,
    files: 1,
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

export const dealerLogoUpload = upload.single("logo");
