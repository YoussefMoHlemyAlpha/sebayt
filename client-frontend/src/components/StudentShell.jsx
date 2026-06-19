'use client';

import { useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import { getTenantFromWindow } from '@/lib/tenant';
import { getLmsProfile, getProfileStatus } from '@/lib/api';
import { getThemeStyle, resolveMode, assetUrl } from '@/lib/theme';
import {
  isStudentSessionValid,
  readStudentSession,
  clearStudentSession
} from '@/lib/session';

/**
 * Themed, auth-guarded wrapper for student learning pages. Applies the LMS
 * admin's theme (--site-* tokens) and a shared header, then renders `children`
 * as a function receiving { tenant, token, lms }.
 */
export default function StudentShell({ children }) {
  const router = useRouter();
  const pathname = usePathname();
  const [state, setState] = useState({ status: 'loading' });

  useEffect(() => {
    if (!isStudentSessionValid()) {
      router.replace(`/login?next=${encodeURIComponent(pathname)}`);
      return;
    }

    const { tenant } = getTenantFromWindow();
    if (!tenant) {
      setState({ status: 'error', message: 'No LMS selected.' });
      return;
    }

    let active = true;
    const session = readStudentSession();
    const token = session ? session.token : null;

    // Decision 35: if a newly-required field is unfilled, gate access behind the
    // complete-profile step (skip the check on that page itself to avoid a loop).
    const completionGuard =
      token && pathname !== '/complete-profile'
        ? getProfileStatus(tenant, token).catch(() => ({ complete: true }))
        : Promise.resolve({ complete: true });

    completionGuard.then((status) => {
      if (!active) {
        return;
      }
      if (status && status.complete === false) {
        router.replace(`/complete-profile?next=${encodeURIComponent(pathname)}`);
        return;
      }
      getLmsProfile(tenant)
        .then((lms) => active && setState({ status: 'ok', lms, tenant }))
        .catch((error) => active && setState({ status: 'error', message: error.message }));
    });

    return () => {
      active = false;
    };
  }, [router, pathname]);

  if (state.status === 'loading') {
    return (
      <main className="status-page">
        <div><p>Loading…</p></div>
      </main>
    );
  }

  if (state.status === 'error') {
    return (
      <main className="status-page">
        <div>
          <p>Learning</p>
          <h1>Couldn’t load</h1>
          <div>{state.message}</div>
        </div>
      </main>
    );
  }

  const { lms, tenant } = state;
  const theme = lms.metaData.website.theme;
  const session = readStudentSession();

  const signOut = () => {
    clearStudentSession();
    router.replace('/');
    router.refresh();
  };

  return (
    <div className="website-shell" data-mode={resolveMode(theme)} style={getThemeStyle(theme)}>
      <header className="site-header">
        <Link href="/" className="site-logo">
          {lms.logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={assetUrl(lms.logo)} alt={`${lms.name} logo`} />
          ) : (
            <span>{(lms.name || '?').slice(0, 1).toUpperCase()}</span>
          )}
          <strong className="site-logo-name">{lms.name}</strong>
        </Link>
        <nav aria-label="Learning navigation">
          <Link href="/learn">My learning</Link>
          <Link href="/certificates">Certificates</Link>
        </nav>
        <div className="site-header-actions">
          <Link href="/profile">{session?.student?.name || 'My profile'}</Link>
          <button type="button" className="site-button site-button-secondary" onClick={signOut}>
            Sign out
          </button>
        </div>
      </header>

      {children({ tenant, token: session.token, lms })}
    </div>
  );
}
