'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import SiteShell from '@/components/SiteShell';

function VerifyForm() {
  const router = useRouter();
  const [serial, setSerial] = useState('');

  const submit = (event) => {
    event.preventDefault();
    const trimmed = serial.trim();
    if (trimmed) {
      router.push(`/verify/${encodeURIComponent(trimmed)}`);
    }
  };

  return (
    <main className="site-verify">
      <div className="site-verify-head">
        <h1>Verify a certificate</h1>
        <p>Enter the certificate serial printed on the document to confirm it’s genuine.</p>
      </div>

      <form className="site-verify-form" onSubmit={submit}>
        <input
          className="site-input"
          value={serial}
          onChange={(event) => setSerial(event.target.value)}
          placeholder="CERT-XXXX-XXXX-XXXX"
          aria-label="Certificate serial"
        />
        <button type="submit" className="site-button site-button-primary">
          Verify
        </button>
      </form>
    </main>
  );
}

export default function VerifyIndexPage() {
  return <SiteShell>{() => <VerifyForm />}</SiteShell>;
}
