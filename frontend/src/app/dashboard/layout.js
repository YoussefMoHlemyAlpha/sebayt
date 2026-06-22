'use client';

import { useState, useEffect } from 'react';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { DashboardProvider, useDashboard } from './DashboardContext';
import LmsSwitcher from '@/components/dashboard/LmsSwitcher';
import NotificationBell from '@/components/dashboard/NotificationBell';
import EmptyWorkspace from '@/components/dashboard/EmptyWorkspace';
import ViewLmsWebsiteButton from '@/components/dashboard/ViewLmsWebsiteButton';

const navItems = [
  { label: 'Overview', href: '/dashboard' },
  { label: 'Team & Roles', href: '/dashboard/team' },
  { label: 'Courses', href: '/dashboard/courses' },
  { label: 'Bundles', href: '/dashboard/bundles' },
  { label: 'Categories', href: '/dashboard/categories' },
  { label: 'Instructors', href: '/dashboard/instructors' },
  { label: 'Media', href: '/dashboard/media' },
  { label: 'Quizzes', href: '/dashboard/quizzes' },
  { label: 'Grading', href: '/dashboard/grading' },
  { label: 'Certificates', href: '/dashboard/certificates' },
  { label: 'Students', href: '/dashboard/students' },
  { label: 'Registration', href: '/dashboard/registration' },
  { label: 'Pricing & Plans', href: '/dashboard/monetization' },
  { label: 'Coupons', href: '/dashboard/coupons' },
  { label: 'Transactions', href: '/dashboard/transactions' },
  { label: 'Extension Requests', href: '/dashboard/extension-requests' },
  { label: 'Payments', href: '/dashboard/payments' },
  { label: 'Website Design', href: '/dashboard/settings' }
];

function Shell({ children }) {
  const pathname = usePathname();
  const { session, lmsList, currentLms, loading, error, logout } = useDashboard();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-brand-blue">
        <div className="glass-panel rounded-xl px-6 py-4 text-brand-gold opacity-0">Loading...</div>
      </main>
    );
  }

  if (!session) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-brand-blue">
        <div className="glass-panel rounded-xl px-6 py-4 text-brand-gold">Redirecting…</div>
      </main>
    );
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-brand-blue">
        <div className="glass-panel rounded-xl px-6 py-4 text-brand-gold">Loading workspace…</div>
      </main>
    );
  }

  // No LMS yet → onboarding view with minimal chrome (no sidebar/switcher/nav).
  if (lmsList.length === 0) {
    return (
      <main className="relative min-h-screen overflow-hidden bg-brand-blue text-white">
        <div className="absolute -top-44 left-1/2 h-[34rem] w-[34rem] -translate-x-1/2 rounded-full bg-brand-gold/10 blur-[150px]"></div>
        <div className="absolute bottom-0 right-0 h-[30rem] w-[30rem] rounded-full bg-blue-500/10 blur-[130px]"></div>

        <header className="relative z-10 mx-auto flex max-w-6xl items-center justify-between px-5 py-5 sm:px-8">
          <Link href="/" className="flex items-center gap-2.5 font-display text-xl font-bold">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-brand-gold to-brand-gold-dark text-brand-blue">
              <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
              </svg>
            </span>
            <span>SEBAYT</span>
          </Link>
          <div className="flex items-center gap-3">
            <NotificationBell />
            <button onClick={logout} className="btn-secondary px-4 py-2 text-sm">Sign Out</button>
          </div>
        </header>

        <div className="relative z-10 px-5 py-10 sm:px-8 lg:py-16">
          {error ? (
            <p className="mx-auto mb-6 max-w-5xl rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
              {error}
            </p>
          ) : null}
          <EmptyWorkspace />
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-brand-blue text-white">
      <div className="grid min-h-screen lg:grid-cols-[18rem_minmax(0,1fr)]">
        <aside className="flex flex-col border-r border-brand-blue-lighter/60 bg-brand-blue-light/55 px-5 py-6">
          <Link href="/" className="mb-6 flex items-center gap-2.5 font-display text-xl font-bold">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-brand-gold to-brand-gold-dark text-brand-blue">
              <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
              </svg>
            </span>
            <span>SEBAYT</span>
          </Link>

          {/* LMS selector */}
          <LmsSwitcher />

          <nav className="mt-6 flex-1 space-y-1.5">
            {navItems.map((item) => {
              const active =
                item.href === '/dashboard'
                  ? pathname === '/dashboard'
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`block rounded-lg px-4 py-2.5 font-medium transition ${
                    active
                      ? 'bg-brand-gold text-brand-blue'
                      : 'text-gray-300 hover:bg-brand-blue-lighter/60 hover:text-white'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <button onClick={logout} className="btn-secondary mt-4 py-2.5 text-sm">
            Sign Out
          </button>
        </aside>

        <section className="relative min-w-0 overflow-hidden">
          <div className="absolute -top-44 right-10 h-[32rem] w-[32rem] rounded-full bg-brand-gold/10 blur-[140px]"></div>
          <div className="absolute bottom-0 left-1/3 h-[30rem] w-[30rem] rounded-full bg-blue-500/10 blur-[130px]"></div>

          {/* Top bar with notifications */}
          <div className="relative z-10 flex items-center justify-between gap-4 border-b border-brand-blue-lighter/60 px-5 py-4 sm:px-8 lg:px-10">
            <p className="min-w-0 truncate text-sm text-gray-400">
              {currentLms ? (
                <>
                  <span className="text-gray-500">Workspace · </span>
                  <span className="font-medium text-white">{currentLms.name}</span>
                </>
              ) : (
                'No LMS selected'
              )}
            </p>
            <div className="flex items-center gap-3">
              <ViewLmsWebsiteButton compact />
              <NotificationBell />
              <div className="hidden text-right sm:block">
                <p className="font-display text-sm font-semibold text-white">{session.admin.name}</p>
                <p className="text-xs text-gray-400">{session.admin.email}</p>
              </div>
            </div>
          </div>

          <div className="relative z-10 px-5 py-6 sm:px-8 lg:px-10">
            {error ? (
              <p className="mb-6 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
                {error}
              </p>
            ) : null}
            {children}
          </div>
        </section>
      </div>
    </main>
  );
}

export default function DashboardLayout({ children }) {
  return (
    <DashboardProvider>
      <Shell>{children}</Shell>
    </DashboardProvider>
  );
}
