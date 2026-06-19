'use client';

/**
 * Public, themed storefront shell for the buying-flow pages (course/bundle/
 * category detail, pricing, cart, checkout, orders). Applies the LMS admin's
 * theme (--site-* tokens, Decision: admin-controlled theming) and renders the
 * shared header (logo, nav, cart, auth) + footer.
 *
 * Pass `requireAuth` for pages that need a logged-in student (cart/checkout/
 * orders) — it redirects to /login?next=… when there is no valid session.
 *
 * `children` is a render function: ({ tenant, lms, token, commerceEnabled }).
 */

import { useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import { getTenantFromWindow } from '@/lib/tenant';
import { getLmsProfile } from '@/lib/api';
import { getThemeStyle, resolveMode, assetUrl } from '@/lib/theme';
import { isStudentSessionValid, readStudentSession } from '@/lib/session';
import StudentHeaderActions from '@/components/StudentHeaderActions';
import MiniCart from '@/components/MiniCart';

export default function SiteShell({ children, requireAuth = false }) {
  const router = useRouter();
  const pathname = usePathname();
  const [state, setState] = useState({ status: 'loading' });

  useEffect(() => {
    if (requireAuth && !isStudentSessionValid()) {
      router.replace(`/login?next=${encodeURIComponent(pathname)}`);
      return;
    }

    const { tenant } = getTenantFromWindow();
    if (!tenant) {
      setState({ status: 'error', message: 'No LMS selected.' });
      return;
    }

    getLmsProfile(tenant)
      .then((lms) => setState({ status: 'ok', lms, tenant }))
      .catch((error) => setState({ status: 'error', message: error.message }));
  }, [router, pathname, requireAuth]);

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
          <p>Storefront</p>
          <h1>Couldn’t load</h1>
          <div>{state.message}</div>
        </div>
      </main>
    );
  }

  const { lms, tenant } = state;
  const theme = lms.metaData.website.theme;
  const session = readStudentSession();
  const token = session && session.token ? session.token : null;
  const commerceEnabled = lms.commerceEnabled !== false;

  return (
    <div
      className="website-shell"
      data-mode={resolveMode(theme)}
      data-card-style={theme.cardStyle}
      style={getThemeStyle(theme)}
    >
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
        <nav aria-label="Storefront navigation">
          <Link href="/courses">Courses</Link>
          {commerceEnabled ? <Link href="/pricing">Pricing</Link> : null}
        </nav>
        <div className="site-header-actions">
          <MiniCart commerceEnabled={commerceEnabled} />
          <StudentHeaderActions />
        </div>
      </header>

      {children({ tenant, lms, token, commerceEnabled })}

      <footer className="site-footer">
        <div>
          <Link href="/" className="site-logo compact">
            <strong className="site-logo-name compact">{lms.name}</strong>
          </Link>
          <p>Learning that feels clear, useful, and built around your progress.</p>
        </div>
        <div>
          <strong>Explore</strong>
          <Link href="/courses">Courses</Link>
          {commerceEnabled ? <Link href="/pricing">Pricing</Link> : null}
        </div>
        <div>
          <strong>Account</strong>
          <Link href="/learn">My learning</Link>
          <Link href="/orders">Order history</Link>
          <Link href="/profile">My profile</Link>
        </div>
        <p className="site-powered">Powered by SEBAYT</p>
      </footer>
    </div>
  );
}
