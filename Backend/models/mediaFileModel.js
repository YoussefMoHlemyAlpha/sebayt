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
  updateMediaFile,
  deleteMediaFile
};
