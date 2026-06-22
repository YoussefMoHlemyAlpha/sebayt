import { cache } from 'react';
import { headers } from 'next/headers';
import ProfileForm from '@/components/ProfileForm';
import { getLmsProfile, getRegistrationFields } from '@/lib/api';
import { parseTenant } from '@/lib/tenant';
import { getThemeStyle, resolveMode } from '@/lib/theme';
import StudentNavbar from '@/components/StudentNavbar';
import StorefrontFooter from '@/components/StorefrontFooter';
import AccountNav from '@/components/AccountNav';

const loadProfilePage = cache(async () => {
  const headerList = await headers();
  const host = headerList.get('host') || '';
  const { tenant, rootDomain } = parseTenant(host);

  if (!tenant) {
    return { state: 'root', host, rootDomain };
  }

  try {
    const [lms, fields] = await Promise.all([
      getLmsProfile(tenant),
      getRegistrationFields(tenant)
    ]);
    return { state: 'ok', tenant, host, lms, fields };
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
  const result = await loadProfilePage();
  return {
    title: result.state === 'ok' ? `My profile — ${result.lms.name}` : 'My profile'
  };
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

export default async function ProfilePage() {
  const result = await loadProfilePage();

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

  const { lms, tenant, fields } = result;
  const theme = lms.metaData.website.theme;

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
      <main id="main-content" className="site-profile" tabIndex={-1}>
        <div className="site-profile-shell">
          <AccountNav />
          <div className="site-profile-card">
            <div className="site-profile-head">
              <div>
                <p className="site-eyebrow">Student account</p>
                <h1>My profile</h1>
                <p>Keep your account information up to date.</p>
              </div>
            </div>

            <ProfileForm tenant={tenant} fields={fields} />
          </div>
        </div>
      </main>
      <StorefrontFooter
        lms={lms}
        commerceEnabled={lms.commerceEnabled !== false}
        signedIn
      />
    </div>
  );
}
