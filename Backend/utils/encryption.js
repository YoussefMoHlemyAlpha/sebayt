const crypto = require('crypto');

// AES-256-GCM encryption for payment gateway credentials at rest.
// Key must be a 32-byte hex string (64 hex chars) stored in CREDENTIAL_ENCRYPTION_KEY env var.

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 16;
const AUTH_TAG_LENGTH = 16;

const getKey = () => {
  const hexKey = process.env.CREDENTIAL_ENCRYPTION_KEY;

  if (!hexKey || hexKey.length !== 64) {
    throw new Error(
      'CREDENTIAL_ENCRYPTION_KEY must be a 64-character hex string (32 bytes). ' +
      'Generate one with: node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))"'
    );
  }

  return Buffer.from(hexKey, 'hex');
};

/**
 * Encrypt a plain JS object to a storable envelope { iv, authTag, data }.
 * All fields are base64-encoded strings.
 */
const encrypt = (plainObject) => {
  const key = getKey();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

  const json = JSON.stringify(plainObject);
  let encrypted = cipher.update(json, 'utf8', 'base64');
  encrypted += cipher.final('base64');

  return {
    iv: iv.toString('base64'),
    authTag: cipher.getAuthTag().toString('base64'),
    data: encrypted
  };
};

/**
 * Decrypt a stored envelope back to a plain JS object.
 */
const decrypt = (encryptedObject) => {
  const key = getKey();
  const iv = Buffer.from(encryptedObject.iv, 'base64');
  const authTag = Buffer.from(encryptedObject.authTag, 'base64');
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);

  let decrypted = decipher.update(encryptedObject.data, 'base64', 'utf8');
  decrypted += decipher.final('utf8');

  return JSON.parse(decrypted);
};

/**
 * Mask all string values in a credentials object, showing only the last 4 characters.
 * Non-string values are replaced with '••••'.
 */
const maskCredentials = (plainObject) => {
  if (!plainObject || typeof plainObject !== 'object') {
    return {};
  }

  const masked = {};

  for (const [key, value] of Object.entries(plainObject)) {
    if (typeof value === 'string' && value.length > 4) {
      masked[key] = '••••' + value.slice(-4);
    } else if (typeof value === 'string') {
      masked[key] = '••••';
    } else {
      masked[key] = '••••';
    }
  }

  return masked;
};

module.exports = { encrypt, decrypt, maskCredentials };
