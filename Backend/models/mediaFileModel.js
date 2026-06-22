const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const ObjectId = Schema.Types.ObjectId;

const FILE_TYPES = ['Video', 'Content'];

const mediaFileSchema = new Schema(
  {
    LMS_ID: { type: ObjectId, required: true },
    Title: { type: String, required: true },
    File_URL: { type: String, required: true },
    File_Type: { type: String, enum: FILE_TYPES, required: true },
    Size_MB: { type: Number },
    // Browser-read metadata captured at upload time. Optional for legacy media.
    Duration_Seconds: { type: Number, min: 0 },
    Uploaded_at: { type: Date, default: Date.now }
  },
  { timestamps: true }
);

const MediaFile = mongoose.model('MediaFile', mediaFileSchema, 'media_files');

const createMediaFile = async (data) => {
  return MediaFile.create(data);
};

const findMediaFilesByLMS = async (lmsId, fileType) => {
  const query = { LMS_ID: lmsId };

  if (fileType) {
    query.File_Type = fileType;
  }

  return MediaFile.find(query).sort({ Uploaded_at: -1 });
};

const findMediaFileById = async (lmsId, mediaFileId) => {
  return MediaFile.findOne({ _id: mediaFileId, LMS_ID: lmsId });
};

const findMediaFilesByIds = async (lmsId, mediaFileIds) => {
  return MediaFile.find({ _id: { $in: mediaFileIds }, LMS_ID: lmsId });
};

// Lookup by id only — used by the signed-URL delivery route, where the
// signature (not the LMS scope) is the access grant (Decision 44).
const findMediaFileByAnyId = async (mediaFileId) => {
  return MediaFile.findById(mediaFileId);
};

// All media rows still pointing at a public /uploads path — used by the
// protected-storage migration seeder (Decision 44/45).
const findMediaFilesWithPublicUrl = async () => {
  return MediaFile.find({ File_URL: /^\/uploads\// });
};

const updateMediaFile = async (lmsId, mediaFileId, data) => {
  return MediaFile.findOneAndUpdate({ _id: mediaFileId, LMS_ID: lmsId }, data, {
    new: true,
    runValidators: true
  });
};

const deleteMediaFile = async (lmsId, mediaFileId) => {
  return MediaFile.findOneAndDelete({ _id: mediaFileId, LMS_ID: lmsId });
};

module.exports = {
  MediaFile,
  FILE_TYPES,
  createMediaFile,
  findMediaFilesByLMS,
  findMediaFileById,
  findMediaFilesByIds,
  findMediaFileByAnyId,
  findMediaFilesWithPublicUrl,
  updateMediaFile,
  deleteMediaFile
};
