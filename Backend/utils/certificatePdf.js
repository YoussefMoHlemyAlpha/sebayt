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
const fontkit = require('@pdf-lib/fontkit');
const { PDFDocument, StandardFonts, rgb } = require('pdf-lib');
const sharp = require('sharp');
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

const CUSTOM_FONT_PACKAGES = {
  Inter: { packageName: '@fontsource/inter', subset: 'latin' },
  Montserrat: { packageName: '@fontsource/montserrat', subset: 'latin' },
  Lora: { packageName: '@fontsource/lora', subset: 'latin' },
  'Playfair Display': { packageName: '@fontsource/playfair-display', subset: 'latin' },
  'Great Vibes': {
    packageName: '@fontsource/great-vibes',
    subset: 'latin',
    fixedWeight: 400,
    normalOnly: true
  },
  'Noto Sans Arabic': {
    packageName: '@fontsource/noto-sans-arabic',
    subset: 'arabic',
    normalOnly: true
  },
  'Noto Naskh Arabic': {
    packageName: '@fontsource/noto-naskh-arabic',
    subset: 'arabic',
    normalOnly: true
  }
};

const resolveWeight = (weight) => {
  const numeric = Number(weight) || 400;
  if (numeric >= 700) {
    return 700;
  }
  if (numeric >= 550) {
    return 600;
  }
  return 400;
};

const pickStandardFont = (family, weight, style) => {
  const normalized = String(family || '').toLowerCase();
  const bold = Number(weight) >= 600;
  const italic = style === 'italic';

  if (normalized.includes('times') || normalized.includes('serif')) {
    if (bold && italic) return StandardFonts.TimesRomanBoldItalic;
    if (bold) return StandardFonts.TimesRomanBold;
    if (italic) return StandardFonts.TimesRomanItalic;
    return StandardFonts.TimesRoman;
  }
  if (normalized.includes('courier') || normalized.includes('mono')) {
    if (bold && italic) return StandardFonts.CourierBoldOblique;
    if (bold) return StandardFonts.CourierBold;
    if (italic) return StandardFonts.CourierOblique;
    return StandardFonts.Courier;
  }
  if (bold && italic) return StandardFonts.HelveticaBoldOblique;
  if (bold) return StandardFonts.HelveticaBold;
  if (italic) return StandardFonts.HelveticaOblique;
  return StandardFonts.Helvetica;
};

const embedFieldFont = async (pdfDoc, field, cache) => {
  const family = field.font_family || 'Inter';
  const customFont = CUSTOM_FONT_PACKAGES[family];
  const requestedStyle = field.font_style === 'italic' ? 'italic' : 'normal';
  const style = customFont?.normalOnly ? 'normal' : requestedStyle;
  const weight = customFont?.fixedWeight || resolveWeight(field.font_weight);
  const cacheKey = `${family}-${weight}-${style}`;

  if (cache.has(cacheKey)) {
    return cache.get(cacheKey);
  }

  let font;
  if (customFont) {
    const file =
      `${family.toLowerCase().replaceAll(' ', '-')}-${customFont.subset}-${weight}-${style}.woff`;
    const fontPath = require.resolve(`${customFont.packageName}/files/${file}`);
    font = await pdfDoc.embedFont(fs.readFileSync(fontPath), { subset: true });
  } else {
    font = await pdfDoc.embedFont(pickStandardFont(family, weight, style));
  }
  cache.set(cacheKey, font);
  return font;
};

const transformText = (text, transform) => {
  if (transform === 'uppercase') return text.toUpperCase();
  if (transform === 'lowercase') return text.toLowerCase();
  if (transform === 'capitalize') {
    return text.replace(/\b\w/g, (character) => character.toUpperCase());
  }
  return text;
};

const measureText = (font, text, size, letterSpacing) => {
  const spacing = Number(letterSpacing) || 0;
  return font.widthOfTextAtSize(text, size) + Math.max(0, text.length - 1) * spacing;
};

const drawTextWithSpacing = (page, text, options) => {
  const spacing = Number(options.letterSpacing) || 0;
  if (spacing === 0) {
    page.drawText(text, options);
    return;
  }

  let cursor = options.x;
  for (const character of text) {
    page.drawText(character, { ...options, x: cursor });
    cursor += options.font.widthOfTextAtSize(character, options.size) + spacing;
  }
};

