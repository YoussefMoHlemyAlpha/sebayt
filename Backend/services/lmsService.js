const createError = require('http-errors');
const { findAdminById, addMembership } = require('../models/admin');
const {
  createLmsConfiguration,
  findLmsConfigurationByDomain,
  findLmsConfigurationsByIds,
  findLmsConfigurationById,
  updateLmsConfigurationById
} = require('../models/lmsConfiguration');
const { findRoleById } = require('../models/lmsRole');
const { requirePermission } = require('./accessService');
const {
  WEBSITE_SECTION_IDS,
  getDefaultWebsiteConfiguration
} = require('../config/websiteDefaults');
const {
  serializeLmsWithMembership,
  normalizeSubdomain,
  isValidSubdomain,
  RESERVED_SUBDOMAINS
} = require('./adminService');
const { isCommerceEnabled } = require('../utils/commerce');

// Returns every LMS the admin has a membership in, each augmented with the
// admin's account type, role, and effective permissions. Source of truth for
// the sidebar LMS switcher.
const listAdminLms = async (adminId) => {
  const admin = await findAdminById(adminId);

  if (!admin) {
    throw createError(401, 'Admin account was not found');
  }

  const memberships = admin.Membership || [];
  const lmsIds = memberships.map((membership) => membership.LMS_ID);
  const lmsConfigurations = await findLmsConfigurationsByIds(lmsIds);

  const lmsById = new Map(
    lmsConfigurations.map((lms) => [String(lms.LMS_ID || lms._id), lms])
  );

  const result = [];

  for (const membership of memberships) {
    const lms = lmsById.get(String(membership.LMS_ID));

    if (!lms) {
      continue;
    }

    const role = membership.Role_ID ? await findRoleById(membership.Role_ID) : null;
    result.push(serializeLmsWithMembership(lms, membership, role));
  }

  return result;
};

// Creates a brand new LMS for an existing admin and assigns them as owner
// (full access). Mirrors the owner-on-create behavior of signup.
const createLmsForAdmin = async (adminId, lmsData) => {
  const admin = await findAdminById(adminId);

  if (!admin) {
    throw createError(401, 'Admin account was not found');
  }

  const data = lmsData || {};

  if (!data.name || !data.domain) {
    throw createError(400, 'LMS name and subdomain are required');
  }

  const domain = normalizeSubdomain(data.domain);

  if (!isValidSubdomain(domain)) {
    throw createError(400, 'Subdomain must be 3–63 characters: lowercase letters, numbers, and hyphens (not at the ends)');
  }

  if (RESERVED_SUBDOMAINS.has(domain)) {
    throw createError(409, 'This subdomain is reserved, please choose another');
  }

  const existingLms = await findLmsConfigurationByDomain(domain);

  if (existingLms) {
    throw createError(409, 'This subdomain is already taken');
  }

  const lms = await createLmsConfiguration({
    LMS_Name: data.name,
    subdomain: domain,
    Currency: data.currency || 'USD',
    Logo: data.logo || '',
    Meta_Data: {
      academyType: data.academyType || 'online-academy',
      createdFrom: 'dashboard',
      website: getDefaultWebsiteConfiguration(data.name)
    },
    regestiration_settings: []
  });

  const membership = { LMS_ID: lms.LMS_ID, Account_type: 'owner' };
  await addMembership(adminId, membership);

  return serializeLmsWithMembership(lms, membership, null);
};

const ALLOWED_LAYOUTS = new Set([
  'modern-academy',
  'course-marketplace',
  'premium-instructor',
  'corporate-training'
]);
const ALLOWED_MODES = new Set(['light', 'dark', 'auto']);
const ALLOWED_HEADING_FONTS = new Set(['outfit', 'manrope', 'playfair']);
const ALLOWED_BODY_FONTS = new Set(['inter', 'system', 'lora']);
const ALLOWED_BUTTON_STYLES = new Set(['rounded', 'pill', 'square']);
const ALLOWED_CARD_STYLES = new Set(['soft', 'outlined', 'flat']);
const HEX_COLOR = /^#[0-9a-f]{6}$/i;

