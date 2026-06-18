const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const ObjectId = Schema.Types.ObjectId;
const Mixed = Schema.Types.Mixed;

const validationRuleSchema = new Schema(
  {
    GreaterThan: Number,
    GreaterThanOrEqual: Number,
    LessThan: Number,
    LessThanOrEqual: Number,
    EqualTo: Number,
    notEqualTo: Number,
    Between: {
      min: Number,
      max: Number
    },
    notBetween: {
      min: Number,
      max: Number
    },
    isNumber: Boolean,
    wholeNumber: Boolean,
    Contains: String,
    DoesntContain: String,
    Email: Boolean,
    IsUrl: Boolean,
    MaxCharacterCount: Number,
    MinCharacterCount: Number,
    RegularExpression: {
      Contains: String,
      DoesntContain: String,
      Matches: String,
      DoesntMatch: String
    },
    selectAtLeast: Number,
    selectAtMost: Number,
    selectExactly: Number,
    AllowedFileTypes: [String]
  },
  { _id: false, strict: false }
);

const registrationFieldSchema = new Schema(
  {
    field_name: String,
    field_type: String,
    multi_fields: [String],
    Required: Boolean,
    Active: Boolean,
    Description: String,
    unique_key: String,
    validation: validationRuleSchema
  },
  { _id: false }
);

const lmsConfigurationSchema = new Schema(
  {
    Logo: {
      type: String,
      trim: true
    },
    LMS_Domain: {
      type: String,
      trim: true,
      lowercase: true,
      required: true,
      unique: true
    },
    LMS_Name: {
      type: String,
      trim: true,
      required: true
    },
    LMS_ID: ObjectId,
    Currency: {
      type: String,
      trim: true,
      default: 'USD'
    },
    Meta_Data: Mixed,
    regestiration_settings: [registrationFieldSchema]
  },
  { timestamps: true }
);

const LmsConfiguration = mongoose.model(
  'LmsConfiguration',
  lmsConfigurationSchema,
  'lms_configurations'
);

const createLmsConfiguration = async (data) => {
  const lmsId = new mongoose.Types.ObjectId();

  return LmsConfiguration.create({
    _id: lmsId,
    LMS_ID: lmsId,
    ...data
  });
};

const findLmsConfigurationByDomain = async (domain) => {
  return LmsConfiguration.findOne({ LMS_Domain: domain.toLowerCase().trim() });
};

const findLmsConfigurationsByIds = async (ids) => {
  return LmsConfiguration.find({ LMS_ID: { $in: ids } });
};

const findLmsConfigurationById = async (lmsId) => {
  return LmsConfiguration.findOne({ LMS_ID: lmsId });
};

const updateLmsConfigurationById = async (lmsId, data) => {
  return LmsConfiguration.findOneAndUpdate(
    { LMS_ID: lmsId },
    data,
    { new: true, runValidators: true }
  );
};

module.exports = {
  LmsConfiguration,
  createLmsConfiguration,
  findLmsConfigurationByDomain,
  findLmsConfigurationsByIds,
  findLmsConfigurationById,
  updateLmsConfigurationById
};
