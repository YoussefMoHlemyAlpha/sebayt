/**
 * Generates a public, non-sequential certificate serial (Decision 28).
 *
 * The serial is printed on the PDF and used as the public verification token,
 * so it must be hard to guess. Uses crypto random bytes encoded as Crockford
 * base32, grouped for readability, e.g. `CERT-4Q7K-9XA2-MN3P`.
 */

const crypto = require('crypto');

const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // Crockford base32 (no I/L/O/U)

const randomGroup = (length) => {
  const bytes = crypto.randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += ALPHABET[bytes[i] % ALPHABET.length];
  }
  return out;
};

const generateSerial = () =>
  `CERT-${randomGroup(4)}-${randomGroup(4)}-${randomGroup(4)}`;

module.exports = { generateSerial };
