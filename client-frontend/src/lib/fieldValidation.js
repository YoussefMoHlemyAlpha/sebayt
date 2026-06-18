/**
 * Client-side mirror of the backend registration-field validator
 * (Backend/utils/registrationValidator.js). Gives students instant, meaningful
 * feedback that matches the admin's configured rules. The backend remains the
 * source of truth — this only improves UX before submit.
 *
 * `field` is the storefront-shaped registration field:
 *   { fieldName, fieldType, multiFields, required, description, uniqueKey, validation }
 */

const FILE_SIZE_LIMITS = {
  '1MB': 1 * 1024 * 1024,
  '10MB': 10 * 1024 * 1024,
  '100MB': 100 * 1024 * 1024,
  '1GB': 1024 * 1024 * 1024,
  '10GB': 10 * 1024 * 1024 * 1024
};

const isEmpty = (value) =>
  value === undefined ||
  value === null ||
  value === '' ||
  (Array.isArray(value) && value.length === 0);

const validateNumber = (value, rules) => {
  const errors = [];
  const number = Number(value);

  if (Number.isNaN(number)) {
    return ['Must be a number'];
  }

  if (rules.wholeNumber && !Number.isInteger(number)) {
    errors.push('Must be a whole number');
  }
  if (rules.GreaterThan !== undefined && !(number > rules.GreaterThan)) {
    errors.push(`Must be greater than ${rules.GreaterThan}`);
  }
  if (rules.GreaterThanOrEqual !== undefined && !(number >= rules.GreaterThanOrEqual)) {
    errors.push(`Must be at least ${rules.GreaterThanOrEqual}`);
  }
  if (rules.LessThan !== undefined && !(number < rules.LessThan)) {
    errors.push(`Must be less than ${rules.LessThan}`);
  }
  if (rules.LessThanOrEqual !== undefined && !(number <= rules.LessThanOrEqual)) {
    errors.push(`Must be at most ${rules.LessThanOrEqual}`);
  }
  if (rules.EqualTo !== undefined && number !== rules.EqualTo) {
    errors.push(`Must equal ${rules.EqualTo}`);
  }
  if (rules.notEqualTo !== undefined && number === rules.notEqualTo) {
    errors.push(`Must not equal ${rules.notEqualTo}`);
  }
  if (rules.Between && (number < rules.Between.min || number > rules.Between.max)) {
    errors.push(`Must be between ${rules.Between.min} and ${rules.Between.max}`);
  }
  if (
    rules.notBetween &&
    number >= rules.notBetween.min &&
    number <= rules.notBetween.max
  ) {
    errors.push(`Must not be between ${rules.notBetween.min} and ${rules.notBetween.max}`);
  }

  return errors;
};

const validateText = (value, rules) => {
  const errors = [];
  const text = String(value);

  if (rules.Contains && !text.includes(rules.Contains)) {
    errors.push(`Must contain "${rules.Contains}"`);
  }
  if (rules.DoesntContain && text.includes(rules.DoesntContain)) {
    errors.push(`Must not contain "${rules.DoesntContain}"`);
  }
  if (rules.Email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)) {
    errors.push('Must be a valid email address');
  }
  if (rules.IsUrl && !/^https?:\/\/.+/i.test(text)) {
    errors.push('Must be a valid URL (http:// or https://)');
  }
  if (rules.MaxCharacterCount !== undefined && text.length > rules.MaxCharacterCount) {
    errors.push(`Must be at most ${rules.MaxCharacterCount} characters`);
  }
  if (rules.MinCharacterCount !== undefined && text.length < rules.MinCharacterCount) {
    errors.push(`Must be at least ${rules.MinCharacterCount} characters`);
  }

  const re = rules.RegularExpression;
  if (re) {
    try {
      if (re.Matches && !new RegExp(re.Matches).test(text)) {
        errors.push('Invalid format');
      }
      if (re.DoesntMatch && new RegExp(re.DoesntMatch).test(text)) {
        errors.push('Invalid format');
      }
      if (re.Contains && !new RegExp(re.Contains).test(text)) {
        errors.push('Invalid format');
      }
      if (re.DoesntContain && new RegExp(re.DoesntContain).test(text)) {
        errors.push('Invalid format');
      }
    } catch {
      // Ignore malformed admin regex on the client; backend will still check.
    }
  }

  return errors;
};

const validateCheckbox = (value, rules) => {
  const errors = [];
  const count = Array.isArray(value) ? value.length : 0;

  if (rules.selectAtLeast !== undefined && count < rules.selectAtLeast) {
    errors.push(`Select at least ${rules.selectAtLeast}`);
  }
  if (rules.selectAtMost !== undefined && count > rules.selectAtMost) {
    errors.push(`Select at most ${rules.selectAtMost}`);
  }
  if (rules.selectExactly !== undefined && count !== rules.selectExactly) {
    errors.push(`Select exactly ${rules.selectExactly}`);
  }

  return errors;
};

const validateFiles = (value, rules) => {
  const errors = [];
  const files = Array.isArray(value) ? value : value ? [value] : [];

  const maxFiles = rules.maxFiles;
  if (maxFiles && files.length > maxFiles) {
    errors.push(`Maximum ${maxFiles} file(s) allowed`);
  }

  const limit = rules.maxFileSize && FILE_SIZE_LIMITS[rules.maxFileSize];
  if (limit) {
    files.forEach((file) => {
      if (file.size && file.size > limit) {
        errors.push(`"${file.name || 'file'}" exceeds the ${rules.maxFileSize} limit`);
      }
    });
  }

  if (Array.isArray(rules.AllowedFileTypes) && rules.AllowedFileTypes.length > 0) {
    const allowed = rules.AllowedFileTypes.map((type) => type.toLowerCase());
    files.forEach((file) => {
      const name = file.name || '';
      const ext = name.split('.').pop().toLowerCase();
      const mime = (file.mimetype || file.type || '').toLowerCase();
      const ok = allowed.some((type) => {
        if (type === 'pdf') {
          return ext === 'pdf' || mime === 'application/pdf';
        }
        if (type === 'image') {
          return mime.startsWith('image/') ||
            ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'bmp'].includes(ext);
        }
        return ext === type;
      });
      if (!ok) {
        errors.push(`"${name}" type not allowed (allowed: ${allowed.join(', ')})`);
      }
    });
  }

  return errors;
};

// Validate a single field value, returning an array of error messages.
export const validateFieldValue = (value, field) => {
  if (isEmpty(value)) {
    return field.required ? [`${field.fieldName} is required`] : [];
  }

  const rules = field.validation || {};

  switch ((field.fieldType || '').toLowerCase()) {
    case 'number':
      return validateNumber(value, rules);
    case 'checkbox':
      return validateCheckbox(value, rules);
    case 'fileupload':
    case 'file':
      return validateFiles(value, rules);
    case 'text':
    default:
      return validateText(value, rules);
  }
};
