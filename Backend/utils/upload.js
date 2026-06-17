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
        return next(createError(400, 'File exceeds the 200 MB limit'));
      }

      return next(createError(400, error.message));
    }

    if (error) {
      return next(error);
    }

    return next();
  });
};

module.exports = {
  UPLOADS_DIR,
  handleUpload
};
