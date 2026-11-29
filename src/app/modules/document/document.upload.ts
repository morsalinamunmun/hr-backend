import multer from "multer";
import AppError from "../../errorHelpers/AppError";
import httpStatus from "http-status-codes";

const allowedMimeTypes = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);

const fileFilter: multer.Options["fileFilter"] = (_req, file, callback) => {
  if (!allowedMimeTypes.has(file.mimetype)) {
    callback(
      new AppError(
        httpStatus.BAD_REQUEST,
        "Only PDF, JPG, PNG, WEBP, DOC and DOCX files are allowed",
      ),
    );
    return;
  }
  callback(null, true);
};

export const uploadDocumentFile = multer({
  storage: multer.memoryStorage(),
  fileFilter,
  limits: { fileSize: 4 * 1024 * 1024 },
});