const detectImageKind = (bytes, mimeType = '') => {
  const buffer = Buffer.from(bytes || []);
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return 'png';
  }
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'jpg';
  }
  if (
    buffer.length >= 12 &&
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'webp';
  }
  if (/image\/png/i.test(mimeType)) {
    return 'png';
  }
  if (/image\/jpe?g/i.test(mimeType)) {
    return 'jpg';
  }
  if (/image\/webp/i.test(mimeType)) {
    return 'webp';
  }
  return null;
};

const normalizeBackgroundForPdf = async (background) => {
  if (!background || background.kind !== 'webp') {
    return background;
  }

  try {
    const bytes = await sharp(background.bytes).png().toBuffer();
    return { bytes, kind: 'png' };
  } catch {
    throw new Error('Certificate WebP background could not be converted to PNG');
  }
};

// Load the background image bytes from a local /uploads path, a remote URL,
// or a data URI. The format is detected from the bytes instead of trusting a
// URL extension, which may be absent or misleading.
const loadBackgroundBytes = async (backgroundUrl) => {
  if (!backgroundUrl) {
    return null;
  }

  const url = String(backgroundUrl);
  try {
    if (url.startsWith('data:')) {
      const match = url.match(/^data:([^;,]+)?(?:;base64)?,(.*)$/s);
      if (!match) {
        throw new Error('Certificate background data URL is invalid');
      }
      const bytes = Buffer.from(match[2] || '', 'base64');
      const kind = detectImageKind(bytes, match[1]);
      if (!kind) {
        throw new Error('Certificate backgrounds must be PNG, JPEG, or WebP images');
      }
      return { bytes, kind };
    }
    if (url.startsWith('http://') || url.startsWith('https://')) {
      const res = await fetch(url);
      if (!res.ok) {
        throw new Error(`Certificate background could not be downloaded (${res.status})`);
      }
      const bytes = Buffer.from(await res.arrayBuffer());
      const kind = detectImageKind(bytes, res.headers.get('content-type'));
      if (!kind) {
        throw new Error('Certificate backgrounds must be PNG, JPEG, or WebP images');
      }
      return { bytes, kind };
    }
    // Local file served from /uploads
    const filename = path.basename(url);
    const filePath = path.join(UPLOADS_DIR, filename);
    if (fs.existsSync(filePath)) {
      const bytes = fs.readFileSync(filePath);
      const kind = detectImageKind(bytes);
      if (!kind) {
        throw new Error('Certificate backgrounds must be PNG, JPEG, or WebP images');
      }
      return { bytes, kind };
    }
    throw new Error('Certificate background file was not found');
  } catch (error) {
    throw new Error(error.message || 'Certificate background could not be loaded');
  }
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
  pdfDoc.registerFontkit(fontkit);
  const page = pdfDoc.addPage([width, height]);
  const fontCache = new Map();

  const background = await normalizeBackgroundForPdf(
    await loadBackgroundBytes(template.background_url)
  );
  if (background) {
    try {
      const image = background.kind === 'png'
        ? await pdfDoc.embedPng(background.bytes)
        : await pdfDoc.embedJpg(background.bytes);
      page.drawImage(image, { x: 0, y: 0, width, height });
    } catch {
      throw new Error('Certificate background is corrupt or cannot be embedded');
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

    const text = transformText(
      String(values[field.field_key] ?? ''),
      field.text_transform || 'none'
    );
    if (!text) {
      continue;
    }

    const size = field.font_size || 16;
    const font = await embedFieldFont(pdfDoc, field, fontCache);
    const letterSpacing = Number(field.letter_spacing) || 0;
    const textWidth = measureText(font, text, size, letterSpacing);

    let x = field.x_position || 0;
    const alignment = String(field.alignment || 'left').toLowerCase();
    if (alignment === 'center') {
      x -= textWidth / 2;
    } else if (alignment === 'right') {
      x -= textWidth;
    }

    // Template y is measured from the top; pdf-lib origin is bottom-left.
    const y = height - (field.y_position || 0) - size;

    const color = hexToRgb(field.font_color);
    drawTextWithSpacing(page, text, { x, y, size, font, color, letterSpacing });

    if (field.underline) {
      page.drawLine({
        start: { x, y: y - Math.max(1, size * 0.08) },
        end: { x: x + textWidth, y: y - Math.max(1, size * 0.08) },
        thickness: Math.max(0.75, size * 0.045),
        color
      });
    }
  }

  return pdfDoc.save();
};

module.exports = { generateCertificatePdf, isQrField, detectImageKind };
