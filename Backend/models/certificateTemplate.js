const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const ObjectId = Schema.Types.ObjectId;

const certificateFieldSchema = new Schema(
  {
    field_key: { type: String },
    x_position: { type: Number },
    y_position: { type: Number },
    font_size: { type: Number },
    font_color: { type: String },
    font_family: { type: String },
    alignment: { type: String },
    font_weight: { type: Number, default: 400 },
    font_style: { type: String, enum: ['normal', 'italic'], default: 'normal' },
    underline: { type: Boolean, default: false },
    letter_spacing: { type: Number, default: 0 },
    text_transform: {
      type: String,
      enum: ['none', 'uppercase', 'lowercase', 'capitalize'],
      default: 'none'
    }
  },
  { _id: false }
);

const certificateTemplateSchema = new Schema(
  {
    LMS_ID: { type: ObjectId, required: true },
    Name: { type: String, required: true },
    background_url: { type: String, required: true },
    Dimensions: {
      width: { type: Number },
      height: { type: Number }
    },
    Created_at: { type: Date, default: Date.now },
    certificateFields: [certificateFieldSchema]
  },
  { timestamps: true }
);

const CertificateTemplate = mongoose.model(
  'CertificateTemplate',
  certificateTemplateSchema,
  'certificate_templates'
);

const createCertificateTemplate = async (data) => {
  return CertificateTemplate.create(data);
};

const findCertificateTemplatesByLMS = async (lmsId) => {
  return CertificateTemplate.find({ LMS_ID: lmsId }).sort({ Name: 1 });
};

const findCertificateTemplateById = async (lmsId, templateId) => {
  return CertificateTemplate.findOne({ _id: templateId, LMS_ID: lmsId });
};

const updateCertificateTemplate = async (lmsId, templateId, data) => {
  return CertificateTemplate.findOneAndUpdate({ _id: templateId, LMS_ID: lmsId }, data, {
    new: true,
    runValidators: true
  });
};

const deleteCertificateTemplate = async (lmsId, templateId) => {
  return CertificateTemplate.findOneAndDelete({ _id: templateId, LMS_ID: lmsId });
};

module.exports = {
  CertificateTemplate,
  createCertificateTemplate,
  findCertificateTemplatesByLMS,
  findCertificateTemplateById,
  updateCertificateTemplate,
  deleteCertificateTemplate
};
