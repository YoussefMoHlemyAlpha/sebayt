'use client';

import { useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { getTenantFromWindow } from '@/lib/tenant';
import { getLmsProfile, getProfileStatus } from '@/lib/api';
import { getThemeStyle, resolveMode } from '@/lib/theme';
import {
  isStudentSessionValid,
  readStudentSession
} from '@/lib/session';
import StudentNavbar from '@/components/StudentNavbar';
import StorefrontFooter from '@/components/StorefrontFooter';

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
      const timer = window.setTimeout(
        () => setState({ status: 'error', message: 'No LMS selected.' }),
        0
      );
      return () => window.clearTimeout(timer);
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

  return (
    <div
      className="website-shell"
      data-mode={resolveMode(theme)}
      data-layout={lms.metaData.website.layout}
      data-card-style={theme.cardStyle}
      style={getThemeStyle(theme)}
    >
      <a className="site-skip-link" href="#main-content">Skip to main content</a>
      <StudentNavbar lms={lms} commerceEnabled={lms.commerceEnabled !== false} />

      <div id="main-content" className="site-content" tabIndex={-1}>
        {children({ tenant, token: session.token, lms })}
      </div>

      <StorefrontFooter
        lms={lms}
        commerceEnabled={lms.commerceEnabled !== false}
        signedIn
      />
    </div>
  );
}
