/**
 * Registration Field Validation Engine.
 *
 * Standalone, unit-testable module that validates student-submitted values
 * against the validation rules defined on each registration field in
 * LmsConfiguration.regestiration_settings.
 *
 * Dispatches by field_type → Number, Text, CheckBox, FileUpload.
 * Returns an array of { field, message } error objects (empty = valid).
 */

// ── Number validation rules ──

const validateNumber = (value, rules) => {
  const errors = [];
  const num = Number(value);

  if (rules.isNumber && (value === '' || value === null || value === undefined || isNaN(num))) {
    errors.push('Must be a valid number');
    return errors; // Skip further checks if not a number
  }

  if (isNaN(num) && (
    rules.GreaterThan !== undefined || rules.GreaterThanOrEqual !== undefined ||
    rules.LessThan !== undefined || rules.LessThanOrEqual !== undefined ||
    rules.EqualTo !== undefined || rules.notEqualTo !== undefined ||
    rules.Between || rules.notBetween || rules.wholeNumber
  )) {
    errors.push('Must be a valid number');
    return errors;
  }

  if (rules.wholeNumber && !Number.isInteger(num)) {
    errors.push('Must be a whole number');
  }

  if (rules.GreaterThan !== undefined && rules.GreaterThan !== null && num <= rules.GreaterThan) {
    errors.push(`Must be greater than ${rules.GreaterThan}`);
  }

  if (rules.GreaterThanOrEqual !== undefined && rules.GreaterThanOrEqual !== null && num < rules.GreaterThanOrEqual) {
    errors.push(`Must be greater than or equal to ${rules.GreaterThanOrEqual}`);
  }

  if (rules.LessThan !== undefined && rules.LessThan !== null && num >= rules.LessThan) {
    errors.push(`Must be less than ${rules.LessThan}`);
  }

  if (rules.LessThanOrEqual !== undefined && rules.LessThanOrEqual !== null && num > rules.LessThanOrEqual) {
    errors.push(`Must be less than or equal to ${rules.LessThanOrEqual}`);
  }

  if (rules.EqualTo !== undefined && rules.EqualTo !== null && num !== rules.EqualTo) {
    errors.push(`Must be equal to ${rules.EqualTo}`);
  }

  if (rules.notEqualTo !== undefined && rules.notEqualTo !== null && num === rules.notEqualTo) {
    errors.push(`Must not be equal to ${rules.notEqualTo}`);
  }

  if (rules.Between) {
    const { min, max } = rules.Between;
    if (min !== undefined && max !== undefined && (num < min || num > max)) {
      errors.push(`Must be between ${min} and ${max}`);
    }
  }

  if (rules.notBetween) {
    const { min, max } = rules.notBetween;
    if (min !== undefined && max !== undefined && num >= min && num <= max) {
      errors.push(`Must not be between ${min} and ${max}`);
    }
  }

  return errors;
};

// ── Text validation rules ──

const validateText = (value, rules) => {
  const errors = [];
  const str = String(value || '');

  if (rules.Contains && !str.includes(rules.Contains)) {
    errors.push(`Must contain "${rules.Contains}"`);
  }

  if (rules.DoesntContain && str.includes(rules.DoesntContain)) {
    errors.push(`Must not contain "${rules.DoesntContain}"`);
  }

  if (rules.Email) {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(str)) {
      errors.push('Must be a valid email address');
    }
  }

  if (rules.IsUrl) {
    const urlRegex = /^https?:\/\/.+/i;
    if (!urlRegex.test(str)) {
      errors.push('Must be a valid URL');
    }
  }

  if (rules.MaxCharacterCount !== undefined && rules.MaxCharacterCount !== null && str.length > rules.MaxCharacterCount) {
    errors.push(`Must be at most ${rules.MaxCharacterCount} characters`);
  }

  if (rules.MinCharacterCount !== undefined && rules.MinCharacterCount !== null && str.length < rules.MinCharacterCount) {
    errors.push(`Must be at least ${rules.MinCharacterCount} characters`);
  }

  if (rules.RegularExpression) {
    const re = rules.RegularExpression;

    if (re.Matches) {
      try {
        const regex = new RegExp(re.Matches);
        if (!regex.test(str)) {
          errors.push(`Must match pattern: ${re.Matches}`);
        }
      } catch {
        errors.push('Invalid regular expression pattern (Matches)');
      }
    }

    if (re.DoesntMatch) {
      try {
        const regex = new RegExp(re.DoesntMatch);
        if (regex.test(str)) {
          errors.push(`Must not match pattern: ${re.DoesntMatch}`);
        }
      } catch {
        errors.push('Invalid regular expression pattern (DoesntMatch)');
      }
    }

    if (re.Contains) {
      try {
        const regex = new RegExp(re.Contains);
        if (!regex.test(str)) {
          errors.push(`Must contain pattern: ${re.Contains}`);
        }
      } catch {
        errors.push('Invalid regular expression pattern (Contains)');
      }
    }

    if (re.DoesntContain) {
      try {
        const regex = new RegExp(re.DoesntContain);
        if (regex.test(str)) {
          errors.push(`Must not contain pattern: ${re.DoesntContain}`);
        }
      } catch {
        errors.push('Invalid regular expression pattern (DoesntContain)');
      }
    }
  }

  return errors;
};

// ── CheckBox validation rules ──