const cleanText = (value, fallback, maxLength) => {
  const text = String(value ?? fallback ?? '').trim();
  return text.slice(0, maxLength);
};

// Sanitize a repeatable list of content rows (benefits, testimonials). Each row
// is whitelisted to known string fields, trimmed/capped, and dropped if its
// required field is empty. Returns at most `maxItems` rows.
const cleanList = (value, { fields, requiredField, maxItems, fallback = [] }) => {
  // Key absent (never configured) → seed with defaults. An explicit array
  // (even empty, i.e. admin cleared every row) is respected as-is.
  if (value === undefined || value === null) {
    return fallback;
  }
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((row) => {
      if (!row || typeof row !== 'object') {
        return null;
      }
      const cleaned = {};
      fields.forEach(({ key, maxLength }) => {
        cleaned[key] = cleanText(row[key], '', maxLength);
      });
      return cleaned;
    })
    .filter((row) => row && row[requiredField])
    .slice(0, maxItems);
};

const normalizeWebsiteConfiguration = (payload, lmsName) => {
  const defaults = getDefaultWebsiteConfiguration(lmsName);
  const website = payload || {};
  const theme = website.theme || {};
  const content = website.content || {};
  const requestedSections = Array.isArray(website.sections) ? website.sections : [];
  const sectionMap = new Map(
    requestedSections
      .filter((section) => section && WEBSITE_SECTION_IDS.includes(section.id))
      .map((section) => [section.id, section.enabled !== false])
  );
  const orderedIds = [
    ...requestedSections.map((section) => section && section.id),
    ...WEBSITE_SECTION_IDS
  ].filter((id, index, ids) => WEBSITE_SECTION_IDS.includes(id) && ids.indexOf(id) === index);

  return {
    version: 1,
    layout: ALLOWED_LAYOUTS.has(website.layout) ? website.layout : defaults.layout,
    theme: {
      primaryColor: HEX_COLOR.test(theme.primaryColor || '')
        ? theme.primaryColor.toUpperCase()
        : defaults.theme.primaryColor,
      accentColor: HEX_COLOR.test(theme.accentColor || '')
        ? theme.accentColor.toUpperCase()
        : defaults.theme.accentColor,
      backgroundMode: ALLOWED_MODES.has(theme.backgroundMode)
        ? theme.backgroundMode
        : defaults.theme.backgroundMode,
      headingFont: ALLOWED_HEADING_FONTS.has(theme.headingFont)
        ? theme.headingFont
        : defaults.theme.headingFont,
      bodyFont: ALLOWED_BODY_FONTS.has(theme.bodyFont)
        ? theme.bodyFont
        : defaults.theme.bodyFont,
      buttonStyle: ALLOWED_BUTTON_STYLES.has(theme.buttonStyle)
        ? theme.buttonStyle
        : defaults.theme.buttonStyle,
      cardStyle: ALLOWED_CARD_STYLES.has(theme.cardStyle)
        ? theme.cardStyle
        : defaults.theme.cardStyle
    },
    content: {
      announcement: cleanText(content.announcement, defaults.content.announcement, 120),
      heroEyebrow: cleanText(content.heroEyebrow, defaults.content.heroEyebrow, 80),
      heroTitle: cleanText(content.heroTitle, defaults.content.heroTitle, 140),
      heroDescription: cleanText(
        content.heroDescription,
        defaults.content.heroDescription,
        360
      ),
      primaryCtaLabel: cleanText(
        content.primaryCtaLabel,
        defaults.content.primaryCtaLabel,
        40
      ),
      secondaryCtaLabel: cleanText(
        content.secondaryCtaLabel,
        defaults.content.secondaryCtaLabel,
        40
      ),
      heroImage: cleanText(content.heroImage, '', 2000),
      favicon: cleanText(content.favicon, '', 2000),
      categoriesEyebrow: cleanText(
        content.categoriesEyebrow,
        defaults.content.categoriesEyebrow,
        80
      ),
      categoriesTitle: cleanText(
        content.categoriesTitle,
        defaults.content.categoriesTitle,
        120
      ),
      coursesEyebrow: cleanText(
        content.coursesEyebrow,
        defaults.content.coursesEyebrow,
        80
      ),
      coursesTitle: cleanText(content.coursesTitle, defaults.content.coursesTitle, 120),
      platformPlansEyebrow: cleanText(
        content.platformPlansEyebrow,
        defaults.content.platformPlansEyebrow,
        80
      ),
      platformPlansTitle: cleanText(
        content.platformPlansTitle,
        defaults.content.platformPlansTitle,
        120
      ),
      categoryPlansEyebrow: cleanText(
        content.categoryPlansEyebrow,
        defaults.content.categoryPlansEyebrow,
        80
      ),
      categoryPlansTitle: cleanText(
        content.categoryPlansTitle,
        defaults.content.categoryPlansTitle,
        120
      ),
      bundlesEyebrow: cleanText(content.bundlesEyebrow, defaults.content.bundlesEyebrow, 80),
      bundlesTitle: cleanText(content.bundlesTitle, defaults.content.bundlesTitle, 120),
      benefitsEyebrow: cleanText(
        content.benefitsEyebrow,
        defaults.content.benefitsEyebrow,
        80
      ),
      benefitsTitle: cleanText(
        content.benefitsTitle,
        defaults.content.benefitsTitle,
        120
      ),
      benefitsDescription: cleanText(
        content.benefitsDescription,
        defaults.content.benefitsDescription,
        240
      ),
      benefits: cleanList(content.benefits, {
        fields: [
          { key: 'title', maxLength: 80 },
          { key: 'description', maxLength: 240 }
        ],
        requiredField: 'title',
        maxItems: 8,
        fallback: defaults.content.benefits
      }),
      instructorsEyebrow: cleanText(
        content.instructorsEyebrow,
        defaults.content.instructorsEyebrow,
        80
      ),
      instructorsTitle: cleanText(
        content.instructorsTitle,
        defaults.content.instructorsTitle,
        120
      ),
      testimonialsEyebrow: cleanText(
        content.testimonialsEyebrow,
        defaults.content.testimonialsEyebrow,
        80
      ),
      testimonialsTitle: cleanText(
        content.testimonialsTitle,
        defaults.content.testimonialsTitle,
        120
      ),
      testimonials: cleanList(content.testimonials, {
        fields: [
          { key: 'quote', maxLength: 400 },
          { key: 'author', maxLength: 80 },
          { key: 'role', maxLength: 80 }
        ],
        requiredField: 'quote',
        maxItems: 12,
        fallback: defaults.content.testimonials
      }),
      ctaEyebrow: cleanText(content.ctaEyebrow, defaults.content.ctaEyebrow, 80),
      ctaTitle: cleanText(content.ctaTitle, defaults.content.ctaTitle, 120),
      ctaDescription: cleanText(
        content.ctaDescription,
        defaults.content.ctaDescription,
        240
      ),
      footerTagline: cleanText(
        content.footerTagline,
        defaults.content.footerTagline,
        160
      )
    },
    sections: orderedIds.map((id) => ({
      id,
      enabled: sectionMap.has(id) ? sectionMap.get(id) : true
    }))
  };
};

