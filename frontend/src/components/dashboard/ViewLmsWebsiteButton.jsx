'use client';

import { useDashboard } from '@/app/dashboard/DashboardContext';
import { getStorefrontUrl } from '@/lib/storefrontUrl';

export default function ViewLmsWebsiteButton({ compact = false }) {
  const { currentLms } = useDashboard();
  const websiteUrl = getStorefrontUrl(currentLms);

  if (!websiteUrl) {
    return null;
  }

  return (
    <a
      href={websiteUrl}
      target="_blank"
      rel="noopener noreferrer"
      title={`Open ${currentLms.name} website`}
      aria-label={`View ${currentLms.name} website`}
      className="flex shrink-0 items-center justify-center gap-2 rounded-lg border border-brand-gold/50 bg-brand-gold/5 px-3 py-2 font-display text-sm font-semibold text-brand-gold transition hover:-translate-y-0.5 hover:bg-brand-gold/10 hover:shadow-[0_8px_24px_rgba(255,215,0,0.15)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold"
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
      <span className={compact ? 'hidden sm:inline' : ''}>View website</span>
    </a>
  );
}
