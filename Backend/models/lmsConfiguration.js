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

// Feature 11 (Decisions 47–49) — tenant addressing. The canonical, permanent
// `subdomain` (always resolves) plus zero-or-more verified `customDomains`, and
// `previousSubdomains` kept (redirecting) for a grace window after a rename.
const customDomainSchema = new Schema(
  {
    domain: { type: String, trim: true, lowercase: true, required: true },
    status: { type: String, enum: ['pending', 'verified', 'failed'], default: 'pending' },
    verificationToken: { type: String },
    verificationMethod: { type: String, enum: ['TXT', 'CNAME'], default: 'TXT' },
    addedAt: { type: Date, default: Date.now },
    verifiedAt: { type: Date, default: null },
    lastCheckedAt: { type: Date, default: null }
  },
  { _id: false }
);

const previousSubdomainSchema = new Schema(
  {
    subdomain: { type: String, trim: true, lowercase: true, required: true },
    releasedAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, required: true }
  },
  { _id: false }
);

const lmsConfigurationSchema = new Schema(
  {
    Logo: {
      type: String,
      trim: true
    },
    subdomain: {
      type: String,
      trim: true,
      lowercase: true,
      required: true,
      unique: true,
      index: true
    },
    customDomains: [customDomainSchema],
    previousSubdomains: [previousSubdomainSchema],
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

// Resolve a request host to its tenant + HOW it matched (Decision 47/48/49):
//   - exact `subdomain`            → { via: 'subdomain' }
//   - a VERIFIED `customDomains[]` → { via: 'custom' }
//   - an in-grace previous label   → { via: 'previous' } (storefront redirects)
// Returns { lms, via } or { lms: null, via: null }.
const resolveDomainMatch = async (host) => {
  const q = String(host || '').toLowerCase().trim();
  if (!q) {
    return { lms: null, via: null };
  }
  const now = new Date();

  const lms = await LmsConfiguration.findOne({
    $or: [
      { subdomain: q },
      { customDomains: { $elemMatch: { domain: q, status: 'verified' } } },
      { previousSubdomains: { $elemMatch: { subdomain: q, expiresAt: { $gt: now } } } }
    ]
  });

  if (!lms) {
    return { lms: null, via: null };
  }

  let via = 'subdomain';
  if (lms.subdomain !== q) {
    if ((lms.customDomains || []).some((d) => d.domain === q && d.status === 'verified')) {
      via = 'custom';
    } else {
      via = 'previous';
    }
  }
  return { lms, via };
};

const findLmsConfigurationByDomain = async (domain) => {
  const { lms } = await resolveDomainMatch(domain);
  return lms;
};

const findLmsBySubdomain = async (subdomain) => {
  return LmsConfiguration.findOne({ subdomain: String(subdomain || '').toLowerCase().trim() });
};

// Any tenant already claiming this exact host as a subdomain or custom domain,
// or holding it as an in-grace previous subdomain — used for global uniqueness.
const findLmsByCustomDomain = async (domain) => {
  const q = String(domain || '').toLowerCase().trim();
  const now = new Date();
  return LmsConfiguration.findOne({
    $or: [
      { subdomain: q },
      { 'customDomains.domain': q },
      { previousSubdomains: { $elemMatch: { subdomain: q, expiresAt: { $gt: now } } } }
    ]
  });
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
  resolveDomainMatch,
  findLmsConfigurationByDomain,
  findLmsBySubdomain,
  findLmsByCustomDomain,
  findLmsConfigurationsByIds,
  findLmsConfigurationById,
  updateLmsConfigurationById
};
