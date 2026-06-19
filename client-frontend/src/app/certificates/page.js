'use client';

import { useEffect, useState } from 'react';
import StudentShell from '@/components/StudentShell';
import { getMyCertificates, API_BASE_URL } from '@/lib/api';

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
      <div className="site-learn-head">
        <h1>Certificates</h1>
        <p>Certificates you’ve earned by completing courses.</p>
      </div>

      {error ? <p className="site-form-error">{error}</p> : null}

      {!certs ? (
        <p className="site-progress-label">Loading…</p>
      ) : certs.length === 0 ? (
        <p className="site-progress-label">
          No certificates yet — finish a course to earn one.
        </p>
      ) : (
        <div className="site-course-grid-2">
          {certs.map((cert) => (
            <div key={cert.id} className="site-learn-card">
              <div className="site-learn-card-body">
                <h3>{cert.courseTitle || 'Course certificate'}</h3>
                {cert.status === 'issued' ? (
                  <>
                    <p>Issued {cert.issuedAt ? new Date(cert.issuedAt).toLocaleDateString() : ''}</p>
                    <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
                      <a
                        className="site-button site-button-primary"
                        href={fileHref(cert.fileUrl)}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Download PDF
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
