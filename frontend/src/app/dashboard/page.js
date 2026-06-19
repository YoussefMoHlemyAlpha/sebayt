'use client';

import { useDashboard } from './DashboardContext';
import ViewLmsWebsiteButton from '@/components/dashboard/ViewLmsWebsiteButton';

const setupItems = [
  { label: 'Brand identity', status: 'Ready' },
  { label: 'Registration fields', status: 'Default' },
  { label: 'Payment gateway', status: 'Pending' },
  { label: 'First course', status: 'Pending' }
];

export default function DashboardPage() {
  const { currentLms, session } = useDashboard();

  if (!currentLms) {
    return (
      <div className="glass-panel rounded-2xl p-8 text-center">
        <h2 className="font-display text-2xl font-bold text-white">No LMS yet</h2>
        <p className="mt-2 text-gray-400">
          Use the switcher in the sidebar to create your first academy.
        </p>
      </div>
    );
  }

  const isOwner = currentLms.accountType === 'owner';

  return (
    <>
      <header className="flex flex-col gap-5 border-b border-brand-blue-lighter/60 pb-6 md:flex-row md:items-center md:justify-between">
        <div>
          <p className="text-sm font-medium capitalize text-brand-gold">
            {currentLms.roleName || currentLms.accountType || 'Member'} dashboard
          </p>
          <h1 className="mt-2 font-display text-3xl font-extrabold text-white md:text-5xl">
            {currentLms.name}
          </h1>
          <p className="mt-2 text-gray-400">{currentLms.domain}</p>
        </div>
        <ViewLmsWebsiteButton />
      </header>

      <div className="mt-8 grid gap-5 md:grid-cols-3">
        {[
          ['Workspace', 'Active', 'text-green-300'],
          ['Currency', currentLms.currency || 'USD', 'text-brand-gold'],
          ['Your access', isOwner ? 'Full access' : `${currentLms.permissions.length} permissions`, 'text-blue-200']
        ].map(([label, value, color]) => (
          <div key={label} className="glass-panel rounded-xl p-5">
            <p className="text-sm text-gray-400">{label}</p>
            <p className={`mt-3 font-display text-2xl font-bold ${color}`}>{value}</p>
          </div>
        ))}
      </div>

      <div className="mt-8 grid gap-6 xl:grid-cols-[1fr_24rem]">
        <div className="glass-panel gold-ring rounded-2xl p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm text-gray-400">Launch readiness</p>
              <h2 className="font-display text-2xl font-bold text-white">Academy foundation</h2>
            </div>
            <span className="rounded-full border border-brand-gold/30 bg-brand-gold/10 px-3 py-1 text-sm text-brand-gold">
              50% ready
            </span>
          </div>

          <div className="mt-6 space-y-3">
            {setupItems.map((item, index) => (
              <div
                key={item.label}
                className="flex items-center justify-between rounded-xl border border-brand-blue-lighter/70 bg-brand-blue/45 p-4"
              >
                <div className="flex items-center gap-3">
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-lg font-bold ${
                      index < 2 ? 'bg-brand-gold text-brand-blue' : 'bg-brand-blue-lighter text-gray-300'
                    }`}
                  >
                    {index + 1}
                  </span>
                  <p className="font-medium text-white">{item.label}</p>
                </div>
                <span className="text-sm text-gray-400">{item.status}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-6">
          <p className="text-sm text-gray-400">Signed in as</p>
          <div className="mt-4 flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-brand-blue-lighter font-display font-bold text-brand-gold">
              {(session.admin.name || '?').slice(0, 1).toUpperCase()}
            </span>
            <div className="min-w-0">
              <p className="truncate font-display font-semibold text-white">{session.admin.name}</p>
              <p className="truncate text-sm text-gray-400">{session.admin.email}</p>
            </div>
          </div>

          <div className="mt-6 rounded-2xl border border-brand-blue-lighter bg-brand-blue p-5">
            <p className="text-sm text-gray-400">Brand preview</p>
            <div className="mt-4 flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-gold font-display font-bold text-brand-blue">
                {currentLms.name.slice(0, 1).toUpperCase()}
              </span>
              <div>
                <p className="font-display font-bold text-white">{currentLms.name}</p>
                <p className="text-xs text-gray-500">Student portal</p>
              </div>
            </div>
            <div className="mt-4 h-2 rounded-full bg-brand-blue-lighter">
              <div className="h-full w-2/3 rounded-full bg-brand-gold"></div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