const validateCheckBox = (value, rules) => {
  const errors = [];
  const selections = Array.isArray(value) ? value : [];
  const count = selections.length;

  if (rules.selectAtLeast !== undefined && rules.selectAtLeast !== null && count < rules.selectAtLeast) {
    errors.push(`Must select at least ${rules.selectAtLeast} option(s)`);
  }

  if (rules.selectAtMost !== undefined && rules.selectAtMost !== null && count > rules.selectAtMost) {
    errors.push(`Must select at most ${rules.selectAtMost} option(s)`);
  }

  if (rules.selectExactly !== undefined && rules.selectExactly !== null && count !== rules.selectExactly) {
    errors.push(`Must select exactly ${rules.selectExactly} option(s)`);
  }

  return errors;
};

// ── FileUpload validation rules ──

// File size limits in bytes (spec FR-01)
const FILE_SIZE_LIMITS = {
  '1MB': 1 * 1024 * 1024,
  '10MB': 10 * 1024 * 1024,
  '100MB': 100 * 1024 * 1024,
  '1GB': 1 * 1024 * 1024 * 1024,
  '10GB': 10 * 1024 * 1024 * 1024
};

// Max number of files (spec FR-01)
const VALID_MAX_FILES = [1, 5, 10];

const validateFileUpload = (value, rules, fieldConfig) => {
  const errors = [];
  const files = Array.isArray(value) ? value : (value ? [value] : []);

  // maxFiles / maxFileSize live in the field's `validation` object (where the
  // admin builder stores them); fall back to the field config for back-compat.
  const maxFiles = rules.maxFiles || (fieldConfig && fieldConfig.maxFiles);
  const maxFileSize = rules.maxFileSize || (fieldConfig && fieldConfig.maxFileSize);

  // Enforce Max Number of Files
  if (maxFiles && VALID_MAX_FILES.includes(maxFiles) && files.length > maxFiles) {
    errors.push(`Maximum ${maxFiles} file(s) allowed`);
  }

  // Enforce Max File Size
  if (maxFileSize && FILE_SIZE_LIMITS[maxFileSize]) {
    const limitBytes = FILE_SIZE_LIMITS[maxFileSize];
    for (const file of files) {
      if (file.size && file.size > limitBytes) {
        errors.push(`File "${file.name || 'unknown'}" exceeds ${maxFileSize} size limit`);
      }
    }
  }

  // AllowedFileTypes
  if (rules.AllowedFileTypes && rules.AllowedFileTypes.length > 0) {
    const allowedTypes = rules.AllowedFileTypes.map((t) => t.toLowerCase());

    for (const file of files) {
      const fileName = file.name || file.originalname || '';
      const ext = fileName.split('.').pop().toLowerCase();
      const mimeType = (file.mimetype || file.type || '').toLowerCase();

      let allowed = false;

      for (const type of allowedTypes) {
        if (type === 'pdf') {
          allowed = allowed || ext === 'pdf' || mimeType === 'application/pdf';
        } else if (type === 'image') {
          allowed = allowed || mimeType.startsWith('image/') ||
            ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'bmp'].includes(ext);
        } else {
          // Direct extension match
          allowed = allowed || ext === type;
        }
      }

      if (!allowed) {
        errors.push(`File "${fileName}" type is not allowed. Allowed: ${allowedTypes.join(', ')}`);
      }
    }
  }

  return errors;
};

// ── Main dispatcher ──

/**
 * Validate a single field value against its field definition.
 *
 * @param {*} value - The submitted value.
 * @param {object} fieldDef - The registration field definition from regestiration_settings.
 * @returns {string[]} Array of error messages (empty = valid).
 */
const validateField = (value, fieldDef) => {
  const rules = fieldDef.validation;

  if (!rules) {
    return []; // No validation rules defined
  }

  // Convert Mongoose sub-document to plain object if needed
  const plainRules = typeof rules.toObject === 'function' ? rules.toObject() : rules;

  const fieldType = (fieldDef.field_type || '').toLowerCase();

  switch (fieldType) {
    case 'number':
      return validateNumber(value, plainRules);
    case 'text':
    case 'textarea':
    case 'email':
    case 'url':
      return validateText(value, plainRules);
    case 'checkbox':
      return validateCheckBox(value, plainRules);
    case 'fileupload':
    case 'file_upload':
    case 'file':
      return validateFileUpload(value, plainRules, fieldDef);
    default:
      // For unknown field types, run text validation as fallback
      return validateText(String(value || ''), plainRules);
  }
};

/**
 * Validate a full submission against a set of registration field definitions.
 *
 * @param {object} submission - Map of unique_key → value.
 * @param {Array} fieldDefs - Array of registration field definitions (from regestiration_settings).
 * @param {object} [options] - { partial: true } to skip required checks (for profile update).
 * @returns {{ valid: boolean, errors: Array<{ field: string, messages: string[] }> }}
 */
const validateSubmission = (submission, fieldDefs, options = {}) => {
  const allErrors = [];
  const data = submission || {};
  const partial = options.partial || false;

  for (const field of fieldDefs) {
    if (!field.Active) {
      continue; // Skip inactive fields
    }

    const key = field.unique_key;
    const value = data[key];
    const isProvided = value !== undefined && value !== null && value !== '';

    // Required check (skip for partial/profile updates if field not submitted)
    if (!partial && field.Required && !isProvided) {
      allErrors.push({ field: key, messages: [`${field.field_name || key} is required`] });
      continue;
    }

    // Only validate if a value is provided
    if (isProvided) {
      const messages = validateField(value, field);
      if (messages.length > 0) {
        allErrors.push({ field: key, messages });
      }
    }
  }

  return {
    valid: allErrors.length === 0,
    errors: allErrors
  };
};

module.exports = {
  validateField,
  validateSubmission,
  validateNumber,
  validateText,
  validateCheckBox,
  validateFileUpload,
  FILE_SIZE_LIMITS,
  VALID_MAX_FILES
};
