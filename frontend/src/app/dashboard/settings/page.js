'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useDashboard } from '../DashboardContext';
import {
  getWebsiteConfiguration,
  updateWebsiteConfiguration
} from '@/lib/api';
import { getStorefrontUrl } from '@/lib/storefrontUrl';
import {
  canManagePermission,
  inputClassName
} from '@/components/dashboard/formStyles';
import DomainsManager from '@/components/dashboard/DomainsManager';

const sectionLabels = {
  stats: 'Trust statistics',
  categories: 'Course categories',
  courses: 'Featured courses',
  'platform-plans': 'Platform plans',
  'category-plans': 'Category plans',
  bundles: 'Bundles',
  benefits: 'Learning benefits',
  instructors: 'Instructor showcase',
  testimonials: 'Student testimonials',
  cta: 'Final call to action'
};

const layoutOptions = [
  ['modern-academy', 'Modern Academy', 'Balanced and flexible'],
  ['course-marketplace', 'Course Marketplace', 'Catalog and discovery focused'],
  ['premium-instructor', 'Premium Instructor', 'Personal and editorial'],
  ['corporate-training', 'Corporate Training', 'Structured and professional']
];

const fontOptions = {
  headingFont: [
    ['outfit', 'Outfit'],
    ['manrope', 'Manrope'],
    ['playfair', 'Playfair Display']
  ],
  bodyFont: [
    ['inter', 'Inter'],
    ['system', 'System Sans'],
    ['lora', 'Lora']
  ]
};

const getContrastColor = (hex) => {
  const normalized = String(hex || '').replace('#', '');

  if (!/^[0-9a-f]{6}$/i.test(normalized)) {
    return '#FFFFFF';
  }

  const red = parseInt(normalized.slice(0, 2), 16);
  const green = parseInt(normalized.slice(2, 4), 16);
  const blue = parseInt(normalized.slice(4, 6), 16);
  const luminance = (0.2126 * red + 0.7152 * green + 0.0722 * blue) / 255;

  return luminance > 0.58 ? '#111827' : '#FFFFFF';
};

