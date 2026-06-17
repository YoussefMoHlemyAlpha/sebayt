const createError = require('http-errors');
const mongoose = require('mongoose');
const {
  FILE_TYPES,
  createMediaFile,
  findMediaFilesByLMS,
  findMediaFileById,
  updateMediaFile,
  deleteMediaFile
} = require('../models/mediaFileModel');
const { getMembershipContext, requirePermission } = require('./accessService');

const MIME_TO_FILE_TYPE = {
  'video/mp4': 'Video',
  'video/webm': 'Video',
  'video/quicktime': 'Video',
  'application/pdf': 'Content',
  'application/vnd.ms-powerpoint': 'Content',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'Content',
  'image/jpeg': 'Content',
  'image/png': 'Content',
  'image/gif': 'Content',
  'image/webp': 'Content',
  'application/msword': 'Content',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'Content',
  'text/plain': 'Content'
};

const assertValidObjectId = (value, label) => {
  if (!value || !mongoose.Types.ObjectId.isValid(value)) {
    throw createError(400, `${label} is invalid`);
  }
};

const resolveFileType = (fileType, mimeType) => {
  if (fileType && FILE_TYPES.includes(fileType)) {
    return fileType;
  }

  if (mimeType && MIME_TO_FILE_TYPE[mimeType]) {
    return MIME_TO_FILE_TYPE[mimeType];
  }

  return 'Content';
};

const serializeMediaFile = (mediaFile) => {
  if (!mediaFile) {
    return null;
  }

  return {
    id: mediaFile._id,
    lmsId: mediaFile.LMS_ID,
    title: mediaFile.Title,
    fileUrl: mediaFile.File_URL,
    fileType: mediaFile.File_Type,
    sizeMb: mediaFile.Size_MB ?? null,
    uploadedAt: mediaFile.Uploaded_at
  };
};

const buildMediaFilePayload = (payload) => {
  const title = String((payload && payload.title) || '').trim();
  const fileUrl = String((payload && payload.fileUrl) || '').trim();

  if (!title) {
    throw createError(400, 'Media file title is required');
  }

  if (!fileUrl) {
    throw createError(400, 'File URL is required');
  }

  const fileType = resolveFileType(payload.fileType, payload.mimeType);

  if (!FILE_TYPES.includes(fileType)) {
    throw createError(400, 'File type must be Video or Content');
  }

  const sizeMb =
    payload.sizeMb != null
      ? Number(payload.sizeMb)
      : payload.sizeBytes != null
        ? Number(payload.sizeBytes) / (1024 * 1024)
        : undefined;

  if (sizeMb != null && Number.isNaN(sizeMb)) {
    throw createError(400, 'File size must be a number');
  }

  return {
    Title: title,
    File_URL: fileUrl,
    File_Type: fileType,
    Size_MB: sizeMb != null ? Number(sizeMb.toFixed(4)) : undefined
  };
};

const listMediaFiles = async (adminId, lmsId, fileType) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  if (fileType && !FILE_TYPES.includes(fileType)) {
    throw createError(400, 'Invalid file type filter');
  }

  await getMembershipContext(adminId, lmsId);
  const mediaFiles = await findMediaFilesByLMS(lmsId, fileType || undefined);

  return mediaFiles.map(serializeMediaFile);
};

const getMediaFile = async (adminId, lmsId, mediaFileId) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  assertValidObjectId(mediaFileId, 'Media file id');
  await getMembershipContext(adminId, lmsId);

  const mediaFile = await findMediaFileById(lmsId, mediaFileId);

  if (!mediaFile) {
    throw createError(404, 'Media file was not found');
  }

  return serializeMediaFile(mediaFile);
};

const createMediaFileForLms = async (adminId, lmsId, payload) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  await requirePermission(adminId, lmsId, 'manage_courses');

  const mediaFileData = buildMediaFilePayload(payload);
  const mediaFile = await createMediaFile({
    LMS_ID: lmsId,
    ...mediaFileData
  });

  return serializeMediaFile(mediaFile);
};

const createMediaFileFromUpload = async (adminId, lmsId, file, title) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  if (!file) {
    throw createError(400, 'File is required');
  }

  await requirePermission(adminId, lmsId, 'manage_courses');

  const fileUrl = `/uploads/${file.filename}`;
  const mediaTitle = String(title || file.originalname || 'Untitled media file').trim();

  const mediaFile = await createMediaFile({
    LMS_ID: lmsId,
    Title: mediaTitle,
    File_URL: fileUrl,
    File_Type: resolveFileType(undefined, file.mimetype),
    Size_MB: Number((file.size / (1024 * 1024)).toFixed(4))
  });

  return serializeMediaFile(mediaFile);
};

const updateMediaFileForLms = async (adminId, lmsId, mediaFileId, payload) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  assertValidObjectId(mediaFileId, 'Media file id');
  await requirePermission(adminId, lmsId, 'manage_courses');

  const existing = await findMediaFileById(lmsId, mediaFileId);

  if (!existing) {
    throw createError(404, 'Media file was not found');
  }

  const mediaFileData = buildMediaFilePayload({
    title: payload.title || existing.Title,
    fileUrl: payload.fileUrl || existing.File_URL,
    fileType: payload.fileType || existing.File_Type,
    sizeMb: payload.sizeMb ?? existing.Size_MB
  });

  const updated = await updateMediaFile(lmsId, mediaFileId, mediaFileData);

  return serializeMediaFile(updated);
};

const deleteMediaFileForLms = async (adminId, lmsId, mediaFileId) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  assertValidObjectId(mediaFileId, 'Media file id');
  await requirePermission(adminId, lmsId, 'manage_courses');

  const deleted = await deleteMediaFile(lmsId, mediaFileId);

  if (!deleted) {
    throw createError(404, 'Media file was not found');
  }

  return { id: deleted._id };
};

module.exports = {
  listMediaFiles,
  getMediaFile,
  createMediaFileForLms,
  createMediaFileFromUpload,
  updateMediaFileForLms,
  deleteMediaFileForLms,
  resolveFileType
};
