'use client';

import { use } from 'react';
import Link from 'next/link';
import SiteShell from '@/components/SiteShell';

function Success({ tx }) {
  return (
    <main className="site-cart">
      <div className="site-cart-empty">
        <p className="site-eyebrow">Payment complete</p>
        <h1>You’re enrolled 🎉</h1>
        <p>Your purchase was successful and your access is ready.</p>
        {tx ? <p className="site-buybox-note">Receipt reference: {tx}</p> : null}
        <div className="site-buybox-actions">
          <Link href="/learn" className="site-button site-button-primary">Start learning</Link>
          <Link href="/orders" className="site-button site-button-secondary">View order history</Link>
        </div>
      </div>
    </main>
  );
}

export default function CheckoutSuccessPage({ searchParams }) {
  const params = use(searchParams);
  const tx = String(params?.tx || '');
  return <SiteShell requireAuth>{() => <Success tx={tx} />}</SiteShell>;
}