const getWebsiteConfiguration = async (adminId, lmsId) => {
  await requirePermission(adminId, lmsId, 'manage_settings');
  const lms = await findLmsConfigurationById(lmsId);

  if (!lms) {
    throw createError(404, 'LMS was not found');
  }

  return {
    logo: lms.Logo || '',
    website: normalizeWebsiteConfiguration(
      lms.Meta_Data && lms.Meta_Data.website,
      lms.LMS_Name
    )
  };
};

const updateWebsiteConfiguration = async (adminId, lmsId, payload) => {
  await requirePermission(adminId, lmsId, 'manage_settings');
  const lms = await findLmsConfigurationById(lmsId);

  if (!lms) {
    throw createError(404, 'LMS was not found');
  }

  const website = normalizeWebsiteConfiguration(payload && payload.website, lms.LMS_Name);
  const metadata = {
    ...(lms.Meta_Data || {}),
    website
  };
  const updated = await updateLmsConfigurationById(lmsId, {
    Meta_Data: metadata,
    Logo: cleanText(payload && payload.logo, lms.Logo || '', 2000)
  });

  return {
    logo: updated.Logo || '',
    website: updated.Meta_Data.website
  };
};

// ── Registration settings (the dynamic student sign-up form definition) ──

const ALLOWED_FIELD_TYPES = new Set(['text', 'number', 'checkbox', 'fileupload']);

