/**
 * Renders an issued certificate as a PDF using pdf-lib.
 *
 * Draws the template's background image (if any) onto a page sized to the
 * template Dimensions, then overlays each dynamic field's text at its
 * (x, y) position with the configured size/color/alignment. Pure JS — no
 * native dependencies.
 */

const fs = require('fs');
const path = require('path');
const { PDFDocument, StandardFonts, rgb } = require('pdf-lib');
const { UPLOADS_DIR } = require('./upload');

const DEFAULT_WIDTH = 842; // A4 landscape @ 72dpi
const DEFAULT_HEIGHT = 595;

const hexToRgb = (hex) => {
  const normalized = String(hex || '').replace('#', '');
  const safe = /^[0-9a-f]{6}$/i.test(normalized) ? normalized : '111827';
  return rgb(
    parseInt(safe.slice(0, 2), 16) / 255,
    parseInt(safe.slice(2, 4), 16) / 255,
    parseInt(safe.slice(4, 6), 16) / 255
  );
};

// Field keys (normalized) that render a QR image instead of text.
const QR_FIELD_KEYS = ['qr', 'qrcode', 'verifyqr', 'verificationqr'];
const normalizeFieldKey = (key) => String(key || '').toLowerCase().replace(/[^a-z]/g, '');
const isQrField = (field) => QR_FIELD_KEYS.includes(normalizeFieldKey(field.field_key));

// Map an admin-chosen font family to the nearest pdf-lib standard font.
const pickFont = (family) => {
  const f = String(family || '').toLowerCase();
  if (f.includes('times') || f.includes('serif') || f.includes('georgia') || f.includes('lora')) {
    return StandardFonts.TimesRoman;
  }
  if (f.includes('courier') || f.includes('mono')) {
    return StandardFonts.Courier;
  }
  return StandardFonts.Helvetica;
};

// Load the background image bytes from a local /uploads path, a remote URL,
// or a data URI. Returns { bytes, kind } or null.
const loadBackgroundBytes = async (backgroundUrl) => {
  if (!backgroundUrl) {
    return null;
  }

  const url = String(backgroundUrl);
  const kind = /\.png(\?|$)/i.test(url) || url.startsWith('data:image/png') ? 'png' : 'jpg';

  try {
    if (url.startsWith('data:')) {
      const base64 = url.split(',')[1] || '';
      return { bytes: Buffer.from(base64, 'base64'), kind };
    }
    if (url.startsWith('http://') || url.startsWith('https://')) {
      const res = await fetch(url);
      if (!res.ok) {
        return null;
      }
      return { bytes: Buffer.from(await res.arrayBuffer()), kind };
    }
    // Local file served from /uploads
    const filename = path.basename(url);
    const filePath = path.join(UPLOADS_DIR, filename);
    if (fs.existsSync(filePath)) {
      return { bytes: fs.readFileSync(filePath), kind };
    }
  } catch {
    return null;
  }
  return null;
};

/**
 * @param {object} template - { background_url, Dimensions:{width,height}, certificateFields:[...] }
 * @param {object} values   - map of field_key -> string to render
 * @param {object} [images] - map of field_key -> PNG Buffer (e.g. the QR code)
 * @returns {Promise<Uint8Array>} the PDF bytes
 */
const generateCertificatePdf = async (template, values, images = {}) => {
  const width = (template.Dimensions && template.Dimensions.width) || DEFAULT_WIDTH;
  const height = (template.Dimensions && template.Dimensions.height) || DEFAULT_HEIGHT;

  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([width, height]);

  const background = await loadBackgroundBytes(template.background_url);
  if (background) {
    try {
      const image = background.kind === 'png'
        ? await pdfDoc.embedPng(background.bytes)
        : await pdfDoc.embedJpg(background.bytes);
      page.drawImage(image, { x: 0, y: 0, width, height });
    } catch {
      // Unsupported/corrupt image — render on a plain page instead.
    }
  }

  const fields = template.certificateFields || [];
  for (const field of fields) {
    // QR fields render a PNG image sized by font_size (used as the box px).
    if (isQrField(field)) {
      const qrBytes = images[field.field_key];
      if (!qrBytes) {
        continue;
      }
      try {
        const qrImage = await pdfDoc.embedPng(qrBytes);
        const box = field.font_size || 96;
        const x = field.x_position || 0;
        const y = height - (field.y_position || 0) - box;
        page.drawImage(qrImage, { x, y, width: box, height: box });
      } catch {
        // Bad QR bytes — skip rather than fail the whole render.
      }
      continue;
    }

    const text = String(values[field.field_key] ?? '');
    if (!text) {
      continue;
    }

    const size = field.font_size || 16;
    const font = await pdfDoc.embedFont(pickFont(field.font_family));
    const textWidth = font.widthOfTextAtSize(text, size);

    let x = field.x_position || 0;
    const alignment = String(field.alignment || 'left').toLowerCase();
    if (alignment === 'center') {
      x -= textWidth / 2;
    } else if (alignment === 'right') {
      x -= textWidth;
    }

    // Template y is measured from the top; pdf-lib origin is bottom-left.
    const y = height - (field.y_position || 0) - size;

    page.drawText(text, { x, y, size, font, color: hexToRgb(field.font_color) });
  }

  return pdfDoc.save();
};

module.exports = { generateCertificatePdf, isQrField };