const relativeLuminance = (hex) => {
  const normalized = String(hex || '').replace('#', '');
  if (!/^[0-9a-f]{6}$/i.test(normalized)) return 0;
  const channels = [0, 2, 4].map((index) => {
    const value = parseInt(normalized.slice(index, index + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
};

const contrastRatio = (first, second) => {
  const lighter = Math.max(relativeLuminance(first), relativeLuminance(second));
  const darker = Math.min(relativeLuminance(first), relativeLuminance(second));
  return (lighter + 0.05) / (darker + 0.05);
};

const ColorControl = ({ label, value, onChange }) => (
  <label className="block">
    <span className="mb-1.5 block text-sm text-gray-300">{label}</span>
    <span className="flex items-center gap-3 rounded-lg border border-brand-blue-lighter bg-brand-blue/60 p-2">
      <input
        type="color"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-9 w-12 cursor-pointer rounded border-0 bg-transparent"
      />
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="min-w-0 flex-1 bg-transparent text-sm uppercase text-white outline-none"
        maxLength={7}
      />
    </span>
  </label>
);

const SelectControl = ({ label, value, options, onChange }) => (
  <label className="block">
    <span className="mb-1.5 block text-sm text-gray-300">{label}</span>
    <select
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className={inputClassName}
    >
      {options.map(([optionValue, optionLabel]) => (
        <option key={optionValue} value={optionValue}>
          {optionLabel}
        </option>
      ))}
    </select>
  </label>
);

const TextControl = ({ label, value, onChange, multiline = false, placeholder = '' }) => {
  const shared = {
    value,
    placeholder,
    onChange: (event) => onChange(event.target.value),
    className: inputClassName
  };

  return (
    <label className="block">
      <span className="mb-1.5 block text-sm text-gray-300">{label}</span>
      {multiline ? <textarea {...shared} rows={3} /> : <input {...shared} />}
    </label>
  );
};

// Repeatable rows for list-style content (benefits, testimonials). Each row is
// a flat object of string fields; the admin can add, edit, reorder and remove.
const ListEditor = ({ title, description, rows, fields, emptyRow, onChange, addLabel, maxItems }) => {
  const safeRows = Array.isArray(rows) ? rows : [];

  const updateRow = (index, key, value) =>
    onChange(safeRows.map((row, rowIndex) => (rowIndex === index ? { ...row, [key]: value } : row)));
  const removeRow = (index) => onChange(safeRows.filter((_, rowIndex) => rowIndex !== index));
  const moveRow = (index, direction) => {
    const nextIndex = index + direction;

    if (nextIndex < 0 || nextIndex >= safeRows.length) {
      return;
    }

    const next = [...safeRows];
    [next[index], next[nextIndex]] = [next[nextIndex], next[index]];
    onChange(next);
  };
  const addRow = () => onChange([...safeRows, { ...emptyRow }]);

  return (
    <section className="glass-panel rounded-2xl p-6">
      <h2 className="font-display text-xl font-bold text-white">{title}</h2>
      {description ? <p className="mt-1 text-sm text-gray-400">{description}</p> : null}
      <div className="mt-5 space-y-4">
        {safeRows.length === 0 ? (
          <p className="rounded-xl border border-dashed border-brand-blue-lighter/70 px-4 py-6 text-center text-sm text-gray-500">
            None yet — this section stays hidden on your website until you add at least one.
          </p>
        ) : null}
        {safeRows.map((row, index) => (
          <div key={index} className="rounded-xl border border-brand-blue-lighter/70 bg-brand-blue/40 p-4">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-gray-400">#{index + 1}</span>
              <div className="flex gap-2">
                <button type="button" disabled={index === 0} onClick={() => moveRow(index, -1)} className="rounded border border-brand-blue-lighter px-2 py-1 text-xs text-gray-300 disabled:opacity-30">↑</button>
                <button type="button" disabled={index === safeRows.length - 1} onClick={() => moveRow(index, 1)} className="rounded border border-brand-blue-lighter px-2 py-1 text-xs text-gray-300 disabled:opacity-30">↓</button>
                <button type="button" onClick={() => removeRow(index)} className="rounded border border-red-500/40 px-2 py-1 text-xs text-red-300 hover:bg-red-500/10">Remove</button>
              </div>
            </div>
            <div className="grid gap-3">
              {fields.map((field) => (
                <TextControl
                  key={field.key}
                  label={field.label}
                  value={row[field.key] || ''}
                  multiline={field.multiline}
                  placeholder={field.placeholder}
                  onChange={(value) => updateRow(index, field.key, value)}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
      <button
        type="button"
        onClick={addRow}
        disabled={safeRows.length >= maxItems}
        className="btn-secondary mt-4 px-4 py-2 text-sm disabled:opacity-40"
      >
        {safeRows.length >= maxItems ? `Limit reached (${maxItems})` : addLabel}
      </button>
    </section>
  );
};

const Preview = ({ lmsName, logo, website }) => {
  const { theme, content, layout } = website;
  const enabledSections = website.sections
    .filter((section) => section.enabled && ['categories', 'courses', 'instructors'].includes(section.id))
    .slice(0, 3);
  const dark = theme.backgroundMode === 'dark';
  const radius =
    theme.cardStyle === 'flat' ? '0.25rem' : theme.cardStyle === 'outlined' ? '0.75rem' : '1.25rem';
  const buttonRadius =
    theme.buttonStyle === 'pill' ? '999px' : theme.buttonStyle === 'square' ? '0.2rem' : '0.65rem';
  const headingFamily =
    theme.headingFont === 'playfair'
      ? 'Georgia, serif'
      : theme.headingFont === 'manrope'
        ? 'Arial, sans-serif'
        : 'Outfit, sans-serif';
  const bodyFamily = theme.bodyFont === 'lora' ? 'Georgia, serif' : 'Inter, sans-serif';

  return (
    <div
      className="overflow-hidden border border-white/10 shadow-2xl"
      style={{
        background: dark ? '#0B1020' : '#F8FAFC',
        color: dark ? '#F8FAFC' : '#111827',
        borderRadius: radius,
        fontFamily: bodyFamily
      }}
    >
      <div
        className="px-4 py-2 text-center text-[10px] font-semibold"
        style={{
          background: theme.primaryColor,
          color: getContrastColor(theme.primaryColor)
        }}
      >
        {content.announcement || 'Welcome to our academy'}
      </div>
      <div className="flex items-center justify-between border-b border-current/10 px-5 py-3">
        <div className="flex items-center gap-2">
          {logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logo} alt="" className="h-7 w-7 rounded object-cover" />
          ) : (
            <span
              className="flex h-7 w-7 items-center justify-center rounded text-xs font-bold text-white"
              style={{ background: theme.primaryColor }}
            >
              {(lmsName || '?').slice(0, 1)}
            </span>
          )}
          <span className="text-xs font-bold" style={{ fontFamily: headingFamily }}>
            {lmsName}
          </span>
        </div>
        <span className="text-[9px] opacity-60">Courses · Instructors · Sign in</span>
      </div>
      <div
        className={`grid min-h-64 items-center gap-5 p-6 ${
          layout === 'premium-instructor' ? 'text-center' : 'grid-cols-[1.15fr_0.85fr]'
        }`}
      >
        <div>
          <p
            className="text-[9px] font-bold uppercase tracking-[0.18em]"
            style={{ color: theme.primaryColor }}
          >
            {content.heroEyebrow}
          </p>
          <h3
            className="mt-2 text-xl font-extrabold leading-tight"
            style={{ fontFamily: headingFamily }}
          >
            {content.heroTitle}
          </h3>
          <p className="mt-2 text-[10px] leading-relaxed opacity-65">
            {content.heroDescription}
          </p>
          <div className={`mt-4 flex gap-2 ${layout === 'premium-instructor' ? 'justify-center' : ''}`}>
            <span
              className="px-3 py-2 text-[9px] font-bold text-white"
              style={{
                background: theme.primaryColor,
                borderRadius: buttonRadius,
                color: getContrastColor(theme.primaryColor)
              }}
            >
              {content.primaryCtaLabel}
            </span>
            <span
              className="border px-3 py-2 text-[9px] font-bold"
              style={{ borderColor: theme.primaryColor, borderRadius: buttonRadius }}
            >
              {content.secondaryCtaLabel}
            </span>
          </div>
        </div>
        {layout !== 'premium-instructor' ? (
          <div
            className="relative h-40 overflow-hidden"
            style={{
              borderRadius: radius,
              background: `linear-gradient(135deg, ${theme.primaryColor}, ${theme.accentColor})`
            }}
          >
            {content.heroImage ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={content.heroImage} alt="" className="h-full w-full object-cover" />
            ) : (
              <div className="absolute inset-4 rounded-xl border border-white/30 bg-white/15 p-4 text-white">
                <p className="text-[9px] opacity-70">Featured learning path</p>
                <p className="mt-2 text-sm font-bold">Turn curiosity into capability.</p>
              </div>
            )}
          </div>
        ) : null}
      </div>
      {enabledSections.length > 0 ? (
        <div className="grid grid-cols-3 gap-2 px-6 pb-6">
          {enabledSections.map((section) => (
          <div
            key={section.id}
            className="border border-current/10 p-3 text-center"
            style={{ borderRadius: radius }}
          >
            <p className="text-[9px] font-bold" style={{ color: theme.primaryColor }}>
              Live content
            </p>
            <p className="text-[8px] opacity-55">{sectionLabels[section.id]}</p>
          </div>
          ))}
        </div>
      ) : null}
    </div>
  );
};

export default function WebsiteSettingsPage() {
  const { currentLms, refresh } = useDashboard();
  const lmsId = currentLms?.id;
  const canManage = canManagePermission(currentLms, 'manage_settings');
  const [form, setForm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [previewWidth, setPreviewWidth] = useState('desktop');

  const load = useCallback(async () => {
    if (!lmsId || !canManage) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');

    try {
      setForm(await getWebsiteConfiguration(lmsId));
    } catch (loadError) {
      setError(loadError.message || 'Could not load website settings');
    } finally {
      setLoading(false);
    }
  }, [lmsId, canManage]);

  useEffect(() => {
    const timeoutId = window.setTimeout(load, 0);

    return () => window.clearTimeout(timeoutId);
  }, [load]);

  const updateRoot = (key, value) => setForm((previous) => ({ ...previous, [key]: value }));
  const updateWebsite = (key, value) =>
    setForm((previous) => ({
      ...previous,
      website: { ...previous.website, [key]: value }
    }));
  const updateTheme = (key, value) =>
    setForm((previous) => ({
      ...previous,
      website: {
        ...previous.website,
        theme: { ...previous.website.theme, [key]: value }
      }
    }));
  const updateContent = (key, value) =>
    setForm((previous) => ({
      ...previous,
      website: {
        ...previous.website,
        content: { ...previous.website.content, [key]: value }
      }
    }));

  const moveSection = (index, direction) => {
    const nextIndex = index + direction;

    if (nextIndex < 0 || nextIndex >= form.website.sections.length) {
      return;
    }

    const sections = [...form.website.sections];
    [sections[index], sections[nextIndex]] = [sections[nextIndex], sections[index]];
    updateWebsite('sections', sections);
  };

  const toggleSection = (index) => {
    const sections = form.website.sections.map((section, sectionIndex) =>
      sectionIndex === index ? { ...section, enabled: !section.enabled } : section
    );
    updateWebsite('sections', sections);
  };

  const websiteUrl = useMemo(() => {
    return getStorefrontUrl(currentLms) || '#';
  }, [currentLms]);
  const configurationWarnings = useMemo(() => {
    if (!form) return [];
    const warnings = [];
    const enabled = new Set(
      form.website.sections.filter((section) => section.enabled).map((section) => section.id)
    );
    const content = form.website.content;
    const theme = form.website.theme;
    const primaryText = getContrastColor(theme.primaryColor);
    const accentText = getContrastColor(theme.accentColor);

    if (!enabled.has('courses')) {
      warnings.push('The primary hero action will open the catalog because the featured courses section is disabled.');
    }
    if (!enabled.has('instructors')) {
      warnings.push('The secondary hero action will open the catalog because the instructor section is disabled.');
    }
    if (!content.primaryCtaLabel.trim()) {
      warnings.push('Add a label for the primary hero action.');
    }
    if (!content.heroTitle.trim() || !content.heroDescription.trim()) {
      warnings.push('The hero needs both a headline and description to explain the academy.');
    }
    if (enabled.has('testimonials') && content.testimonials.length === 0) {
      warnings.push('Testimonials are enabled but no real learner quotes have been added.');
    }
    if (content.testimonials.some((item) => !item.author?.trim())) {
      warnings.push('Every testimonial should identify its author.');
    }
    if (contrastRatio(theme.primaryColor, primaryText) < 4.5) {
      warnings.push('The primary color does not provide strong enough text contrast.');
    }
    if (contrastRatio(theme.accentColor, accentText) < 4.5) {
      warnings.push('The accent color does not provide strong enough text contrast.');
    }
    return warnings;
  }, [form]);

  const save = async () => {
    setSaving(true);
    setError('');
    setSuccess('');

    try {
      const updated = await updateWebsiteConfiguration(lmsId, form);
      setForm(updated);
      setSuccess('Website design saved. Your storefront is updated.');
      await refresh();
    } catch (saveError) {
      setError(saveError.message || 'Could not save website design');
    } finally {
      setSaving(false);
    }
  };

  if (!currentLms) {
    return <p className="text-gray-400">Select an LMS to design its website.</p>;
  }

  if (!canManage) {
    return (
      <div className="glass-panel rounded-2xl p-8 text-center">
        <h2 className="font-display text-2xl font-bold text-white">Website Design</h2>
        <p className="mt-2 text-gray-400">
          You need the <span className="text-brand-gold">Manage settings</span> permission.
        </p>
      </div>
    );
  }

  if (loading || !form) {
    return <p className="text-gray-400">Loading website editor…</p>;
  }

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-brand-blue-lighter/60 pb-6">
        <div>
          <p className="text-sm font-medium text-brand-gold">Storefront builder</p>
          <h1 className="mt-1 font-display text-3xl font-extrabold text-white md:text-4xl">
            Website Design
          </h1>
          <p className="mt-2 text-gray-400">
            Brand and arrange the public website for {currentLms.name}.
          </p>
        </div>
        <div className="flex gap-3">
          <a href={websiteUrl} target="_blank" rel="noreferrer" className="btn-secondary px-5 py-2.5 text-sm">
            Open website
          </a>
          <button onClick={save} disabled={saving} className="btn-primary px-5 py-2.5 text-sm disabled:opacity-60">
            {saving ? 'Saving…' : 'Save changes'}
          </button>
        </div>
      </header>

      {error ? (
        <p className="mt-5 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</p>
      ) : null}
      {success ? (
        <p className="mt-5 rounded-lg border border-green-500/30 bg-green-500/10 px-4 py-3 text-sm text-green-300">{success}</p>
      ) : null}
      {configurationWarnings.length > 0 ? (
        <section className="mt-5 rounded-xl border border-amber-400/30 bg-amber-400/10 px-5 py-4">
          <h2 className="font-display font-bold text-amber-200">Storefront checks</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-amber-100/80">
            {configurationWarnings.map((warning) => <li key={warning}>{warning}</li>)}
          </ul>
        </section>
      ) : null}

      <div className="mt-7 grid items-start gap-7 xl:grid-cols-[minmax(0,1fr)_minmax(25rem,0.9fr)]">
        <div className="space-y-6">
          <DomainsManager lmsId={lmsId} canManage={canManage} />

          <section className="glass-panel rounded-2xl p-6">
            <h2 className="font-display text-xl font-bold text-white">Layout</h2>
            <p className="mt-1 text-sm text-gray-400">Choose the visual emphasis of the landing page.</p>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {layoutOptions.map(([value, label, description]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => updateWebsite('layout', value)}
                  className={`rounded-xl border p-4 text-left transition ${
                    form.website.layout === value
                      ? 'border-brand-gold bg-brand-gold/10'
                      : 'border-brand-blue-lighter bg-brand-blue/35 hover:border-brand-gold/40'
                  }`}
                >
                  <span className="block font-display font-bold text-white">{label}</span>
                  <span className="mt-1 block text-xs text-gray-400">{description}</span>
                </button>
              ))}
            </div>
          </section>

          <section className="glass-panel rounded-2xl p-6">
            <h2 className="font-display text-xl font-bold text-white">Brand system</h2>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <ColorControl label="Primary color" value={form.website.theme.primaryColor} onChange={(value) => updateTheme('primaryColor', value)} />
              <ColorControl label="Accent color" value={form.website.theme.accentColor} onChange={(value) => updateTheme('accentColor', value)} />
              <SelectControl label="Background" value={form.website.theme.backgroundMode} onChange={(value) => updateTheme('backgroundMode', value)} options={[['light', 'Light'], ['dark', 'Dark'], ['auto', 'Automatic']]} />
              <SelectControl label="Heading font" value={form.website.theme.headingFont} onChange={(value) => updateTheme('headingFont', value)} options={fontOptions.headingFont} />
              <SelectControl label="Body font" value={form.website.theme.bodyFont} onChange={(value) => updateTheme('bodyFont', value)} options={fontOptions.bodyFont} />
              <SelectControl label="Button shape" value={form.website.theme.buttonStyle} onChange={(value) => updateTheme('buttonStyle', value)} options={[['rounded', 'Rounded'], ['pill', 'Pill'], ['square', 'Square']]} />
              <SelectControl label="Card style" value={form.website.theme.cardStyle} onChange={(value) => updateTheme('cardStyle', value)} options={[['soft', 'Soft shadow'], ['outlined', 'Outlined'], ['flat', 'Flat']]} />
              <TextControl label="Logo URL" value={form.logo} onChange={(value) => updateRoot('logo', value)} placeholder="https://…" />
              <TextControl label="Favicon URL" value={form.website.content.favicon} onChange={(value) => updateContent('favicon', value)} placeholder="https://…" />
            </div>
          </section>

          <section className="glass-panel rounded-2xl p-6">
            <h2 className="font-display text-xl font-bold text-white">Hero content</h2>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <TextControl label="Announcement" value={form.website.content.announcement} onChange={(value) => updateContent('announcement', value)} />
              <TextControl label="Eyebrow" value={form.website.content.heroEyebrow} onChange={(value) => updateContent('heroEyebrow', value)} />
              <div className="sm:col-span-2">
                <TextControl label="Headline" value={form.website.content.heroTitle} onChange={(value) => updateContent('heroTitle', value)} />
              </div>
              <div className="sm:col-span-2">
                <TextControl multiline label="Description" value={form.website.content.heroDescription} onChange={(value) => updateContent('heroDescription', value)} />
              </div>
              <TextControl label="Primary button" value={form.website.content.primaryCtaLabel} onChange={(value) => updateContent('primaryCtaLabel', value)} />
              <TextControl label="Secondary button" value={form.website.content.secondaryCtaLabel} onChange={(value) => updateContent('secondaryCtaLabel', value)} />
              <div className="sm:col-span-2">
                <TextControl label="Hero image URL" value={form.website.content.heroImage} onChange={(value) => updateContent('heroImage', value)} placeholder="https://…" />
              </div>
              <TextControl label="Categories eyebrow" value={form.website.content.categoriesEyebrow} onChange={(value) => updateContent('categoriesEyebrow', value)} />
              <TextControl label="Categories heading" value={form.website.content.categoriesTitle} onChange={(value) => updateContent('categoriesTitle', value)} />
              <TextControl label="Courses eyebrow" value={form.website.content.coursesEyebrow} onChange={(value) => updateContent('coursesEyebrow', value)} />
              <TextControl label="Courses heading" value={form.website.content.coursesTitle} onChange={(value) => updateContent('coursesTitle', value)} />
              <TextControl label="Instructors eyebrow" value={form.website.content.instructorsEyebrow} onChange={(value) => updateContent('instructorsEyebrow', value)} />
              <TextControl label="Instructors heading" value={form.website.content.instructorsTitle} onChange={(value) => updateContent('instructorsTitle', value)} />
              <TextControl label="Final CTA eyebrow" value={form.website.content.ctaEyebrow} onChange={(value) => updateContent('ctaEyebrow', value)} />
              <TextControl label="Final CTA heading" value={form.website.content.ctaTitle} onChange={(value) => updateContent('ctaTitle', value)} />
              <div className="sm:col-span-2">
                <TextControl multiline label="Final CTA description" value={form.website.content.ctaDescription} onChange={(value) => updateContent('ctaDescription', value)} />
              </div>
              <div className="sm:col-span-2">
                <TextControl label="Footer tagline" value={form.website.content.footerTagline} onChange={(value) => updateContent('footerTagline', value)} />
              </div>
            </div>
          </section>

          <section className="glass-panel rounded-2xl p-6">
            <h2 className="font-display text-xl font-bold text-white">Commerce sections</h2>
            <p className="mt-1 text-sm text-gray-400">
              Headings for the storefront Platform plans, Category plans, and Bundles sliders.
            </p>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <TextControl label="Platform plans eyebrow" value={form.website.content.platformPlansEyebrow} onChange={(value) => updateContent('platformPlansEyebrow', value)} />
              <TextControl label="Platform plans heading" value={form.website.content.platformPlansTitle} onChange={(value) => updateContent('platformPlansTitle', value)} />
              <TextControl label="Category plans eyebrow" value={form.website.content.categoryPlansEyebrow} onChange={(value) => updateContent('categoryPlansEyebrow', value)} />
              <TextControl label="Category plans heading" value={form.website.content.categoryPlansTitle} onChange={(value) => updateContent('categoryPlansTitle', value)} />
              <TextControl label="Bundles eyebrow" value={form.website.content.bundlesEyebrow} onChange={(value) => updateContent('bundlesEyebrow', value)} />
              <TextControl label="Bundles heading" value={form.website.content.bundlesTitle} onChange={(value) => updateContent('bundlesTitle', value)} />
            </div>
          </section>

          <section className="glass-panel rounded-2xl p-6">
            <h2 className="font-display text-xl font-bold text-white">Benefits section</h2>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <TextControl label="Eyebrow" value={form.website.content.benefitsEyebrow} onChange={(value) => updateContent('benefitsEyebrow', value)} />
              <TextControl label="Heading" value={form.website.content.benefitsTitle} onChange={(value) => updateContent('benefitsTitle', value)} />
              <div className="sm:col-span-2">
                <TextControl multiline label="Intro" value={form.website.content.benefitsDescription} onChange={(value) => updateContent('benefitsDescription', value)} />
              </div>
            </div>
          </section>

          <ListEditor
            title="Benefit cards"
            description="The reasons learners should choose your academy. Leave empty to hide the benefits grid."
            rows={form.website.content.benefits}
            maxItems={8}
            addLabel="Add benefit"
            emptyRow={{ title: '', description: '' }}
            fields={[
              { key: 'title', label: 'Title' },
              { key: 'description', label: 'Description', multiline: true }
            ]}
            onChange={(rows) => updateContent('benefits', rows)}
          />

          <section className="glass-panel rounded-2xl p-6">
            <h2 className="font-display text-xl font-bold text-white">Testimonials section</h2>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <TextControl label="Eyebrow" value={form.website.content.testimonialsEyebrow} onChange={(value) => updateContent('testimonialsEyebrow', value)} />
              <TextControl label="Heading" value={form.website.content.testimonialsTitle} onChange={(value) => updateContent('testimonialsTitle', value)} />
            </div>
          </section>

          <ListEditor
            title="Testimonials"
            description="Real quotes from your learners. Leave empty to hide the testimonials section — never use placeholder reviews."
            rows={form.website.content.testimonials}
            maxItems={12}
            addLabel="Add testimonial"
            emptyRow={{ quote: '', author: '', role: '' }}
            fields={[
              { key: 'quote', label: 'Quote', multiline: true },
              { key: 'author', label: 'Author name' },
              { key: 'role', label: 'Role / title', placeholder: 'e.g. Learner, Marketing Lead' }
            ]}
            onChange={(rows) => updateContent('testimonials', rows)}
          />

          <section className="glass-panel rounded-2xl p-6">
            <h2 className="font-display text-xl font-bold text-white">Landing sections</h2>
            <p className="mt-1 text-sm text-gray-400">Enable sections and control their order.</p>
            <div className="mt-5 space-y-2">
              {form.website.sections.map((section, index) => (
                <div key={section.id} className="flex items-center gap-3 rounded-xl border border-brand-blue-lighter/70 bg-brand-blue/40 p-3">
                  <button type="button" onClick={() => toggleSection(index)} className={`relative h-6 w-11 rounded-full transition ${section.enabled ? 'bg-brand-gold' : 'bg-brand-blue-lighter'}`}>
                    <span className={`absolute top-1 h-4 w-4 rounded-full bg-white transition ${section.enabled ? 'left-6' : 'left-1'}`} />
                  </button>
                  <span className="min-w-0 flex-1 font-medium text-white">{sectionLabels[section.id]}</span>
                  <button type="button" disabled={index === 0} onClick={() => moveSection(index, -1)} className="rounded border border-brand-blue-lighter px-2 py-1 text-xs text-gray-300 disabled:opacity-30">↑</button>
                  <button type="button" disabled={index === form.website.sections.length - 1} onClick={() => moveSection(index, 1)} className="rounded border border-brand-blue-lighter px-2 py-1 text-xs text-gray-300 disabled:opacity-30">↓</button>
                </div>
              ))}
            </div>
          </section>
        </div>

        <aside className="sticky top-6">
          <div className="mb-3 flex items-center justify-between">
            <p className="font-display font-semibold text-white">Live preview</p>
            <div className="flex rounded-lg border border-brand-blue-lighter p-1">
              {[
                ['mobile', 'Mobile'],
                ['tablet', 'Tablet'],
                ['desktop', 'Desktop']
              ].map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setPreviewWidth(value)}
                  className={`rounded px-2 py-1 text-[11px] ${
                    previewWidth === value ? 'bg-brand-gold text-brand-blue-dark' : 'text-gray-400'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div
            className="mx-auto transition-[max-width] duration-200"
            style={{
              maxWidth: previewWidth === 'mobile' ? '24rem' : previewWidth === 'tablet' ? '38rem' : '100%'
            }}
          >
            <Preview lmsName={currentLms.name} logo={form.logo} website={form.website} />
          </div>
          <p className="mt-3 text-xs leading-relaxed text-gray-500">
            The published storefront derives readable surfaces, text, borders, and hover colors from these brand choices.
          </p>
        </aside>
      </div>
    </>
  );
}