// Identity is guaranteed by the `student` schema (email/phone + password + name)
// and must never be redefined as a custom field — that would collide with login
// and reset (Decision 34). Custom field keys may not use these reserved keys.
const RESERVED_FIELD_KEYS = new Set(['email', 'phone', 'phone_number', 'password', 'name']);

// The fixed, always-collected system identity fields, shown locked at the top of
// the admin registration editor (Decision 34). Not stored in regestiration_settings.
const SYSTEM_REGISTRATION_FIELDS = [
  { unique_key: 'name', field_name: 'Full name', field_type: 'text', Required: false, system: true },
  { unique_key: 'email', field_name: 'Email', field_type: 'text', Required: true, system: true },
  { unique_key: 'phone_number', field_name: 'Phone', field_type: 'text', Required: false, system: true },
  { unique_key: 'password', field_name: 'Password', field_type: 'text', Required: true, system: true }
];

const getSystemRegistrationFields = () => SYSTEM_REGISTRATION_FIELDS;

const slugifyKey = (value) =>
  String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

// Sanitize and validate the admin-provided registration field definitions so
// they match the shape the validator and storefront expect. Throws 400 on
// structural problems (bad type, missing/duplicate unique_key).
const normalizeRegistrationSettings = (rawFields) => {
  const fields = Array.isArray(rawFields) ? rawFields : [];
  const seenKeys = new Set();

  return fields.map((field, index) => {
    const fieldType = String((field && field.field_type) || '').toLowerCase();

    if (!ALLOWED_FIELD_TYPES.has(fieldType)) {
      throw createError(400, `Field ${index + 1}: unsupported field type "${fieldType}"`);
    }

    const fieldName = String((field && field.field_name) || '').trim();

    if (!fieldName) {
      throw createError(400, `Field ${index + 1}: a field name is required`);
    }

    const uniqueKey = slugifyKey((field && field.unique_key) || fieldName);

    if (!uniqueKey) {
      throw createError(400, `Field "${fieldName}": a valid unique key is required`);
    }

    if (RESERVED_FIELD_KEYS.has(uniqueKey)) {
      throw createError(
        400,
        `Field "${fieldName}": "${uniqueKey}" is a built-in identity field and is always collected — choose a different name`
      );
    }

    if (seenKeys.has(uniqueKey)) {
      throw createError(400, `Duplicate field key "${uniqueKey}" — keys must be unique`);
    }
    seenKeys.add(uniqueKey);

    const multiFields = Array.isArray(field && field.multi_fields)
      ? field.multi_fields.map((option) => String(option || '').trim()).filter(Boolean)
      : [];

    if (fieldType === 'checkbox' && multiFields.length === 0) {
      throw createError(400, `Field "${fieldName}": checkbox fields need at least one option`);
    }

    return {
      field_name: fieldName,
      field_type: fieldType,
      multi_fields: multiFields,
      Required: Boolean(field && field.Required),
      Active: field && field.Active !== undefined ? Boolean(field.Active) : true,
      Description: String((field && field.Description) || '').trim().slice(0, 280),
      unique_key: uniqueKey,
      validation: (field && field.validation && typeof field.validation === 'object')
        ? field.validation
        : {}
    };
  });
};

// ── Base currency (single per-tenant currency, Decision 39) ──

