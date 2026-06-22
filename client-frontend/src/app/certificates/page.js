'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import StudentShell from '@/components/StudentShell';
import { getMyCertificates, API_BASE_URL } from '@/lib/api';
import AccountNav from '@/components/AccountNav';

const fileHref = (url) => {
  if (!url || url.startsWith('http')) {
    return url || '#';
  }
  return `${API_BASE_URL.replace(/\/api\/?$/, '')}${url}`;
};

function Certificates({ tenant, token }) {
  const [certs, setCerts] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    getMyCertificates(tenant, token)
      .then(setCerts)
      .catch((e) => setError(e.message || 'Failed to load certificates'));
  }, [tenant, token]);

  return (
    <main className="site-learn">
      <AccountNav />
      <div className="site-learn-head">
        <h1>Certificates</h1>
        <p>Certificates you’ve earned by completing courses.</p>
      </div>

      {error ? <p className="site-form-error">{error}</p> : null}

      {!certs ? (
        <p className="site-progress-label">Loading…</p>
      ) : certs.length === 0 ? (
        <div className="site-cart-empty">
          <h2>No certificates yet</h2>
          <p>Complete an eligible course to earn a certificate here.</p>
          <Link href="/learn" className="site-button site-button-primary">Go to my learning</Link>
        </div>
      ) : (
        <div className="site-course-grid-2">
          {certs.map((cert) => (
            <div key={cert.id} className="site-learn-card">
              <div className="site-learn-card-body">
                <h3>{cert.courseTitle || 'Course certificate'}</h3>
                {cert.status === 'issued' ? (
                  <>
                    <p>Issued {cert.issuedAt ? new Date(cert.issuedAt).toLocaleDateString() : ''}</p>
                    <div className="site-certificate-actions">
                      <a
                        className="site-button site-button-primary"
                        href={fileHref(cert.fileUrl)}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Open certificate
                      </a>
                      {cert.serial ? (
                        <a
                          className="site-button site-button-secondary"
                          href={`/verify/${encodeURIComponent(cert.serial)}`}
                        >
                          Verify
                        </a>
                      ) : null}
                    </div>
                  </>
                ) : cert.status === 'failed' ? (
                  <p>Issue failed — please contact support.</p>
                ) : (
                  <p>Generating your certificate…</p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}

export default function CertificatesPage() {
  return <StudentShell>{(ctx) => <Certificates {...ctx} />}</StudentShell>;
}
