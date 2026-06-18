'use client';

import { useDashboard } from '@/app/dashboard/DashboardContext';

const BASE_DOMAIN = (process.env.NEXT_PUBLIC_LMS_BASE_DOMAIN || 'localhost')
  .trim()
  .toLowerCase()
  .replace(/^https?:\/\//, '')
  .replace(/\/.*$/, '')
  .replace(/:\d+$/, '');

const STOREFRONT_PROTOCOL =
  process.env.NEXT_PUBLIC_LMS_STOREFRONT_PROTOCOL ||
  (BASE_DOMAIN === 'localhost' ? 'http' : 'https');

const STOREFRONT_PORT =
  process.env.NEXT_PUBLIC_LMS_STOREFRONT_PORT ??
  (BASE_DOMAIN === 'localhost' ? '3002' : '');

const getWebsiteUrl = (domain) => {
  const normalizedDomain = String(domain || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .split('/')[0]
    .replace(/:\d+$/, '');

  if (!normalizedDomain) {
    return null;
  }

  const hostname = normalizedDomain.includes('.')
    ? normalizedDomain
    : `${normalizedDomain}.${BASE_DOMAIN}`;
  const port = STOREFRONT_PORT ? `:${STOREFRONT_PORT}` : '';

  return `${STOREFRONT_PROTOCOL.replace(/:$/, '')}://${hostname}${port}`;
};

export default function ViewLmsWebsiteButton() {
  const { currentLms } = useDashboard();
  const websiteUrl = getWebsiteUrl(currentLms?.domain);

  if (!websiteUrl) {
    return null;
  }

  return (
    <a
      href={websiteUrl}
      target="_blank"
      rel="noopener noreferrer"
      title={`Open ${currentLms.name} website`}
      className="flex shrink-0 items-center gap-2 rounded-lg border border-brand-gold/50 bg-brand-gold/5 px-3 py-2 font-display text-sm font-semibold text-brand-gold transition hover:-translate-y-0.5 hover:bg-brand-gold/10 hover:shadow-[0_8px_24px_rgba(255,215,0,0.15)]"
    >
      <svg
        className="h-4 w-4"
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
        aria-hidden="true"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M13.5 6H18m0 0v4.5M18 6l-7.5 7.5M10 7H6.75A1.75 1.75 0 005 8.75v8.5C5 18.216 5.784 19 6.75 19h8.5A1.75 1.75 0 0017 17.25V14"
        />
      </svg>
      <span className="hidden sm:inline">View website</span>
      <span className="sr-only sm:hidden">View website</span>
    </a>
  );
}
