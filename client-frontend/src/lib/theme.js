/**
 * Admin-controlled theme helpers for the storefront.
 *
 * The single source of truth that turns an LMS admin's `website.theme` config
 * into the `--site-*` CSS custom properties consumed by the `.site-*` classes
 * in globals.css. Shared by every themed surface (landing page, signup, …) so
 * they all render identically. Per the project rule, storefront UI must derive
 * all visuals from these tokens — never hardcode colors/fonts/radii.
 */

import { API_BASE_URL } from './api';

const hexToRgb = (hex) => {
  const normalized = String(hex || '').replace('#', '');
  const safe = /^[0-9a-f]{6}$/i.test(normalized) ? normalized : '4F46E5';

  return {
    r: parseInt(safe.slice(0, 2), 16),
    g: parseInt(safe.slice(2, 4), 16),
    b: parseInt(safe.slice(4, 6), 16)
  };
};

const rgbString = ({ r, g, b }) => `${r}, ${g}, ${b}`;

const mix = (hex, target, weight) => {
  const source = hexToRgb(hex);
  const destination = hexToRgb(target);
  const channel = (key) =>
    Math.round(source[key] * (1 - weight) + destination[key] * weight);

  return `#${['r', 'g', 'b']
    .map((key) => channel(key).toString(16).padStart(2, '0'))
    .join('')}`;
};

const readableText = (hex) => {
  const { r, g, b } = hexToRgb(hex);
  const luminance = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  return luminance > 0.58 ? '#111827' : '#FFFFFF';
};

export const fontStacks = {
  outfit: 'Outfit, Inter, ui-sans-serif, system-ui, sans-serif',
  manrope: 'Manrope, Inter, ui-sans-serif, system-ui, sans-serif',
  playfair: '"Playfair Display", Georgia, serif',
  inter: 'Inter, ui-sans-serif, system-ui, sans-serif',
  system: 'ui-sans-serif, system-ui, sans-serif',
  lora: 'Lora, Georgia, serif'
};

export const getThemeStyle = (theme = {}) => {
  const primary = theme.primaryColor || '#4F46E5';
  const accent = theme.accentColor || '#F59E0B';

  return {
    '--site-primary': primary,
    '--site-primary-rgb': rgbString(hexToRgb(primary)),
    '--site-primary-hover': mix(primary, '#000000', 0.14),
    '--site-on-primary': readableText(primary),
    '--site-accent': accent,
    '--site-accent-rgb': rgbString(hexToRgb(accent)),
    '--site-on-accent': readableText(accent),
    '--site-primary-soft': mix(primary, '#FFFFFF', 0.9),
    '--site-primary-deep': mix(primary, '#000000', 0.72),
    '--site-heading-font': fontStacks[theme.headingFont] || fontStacks.outfit,
    '--site-body-font': fontStacks[theme.bodyFont] || fontStacks.inter,
    '--site-button-radius':
      theme.buttonStyle === 'pill'
        ? '999px'
        : theme.buttonStyle === 'square'
          ? '0.2rem'
          : '0.75rem',
    '--site-card-radius':
      theme.cardStyle === 'flat'
        ? '0.35rem'
        : theme.cardStyle === 'outlined'
          ? '0.9rem'
          : '1.35rem',
    '--site-card-shadow':
      theme.cardStyle === 'soft'
        ? '0 18px 50px rgba(15, 23, 42, 0.09)'
        : 'none'
  };
};

// Resolve a possibly-relative asset path against the API server origin.
export const assetUrl = (value) => {
  if (!value || value.startsWith('http') || value.startsWith('data:')) {
    return value || '';
  }

  const serverBase = API_BASE_URL.replace(/\/api\/?$/, '');
  return `${serverBase}${value.startsWith('/') ? value : `/${value}`}`;
};

// Normalize backgroundMode for the `data-mode` attribute on `.website-shell`.
export const resolveMode = (theme = {}) =>
  theme.backgroundMode === 'auto' ? 'auto' : theme.backgroundMode || 'light';