// Common ISO 4217 currencies offered in the admin selector. All plans are
// priced and charged in the tenant's single base currency — no conversion.
const SUPPORTED_CURRENCIES = [
  { code: 'USD', label: 'US Dollar' },
  { code: 'EUR', label: 'Euro' },
  { code: 'GBP', label: 'British Pound' },
  { code: 'EGP', label: 'Egyptian Pound' },
  { code: 'SAR', label: 'Saudi Riyal' },
  { code: 'AED', label: 'UAE Dirham' },
  { code: 'CAD', label: 'Canadian Dollar' },
  { code: 'AUD', label: 'Australian Dollar' },
  { code: 'INR', label: 'Indian Rupee' },
  { code: 'NGN', label: 'Nigerian Naira' },
  { code: 'KES', label: 'Kenyan Shilling' },
  { code: 'ZAR', label: 'South African Rand' },
  { code: 'JPY', label: 'Japanese Yen' },
  { code: 'BRL', label: 'Brazilian Real' }
];
const SUPPORTED_CURRENCY_CODES = new Set(SUPPORTED_CURRENCIES.map((c) => c.code));

const getCurrencySettings = async (adminId, lmsId) => {
  await requirePermission(adminId, lmsId, 'manage_payments');
  const lms = await findLmsConfigurationById(lmsId);

  if (!lms) {
    throw createError(404, 'LMS was not found');
  }

  return { currency: lms.Currency || 'USD', supported: SUPPORTED_CURRENCIES };
};

const updateCurrencySettings = async (adminId, lmsId, payload) => {
  await requirePermission(adminId, lmsId, 'manage_payments');
  const lms = await findLmsConfigurationById(lmsId);

  if (!lms) {
    throw createError(404, 'LMS was not found');
  }

  const currency = String((payload && payload.currency) || '').trim().toUpperCase();
  if (!SUPPORTED_CURRENCY_CODES.has(currency)) {
    throw createError(400, 'Unsupported currency');
  }

  const updated = await updateLmsConfigurationById(lmsId, { Currency: currency });
  return { currency: updated.Currency, supported: SUPPORTED_CURRENCIES };
};

// ── Commerce settings (per-tenant buying capability, Decision 1) ──

const getCommerceSettings = async (adminId, lmsId) => {
  await requirePermission(adminId, lmsId, 'manage_settings');
  const lms = await findLmsConfigurationById(lmsId);

  if (!lms) {
    throw createError(404, 'LMS was not found');
  }

  return { enabled: isCommerceEnabled(lms) };
};

const updateCommerceSettings = async (adminId, lmsId, payload) => {
  await requirePermission(adminId, lmsId, 'manage_settings');
  const lms = await findLmsConfigurationById(lmsId);

  if (!lms) {
    throw createError(404, 'LMS was not found');
  }

  const enabled = Boolean(payload && payload.enabled);
  const metadata = {
    ...(lms.Meta_Data || {}),
    commerce: {
      ...((lms.Meta_Data && lms.Meta_Data.commerce) || {}),
      enabled
    }
  };

  const updated = await updateLmsConfigurationById(lmsId, { Meta_Data: metadata });
  return { enabled: isCommerceEnabled(updated) };
};

const getRegistrationSettings = async (adminId, lmsId) => {
  await requirePermission(adminId, lmsId, 'manage_settings');
  const lms = await findLmsConfigurationById(lmsId);

  if (!lms) {
    throw createError(404, 'LMS was not found');
  }

  return { systemFields: getSystemRegistrationFields(), fields: lms.regestiration_settings || [] };
};

const updateRegistrationSettings = async (adminId, lmsId, payload) => {
  await requirePermission(adminId, lmsId, 'manage_settings');
  const lms = await findLmsConfigurationById(lmsId);

  if (!lms) {
    throw createError(404, 'LMS was not found');
  }

  const fields = normalizeRegistrationSettings(payload && payload.fields);
  const updated = await updateLmsConfigurationById(lmsId, {
    regestiration_settings: fields
  });

  return { fields: updated.regestiration_settings || [] };
};

module.exports = {
  listAdminLms,
  createLmsForAdmin,
  getWebsiteConfiguration,
  updateWebsiteConfiguration,
  getCommerceSettings,
  updateCommerceSettings,
  getRegistrationSettings,
  updateRegistrationSettings,
  getSystemRegistrationFields,
  normalizeRegistrationSettings,
  getCurrencySettings,
  updateCurrencySettings
};
