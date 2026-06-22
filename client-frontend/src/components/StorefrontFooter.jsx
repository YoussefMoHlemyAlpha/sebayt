import Link from 'next/link';
import { assetUrl } from '@/lib/theme';

export default function StorefrontFooter({ lms, commerceEnabled = true, signedIn = false }) {
  const content = lms.metaData?.website?.content || {};

  return (
    <footer className="site-footer">
      <div>
        <Link href="/" className="site-logo compact">
          {lms.logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={assetUrl(lms.logo)} alt="" />
          ) : (
            <span>{(lms.name || '?').slice(0, 1).toUpperCase()}</span>
          )}
          <strong className="site-logo-name compact">{lms.name}</strong>
        </Link>
        {content.footerTagline ? <p>{content.footerTagline}</p> : null}
      </div>

      <div>
        <strong>Explore</strong>
        <Link href="/courses">Courses</Link>
        {commerceEnabled && lms.catalog?.platformFromPrice !== null &&
        lms.catalog?.platformFromPrice !== undefined ? <Link href="/pricing">Plans</Link> : null}
        <Link href="/verify">Verify certificate</Link>
      </div>

      <div>
        <strong>{signedIn ? 'Your account' : 'Get started'}</strong>
        {signedIn ? (
          <>
            <Link href="/learn">My learning</Link>
            <Link href="/certificates">Certificates</Link>
            <Link href="/profile">Profile</Link>
          </>
        ) : (
          <>
            <Link href="/login">Sign in</Link>
            <Link href="/signup">Create account</Link>
          </>
        )}
      </div>

      <p className="site-powered">Powered by SEBAYT</p>
    </footer>
  );
}
