'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import SiteShell from '@/components/SiteShell';
import { getOrders } from '@/lib/api';
import { formatPrice } from '@/lib/format';
import AccountNav from '@/components/AccountNav';

function Orders({ tenant, token }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    getOrders(tenant, token)
      .then((d) => active && setData(d))
      .catch((e) => active && setError(e.message));
    return () => {
      active = false;
    };
  }, [tenant, token]);

  if (error) return <main className="site-section"><p className="site-buybox-error">{error}</p></main>;
  if (!data) return <main className="site-section"><div className="site-skeleton" /></main>;

  return (
    <main className="site-section">
      <AccountNav />
      <div className="site-section-heading">
        <div>
          <p className="site-eyebrow">Account</p>
          <h2>Order history</h2>
        </div>
      </div>

      {data.orders.length === 0 ? (
        <div className="site-cart-empty">
          <p>No orders yet.</p>
          <Link href="/courses" className="site-button site-button-primary">Browse courses</Link>
        </div>
      ) : (
        <div className="site-orders">
          {data.orders.map((order) => (
            <article key={order.gatewayTransactionId} className="site-order">
              <header className="site-order-head">
                <div>
                  <strong>{new Date(order.date).toLocaleDateString()}</strong>
                  <span className="site-order-ref">
                    Order reference: {order.gatewayTransactionId}
                  </span>
                </div>
                <div className="site-order-status">
                  {order.refunded ? <span className="site-badge refunded">Refunded</span> : <span className="site-badge">Completed</span>}
                  <strong>{formatPrice(order.total, order.currency)}</strong>
                </div>
              </header>
              <ul className="site-order-items">
                {order.items.map((item) => (
                  <li key={item.transactionId}>
                    <span>{item.assetName}</span>
                    <span>
                      {item.status === 'refunded' ? <em className="site-badge refunded">Refunded</em> : null}
                      {item.amount <= 0 ? 'Free' : formatPrice(item.amount, order.currency)}
                    </span>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      )}

      {data.startLearningCourseId ? (
        <div className="site-buybox-actions">
          <Link href="/learn" className="site-button site-button-primary">Start learning</Link>
        </div>
      ) : null}
    </main>
  );
}

export default function OrdersPage() {
  return <SiteShell requireAuth>{(ctx) => <Orders {...ctx} />}</SiteShell>;
}
