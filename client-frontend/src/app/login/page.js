import { headers } from 'next/headers';
import { cache } from 'react';
import Link from 'next/link';
import { parseTenant } from '@/lib/tenant';
import { getLmsProfile } from '@/lib/api';
import { assetUrl, getThemeStyle, resolveMode } from '@/lib/theme';
import LoginForm from '@/components/LoginForm';

const loadLogin = cache(async () => {
  const headerList = await headers();
  const host = headerList.get('host') || '';
  const { tenant, rootDomain } = parseTenant(host);

  if (!tenant) {
    return { state: 'root', host, rootDomain };
  }

  try {
    const lms = await getLmsProfile(tenant);
    return { state: 'ok', tenant, host, lms };
  } catch (error) {
    return {
      state: error.status === 404 ? 'not-found' : 'error',
      tenant,
      host,
      message: error.message
    };
  }
});

export async function generateMetadata() {
  const result = await loadLogin();

  if (result.state !== 'ok') {
    return { title: 'Sign in' };
  }

  return { title: `Sign in — ${result.lms.name}` };
}

const StatusPage = ({ eyebrow, title, children }) => (
  <main className="status-page">
    <div>
      <p>{eyebrow}</p>
      <h1>{title}</h1>
      <div>{children}</div>
    </div>
  </main>
);

export default async function LoginPage({ searchParams }) {
  const result = await loadLogin();
  const params = await searchParams;
  const requestedNext = String(params?.next || '/');
  const redirectTo = requestedNext.startsWith('/') && !requestedNext.startsWith('//')
    ? requestedNext
    : '/';

  if (result.state === 'root') {
    return (
      <StatusPage eyebrow="SEBAYT storefront" title="No LMS selected">
        Visit an LMS subdomain, such as <code>myschool.{result.rootDomain}:3002</code>.
      </StatusPage>
    );
  }

  if (result.state === 'not-found') {
    return (
      <StatusPage eyebrow={`Tenant: ${result.tenant}`} title="LMS not found">
        No LMS is registered for <code>{result.host}</code>.
      </StatusPage>
    );
  }

  if (result.state === 'error') {
    return (
      <StatusPage eyebrow={`Tenant: ${result.tenant}`} title="Couldn’t load this page">
        {result.message}
      </StatusPage>
    );
  }

  const { lms, tenant } = result;
  const theme = lms.metaData.website.theme;

  return (
    <div
      className="website-shell"
      data-mode={resolveMode(theme)}
      style={getThemeStyle(theme)}
    >
      <main className="site-auth">
        <div className="site-auth-shell">
          <Link href="/" className="site-auth-back">← Back to {lms.name}</Link>
          <div className="site-auth-card">
            <div className="site-auth-head">
              <div className="site-logo">
                {lms.logo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={assetUrl(lms.logo)} alt={`${lms.name} logo`} />
                ) : (
                  <span>{(lms.name || '?').slice(0, 1).toUpperCase()}</span>
                )}
              </div>
              <h1>Welcome back</h1>
              <p>Sign in to continue learning with {lms.name}.</p>
            </div>

            <LoginForm tenant={tenant} redirectTo={redirectTo} />

            <p className="site-auth-alt">
              New here?{' '}
              <Link href={`/signup?next=${encodeURIComponent(redirectTo)}`}>
                Create an account
              </Link>
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
