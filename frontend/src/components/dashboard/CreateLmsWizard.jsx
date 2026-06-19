'use client';

import { useEffect, useMemo, useState } from 'react';
import { createLms, checkSubdomainAvailable } from '@/lib/api';

const academyTypes = ['Online academy', 'Corporate training', 'Course marketplace', 'School or university'];
const currencies = ['USD', 'EGP', 'EUR', 'GBP', 'SAR', 'AED'];

const steps = ['Identity', 'Localization', 'Review'];

// Base domain the tenant subdomains hang off. Configured per environment;
// "localhost" for local development. The creator only types the subdomain
// label — this suffix is shown for context and never stored.
const BASE_DOMAIN = process.env.NEXT_PUBLIC_LMS_BASE_DOMAIN || 'localhost';

// Reduce any input to a clean subdomain label (no dots / scheme / spaces).
const slugifySubdomain = (value) =>
  value
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .split('.')[0]
    .replace(/[\s_]+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-+/, '');

export default function CreateLmsWizard({ onClose, onCreated }) {
  const [step, setStep] = useState(0);
  const [domainEdited, setDomainEdited] = useState(false);
  const [form, setForm] = useState({
    name: '',
    domain: '',
    academyType: academyTypes[0],
    currency: 'USD',
    logo: ''
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  // Live subdomain availability (Decision 48): idle | checking | available | taken | reserved | invalid
  const [availability, setAvailability] = useState({ status: 'idle' });

  const update = (key, value) => setForm((previous) => ({ ...previous, [key]: value }));

  // Debounced availability check against the backend as the label is typed.
  useEffect(() => {
    const label = form.domain.trim();
    if (label.length < 3) {
      setAvailability({ status: label.length === 0 ? 'idle' : 'invalid' });
      return undefined;
    }
    setAvailability({ status: 'checking' });
    const handle = setTimeout(async () => {
      try {
        const data = await checkSubdomainAvailable(label);
        setAvailability({ status: data.available ? 'available' : data.reason || 'taken' });
      } catch {
        setAvailability({ status: 'idle' });
      }
    }, 400);
    return () => clearTimeout(handle);
  }, [form.domain]);

  const availabilityMessage = {
    checking: { text: 'Checking availability…', cls: 'text-gray-400' },
    available: { text: '✓ Available', cls: 'text-green-400' },
    taken: { text: 'Already taken — try another', cls: 'text-red-300' },
    reserved: { text: 'This subdomain is reserved', cls: 'text-red-300' },
    invalid: { text: '3–63 letters, numbers, and hyphens', cls: 'text-red-300' }
  }[availability.status];

  const onNameChange = (value) => {
    setForm((previous) => ({
      ...previous,
      name: value,
      domain: domainEdited ? previous.domain : slugifySubdomain(value)
    }));
  };

  const stepValid = useMemo(() => {
    if (step === 0) {
      return (
        form.name.trim().length > 1 &&
        form.domain.trim().length >= 3 &&
        availability.status === 'available'
      );
    }
    return true;
  }, [step, form, availability]);

  const next = () => setStep((value) => Math.min(value + 1, steps.length - 1));
  const back = () => setStep((value) => Math.max(value - 1, 0));

  const submit = async () => {
    setSubmitting(true);
    setError('');
    try {
      const lms = await createLms({
        name: form.name,
        domain: form.domain,
        currency: form.currency,
        academyType: form.academyType,
        logo: form.logo
      });
      onCreated(lms);
    } catch (submitError) {
      setError(submitError.message || 'Could not create LMS');
      setStep(0);
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="glass-panel gold-ring w-full max-w-3xl overflow-hidden rounded-2xl shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="grid md:grid-cols-[1.2fr_1fr]">
          {/* Left: steps */}
          <div className="p-6 sm:p-8">
            <div className="mb-6 flex items-start justify-between">
              <div>
                <h2 className="font-display text-2xl font-bold text-white">Create your LMS</h2>
                <p className="mt-1 text-sm text-gray-400">You&apos;ll be the owner with full access.</p>
              </div>
              <button onClick={onClose} className="text-gray-400 transition hover:text-white" aria-label="Close">
                <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Progress */}
            <div className="mb-7 flex items-center gap-2">
              {steps.map((label, index) => (
                <div key={label} className="flex flex-1 items-center gap-2">
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold transition ${
                      index < step
                        ? 'bg-brand-gold text-brand-blue'
                        : index === step
                          ? 'bg-brand-gold text-brand-blue ring-4 ring-brand-gold/20'
                          : 'bg-brand-blue-lighter text-gray-400'
                    }`}
                  >
                    {index < step ? '✓' : index + 1}
                  </span>
                  {index < steps.length - 1 ? (
                    <span className={`h-0.5 flex-1 rounded ${index < step ? 'bg-brand-gold' : 'bg-brand-blue-lighter'}`}></span>
                  ) : null}
                </div>
              ))}
            </div>

            <div className="min-h-[14rem]">
              {step === 0 ? (
                <div className="space-y-4">
                  <label className="block space-y-1.5">
                    <span className="text-sm font-medium text-gray-300">Academy name</span>
                    <input
                      autoFocus
                      value={form.name}
                      onChange={(event) => onNameChange(event.target.value)}
                      placeholder="SEBAYT Academy"
                      className="w-full rounded-lg border border-brand-blue-lighter bg-brand-blue/60 px-4 py-2.5 text-white placeholder-gray-500 outline-none focus:border-brand-gold/60"
                    />
                  </label>
                  <label className="block space-y-1.5">
                    <span className="text-sm font-medium text-gray-300">Subdomain</span>
                    <div className="flex items-stretch overflow-hidden rounded-lg border border-brand-blue-lighter bg-brand-blue/60 focus-within:border-brand-gold/60">
                      <input
                        value={form.domain}
                        onChange={(event) => {
                          setDomainEdited(true);
                          update('domain', slugifySubdomain(event.target.value));
                        }}
                        placeholder="academy"
                        aria-label="Subdomain"
                        className="min-w-0 flex-1 bg-transparent px-4 py-2.5 text-white placeholder-gray-500 outline-none"
                      />
                      <span className="flex shrink-0 select-none items-center border-l border-brand-blue-lighter bg-brand-blue-light/60 px-3 font-mono text-sm text-brand-gold">
                        .{BASE_DOMAIN}
                      </span>
                    </div>
                    <span className="flex items-center justify-between text-xs">
                      <span className="text-gray-500">
                        Available at{' '}
                        <span className="font-mono text-gray-400">
                          {form.domain || 'your-academy'}.{BASE_DOMAIN}
                        </span>
                      </span>
                      {availabilityMessage ? (
                        <span className={availabilityMessage.cls}>{availabilityMessage.text}</span>
                      ) : null}
                    </span>
                  </label>
                  <label className="block space-y-1.5">
                    <span className="text-sm font-medium text-gray-300">Academy type</span>
                    <select
                      value={form.academyType}
                      onChange={(event) => update('academyType', event.target.value)}
                      className="w-full rounded-lg border border-brand-blue-lighter bg-brand-blue/60 px-4 py-2.5 text-white outline-none focus:border-brand-gold/60"
                    >
                      {academyTypes.map((type) => (
                        <option key={type} value={type} className="bg-brand-blue">{type}</option>
                      ))}
                    </select>
                  </label>
                </div>
              ) : null}

              {step === 1 ? (
                <div className="space-y-4">
                  <label className="block space-y-1.5">
                    <span className="text-sm font-medium text-gray-300">Currency</span>
                    <select
                      value={form.currency}
                      onChange={(event) => update('currency', event.target.value)}
                      className="w-full rounded-lg border border-brand-blue-lighter bg-brand-blue/60 px-4 py-2.5 text-white outline-none focus:border-brand-gold/60"
                    >
                      {currencies.map((currency) => (
                        <option key={currency} value={currency} className="bg-brand-blue">{currency}</option>
                      ))}
                    </select>
                  </label>
                  <label className="block space-y-1.5">
                    <span className="flex items-center justify-between text-sm font-medium text-gray-300">
                      Logo URL <span className="text-xs font-normal text-gray-500">Optional</span>
                    </span>
                    <input
                      value={form.logo}
                      onChange={(event) => update('logo', event.target.value)}
                      placeholder="https://…/logo.png"
                      className="w-full rounded-lg border border-brand-blue-lighter bg-brand-blue/60 px-4 py-2.5 text-white placeholder-gray-500 outline-none focus:border-brand-gold/60"
                    />
                  </label>
                  <p className="rounded-lg border border-brand-blue-lighter/60 bg-brand-blue/40 px-3 py-2.5 text-xs text-gray-400">
                    You can fine-tune branding, registration fields, and payments later from the dashboard.
                  </p>
                </div>
              ) : null}

              {step === 2 ? (
                <div className="space-y-3">
                  {[
                    ['Academy name', form.name],
                    ['Address', form.domain ? `${form.domain}.${BASE_DOMAIN}` : ''],
                    ['Type', form.academyType],
                    ['Currency', form.currency]
                  ].map(([label, value]) => (
                    <div key={label} className="flex items-center justify-between rounded-lg border border-brand-blue-lighter/60 bg-brand-blue/40 px-4 py-2.5">
                      <span className="text-sm text-gray-400">{label}</span>
                      <span className="text-sm font-medium text-white">{value || '—'}</span>
                    </div>
                  ))}
                  {error ? (
                    <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</p>
                  ) : null}
                </div>
              ) : null}
            </div>

            <div className="mt-7 flex gap-3">
              {step > 0 ? (
                <button onClick={back} disabled={submitting} className="btn-secondary px-5 py-2.5">Back</button>
              ) : (
                <button onClick={onClose} className="btn-secondary px-5 py-2.5">Cancel</button>
              )}
              {step < steps.length - 1 ? (
                <button onClick={next} disabled={!stepValid} className="btn-primary flex-1 py-2.5 disabled:opacity-50">
                  Continue
                </button>
              ) : (
                <button onClick={submit} disabled={submitting} className="btn-primary flex-1 py-2.5 disabled:opacity-60">
                  {submitting ? 'Creating…' : 'Create LMS'}
                </button>
              )}
            </div>

            {error && step !== 2 ? (
              <p className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</p>
            ) : null}
          </div>

          {/* Right: live preview */}
          <div className="hidden border-l border-brand-blue-lighter/60 bg-brand-blue-light/40 p-6 md:block">
            <p className="text-xs uppercase tracking-wider text-gray-500">Live preview</p>
            <div className="mt-4 rounded-2xl border border-brand-blue-lighter bg-brand-blue p-5">
              <div className="flex items-center gap-3">
                {form.logo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={form.logo} alt="logo" className="h-10 w-10 rounded-lg object-cover" />
                ) : (
                  <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-gold font-display font-bold text-brand-blue">
                    {(form.name || 'A').slice(0, 1).toUpperCase()}
                  </span>
                )}
                <div className="min-w-0">
                  <p className="truncate font-display font-bold text-white">{form.name || 'Your Academy'}</p>
                  <p className="truncate text-xs text-gray-500">{form.domain || 'academy'}.{BASE_DOMAIN}</p>
                </div>
              </div>

              <div className="mt-5 rounded-xl bg-brand-blue-light p-4">
                <p className="text-xs text-gray-400">Featured course</p>
                <p className="mt-1.5 font-display text-base font-bold text-white">Your first learning path</p>
                <div className="mt-3 h-2 rounded-full bg-brand-blue-lighter">
                  <div className="h-full w-2/3 rounded-full bg-brand-gold"></div>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between text-xs">
                <span className="text-gray-400">{form.academyType}</span>
                <span className="rounded-full bg-brand-gold/15 px-2 py-0.5 font-medium text-brand-gold">{form.currency}</span>
              </div>
            </div>

            <div className="mt-5 flex items-center gap-2 text-xs text-gray-400">
              <svg className="h-4 w-4 text-brand-gold" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
              </svg>
              0% platform transaction fees
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
