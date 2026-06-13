const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const ObjectId = Schema.Types.ObjectId;

const certificateFieldSchema = new Schema(
  {
    Id: ObjectId,
    field_key: String,
    x_position: Number,
    y_position: Number,
    font_size: Number,
    font_color: String,
    font_family: String,
    alignment: String,
    height: Number
  },
  { _id: false }
);

const certificateTemplateSchema = new Schema(
  {
    LMS_ID: ObjectId,
    Certificate_Template_ID: ObjectId,
    Name: String,
    background_url: String,
    Dimensions: {
      width: Number,
      height: Number
    },
    Created_at: Date,
    certificateFields: [certificateFieldSchema]
  },
  { timestamps: true }
);

module.exports = mongoose.model('CertificateTemplate', certificateTemplateSchema, 'certificate_templates');
