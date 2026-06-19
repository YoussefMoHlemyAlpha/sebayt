'use client';

import { use, useEffect, useState } from 'react';
import Link from 'next/link';
import SiteShell from '@/components/SiteShell';
import { verifyCertificate } from '@/lib/api';

const formatDate = (value) =>
  value ? new Date(value).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }) : '';

function VerifyResult({ tenant, serial }) {
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    verifyCertificate(tenant, serial)
      .then((data) => active && setResult(data))
      .catch((e) => active && setError(e.message || 'Verification failed'));
    return () => {
      active = false;
    };
  }, [tenant, serial]);

  const status = result ? result.status : null;

  return (
    <main className="site-verify">
      <div className="site-verify-head">
        <h1>Certificate verification</h1>
        <p>
          Serial <span className="site-verify-serial">{serial}</span>
        </p>
      </div>

      {error ? <p className="site-form-error">{error}</p> : null}

      {!result && !error ? (
        <p className="site-progress-label">Checking…</p>
      ) : null}

      {status === 'valid' ? (
        <div className="site-verify-card" data-result="valid">
          <span className="site-verify-badge" data-result="valid">Valid</span>
          <h2>{result.holderName}</h2>
          <p className="site-verify-course">{result.courseTitle}</p>
          {result.instructorName ? (
            <p className="site-verify-meta">Instructor: {result.instructorName}</p>
          ) : null}
          <p className="site-verify-meta">Issued {formatDate(result.issuedAt)}</p>
        </div>
      ) : null}

      {status === 'revoked' ? (
        <div className="site-verify-card" data-result="revoked">
          <span className="site-verify-badge" data-result="revoked">Revoked</span>
          <h2>{result.holderName}</h2>
          <p className="site-verify-course">{result.courseTitle}</p>
          <p className="site-verify-meta">
            This certificate was revoked and is no longer valid.
          </p>
        </div>
      ) : null}

      {status === 'not_found' ? (
        <div className="site-verify-card" data-result="notfound">
          <span className="site-verify-badge" data-result="notfound">Not found</span>
          <h2>No matching certificate</h2>
          <p className="site-verify-meta">
            We couldn’t find a certificate with this serial. Check the code and try again.
          </p>
        </div>
      ) : null}

      <p className="site-verify-foot">
        <Link href="/verify">Verify another certificate</Link>
      </p>
    </main>
  );
}

export default function VerifyPage({ params }) {
  const { serial } = use(params);
  return <SiteShell>{({ tenant }) => <VerifyResult tenant={tenant} serial={serial} />}</SiteShell>;
}
