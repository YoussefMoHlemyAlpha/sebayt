const createError = require('http-errors');
const mongoose = require('mongoose');
const {
  createCertificateTemplate,
  findCertificateTemplatesByLMS,
  findCertificateTemplateById,
  updateCertificateTemplate,
  deleteCertificateTemplate
} = require('../models/certificateTemplate');
const { getMembershipContext, requirePermission } = require('./accessService');

const assertValidObjectId = (value, label) => {
  if (!value || !mongoose.Types.ObjectId.isValid(value)) {
    throw createError(400, `${label} is invalid`);
  }
};

const normalizeCertificateFields = (fields) => {
  if (!Array.isArray(fields)) {
    return [];
  }

  return fields.map((field) => ({
    field_key: String(field.fieldKey || field.field_key || '').trim(),
    x_position: Number(field.xPosition ?? field.x_position ?? 0),
    y_position: Number(field.yPosition ?? field.y_position ?? 0),
    font_size: Number(field.fontSize ?? field.font_size ?? 16),
    font_color: field.fontColor || field.font_color || '#000000',
    font_family: field.fontFamily || field.font_family || 'Arial',
    alignment: field.alignment || 'left',
    font_weight: Number(field.fontWeight ?? field.font_weight ?? 400),
    font_style: field.fontStyle || field.font_style || 'normal',
    underline: Boolean(field.underline),
    letter_spacing: Number(field.letterSpacing ?? field.letter_spacing ?? 0),
    text_transform: field.textTransform || field.text_transform || 'none'
  }));
};

const serializeCertificateTemplate = (template) => {
  if (!template) {
    return null;
  }

  return {
    id: template._id,
    lmsId: template.LMS_ID,
    name: template.Name,
    backgroundUrl: template.background_url,
    dimensions: {
      width: template.Dimensions?.width ?? null,
      height: template.Dimensions?.height ?? null
    },
    createdAt: template.Created_at,
    certificateFields: (template.certificateFields || []).map((field) => ({
      fieldKey: field.field_key,
      xPosition: field.x_position,
      yPosition: field.y_position,
      fontSize: field.font_size,
      fontColor: field.font_color,
      fontFamily: field.font_family,
      alignment: field.alignment,
      fontWeight: field.font_weight ?? 400,
      fontStyle: field.font_style || 'normal',
      underline: Boolean(field.underline),
      letterSpacing: field.letter_spacing ?? 0,
      textTransform: field.text_transform || 'none'
    }))
  };
};

const buildCertificateTemplatePayload = (payload) => {
  const name = String((payload && payload.name) || '').trim();
  const backgroundUrl = String((payload && payload.backgroundUrl) || '').trim();

  if (!name) {
    throw createError(400, 'Template name is required');
  }

  if (!backgroundUrl) {
    throw createError(400, 'Background image URL is required');
  }

  const dimensions = payload.dimensions || {};
  const width = dimensions.width != null ? Number(dimensions.width) : undefined;
  const height = dimensions.height != null ? Number(dimensions.height) : undefined;

  if (width != null && Number.isNaN(width)) {
    throw createError(400, 'Template width must be a number');
  }

  if (height != null && Number.isNaN(height)) {
    throw createError(400, 'Template height must be a number');
  }

  return {
    Name: name,
    background_url: backgroundUrl,
    Dimensions: {
      width,
      height
    },
    certificateFields: normalizeCertificateFields(payload.certificateFields)
  };
};

const listCertificateTemplates = async (adminId, lmsId) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  await getMembershipContext(adminId, lmsId);
  const templates = await findCertificateTemplatesByLMS(lmsId);

  return templates.map(serializeCertificateTemplate);
};

const getCertificateTemplate = async (adminId, lmsId, templateId) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  assertValidObjectId(templateId, 'Certificate template id');
  await getMembershipContext(adminId, lmsId);

  const template = await findCertificateTemplateById(lmsId, templateId);

  if (!template) {
    throw createError(404, 'Certificate template was not found');
  }

  return serializeCertificateTemplate(template);
};

const createCertificateTemplateForLms = async (adminId, lmsId, payload) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  await requirePermission(adminId, lmsId, 'manage_certificates');

  const templateData = buildCertificateTemplatePayload(payload);
  const template = await createCertificateTemplate({
    LMS_ID: lmsId,
    ...templateData
  });

  return serializeCertificateTemplate(template);
};

const updateCertificateTemplateForLms = async (adminId, lmsId, templateId, payload) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  assertValidObjectId(templateId, 'Certificate template id');
  await requirePermission(adminId, lmsId, 'manage_certificates');

  const existing = await findCertificateTemplateById(lmsId, templateId);

  if (!existing) {
    throw createError(404, 'Certificate template was not found');
  }

  const templateData = buildCertificateTemplatePayload(payload);
  const updated = await updateCertificateTemplate(lmsId, templateId, templateData);

  return serializeCertificateTemplate(updated);
};

const deleteCertificateTemplateForLms = async (adminId, lmsId, templateId) => {
  if (!lmsId) {
    throw createError(400, 'lmsId is required');
  }

  assertValidObjectId(templateId, 'Certificate template id');
  await requirePermission(adminId, lmsId, 'manage_certificates');

  const deleted = await deleteCertificateTemplate(lmsId, templateId);

  if (!deleted) {
    throw createError(404, 'Certificate template was not found');
  }

  return { id: deleted._id };
};

module.exports = {
  listCertificateTemplates,
  getCertificateTemplate,
  createCertificateTemplateForLms,
  updateCertificateTemplateForLms,
  deleteCertificateTemplateForLms
};
