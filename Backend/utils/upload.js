const path = require('path');
const fs = require('fs');
const multer = require('multer');
const createError = require('http-errors');

const UPLOADS_DIR = path.join(__dirname, '..', 'uploads');

const ensureUploadsDir = () => {
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
};

ensureUploadsDir();

const storage = multer.diskStorage({
  destination: (_req, _file, callback) => {
    ensureUploadsDir();
    callback(null, UPLOADS_DIR);
  },
  filename: (_req, file, callback) => {
    const extension = path.extname(file.originalname || '');
    const safeBase = path
      .basename(file.originalname || 'file', extension)
      .replace(/[^a-zA-Z0-9-_]/g, '_')
      .slice(0, 60);
    const uniqueName = `${Date.now()}-${safeBase}${extension}`;

    callback(null, uniqueName);
  }
});

const ALLOWED_MIME_TYPES = [
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'application/pdf',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain'
];

const fileFilter = (_req, file, callback) => {
  if (ALLOWED_MIME_TYPES.includes(file.mimetype)) {
    callback(null, true);
    return;
  }

  callback(createError(400, 'File type is not allowed'));
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 200 * 1024 * 1024
  }
});

const uploadSingleFile = upload.single('file');

const handleUpload = (req, res, next) => {
  uploadSingleFile(req, res, (error) => {
    if (error instanceof multer.MulterError) {
      if (error.code === 'LIMIT_FILE_SIZE') {
        return next(createError(413, 'File exceeds the 200 MB limit'));
      }

      return next(createError(400, error.message));
    }

    if (error) {
      return next(error);
    }

    return next();
  });
};

// Constrained uploader for the PUBLIC student registration form. Because this
// is reachable without authentication, it is intentionally narrower than the
// admin uploader: images + PDF only, with a smaller hard cap. Per-field rules
// (maxFileSize / AllowedFileTypes) are still enforced again at register time.
const STUDENT_UPLOAD_MAX_BYTES = 25 * 1024 * 1024; // 25 MB
const STUDENT_ALLOWED_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp'
];

const studentUpload = multer({
  storage,
  fileFilter: (_req, file, callback) => {
    if (STUDENT_ALLOWED_MIME_TYPES.includes(file.mimetype)) {
      callback(null, true);
      return;
    }

    callback(createError(400, 'Only images and PDF files are allowed'));
  },
  limits: { fileSize: STUDENT_UPLOAD_MAX_BYTES }
});

const uploadStudentSingleFile = studentUpload.single('file');

const handleStudentUpload = (req, res, next) => {
  uploadStudentSingleFile(req, res, (error) => {
    if (error instanceof multer.MulterError) {
      if (error.code === 'LIMIT_FILE_SIZE') {
        return next(createError(413, 'File exceeds the 25 MB limit'));
      }

      return next(createError(400, error.message));
    }

    if (error) {
      return next(error);
    }

    return next();
  });
};

// Delete a previously uploaded file given its public `/uploads/<name>` URL.
// Only ever touches files inside UPLOADS_DIR; missing files are ignored.
const deleteUploadedFile = (url) => {
  if (!url || typeof url !== 'string') {
    return;
  }
  try {
    const filePath = path.join(UPLOADS_DIR, path.basename(url));
    if (filePath.startsWith(UPLOADS_DIR) && fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // Best-effort cleanup — never block the caller on a file error.
  }
};

module.exports = {
  UPLOADS_DIR,
  handleUpload,
  handleStudentUpload,
  deleteUploadedFile
};
