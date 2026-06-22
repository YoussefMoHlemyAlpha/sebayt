'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import SiteShell from '@/components/SiteShell';
import BuyBox from '@/components/BuyBox';
import { getBundleDetail } from '@/lib/api';
import { assetUrl } from '@/lib/theme';

function BundleDetail({ tenant, token, commerceEnabled }) {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    getBundleDetail(tenant, id, token)
      .then((d) => active && setData(d))
      .catch((e) => active && setError(e.message));
    return () => {
      active = false;
    };
  }, [tenant, id, token]);

  if (error) {
    return <main className="site-detail"><p className="site-buybox-error">{error}</p></main>;
  }
  if (!data) {
    return <main className="site-detail"><div className="site-skeleton" /></main>;
  }

  const { bundle } = data;

  return (
    <main className="site-detail">
      <div className="site-detail-main">
        <nav className="site-breadcrumb" aria-label="Breadcrumb">
          <Link href="/courses">Explore</Link>
          <span aria-hidden="true">/</span>
          <span>{bundle.name}</span>
        </nav>
        <p className="site-eyebrow">Bundle</p>
        <h1>{bundle.name}</h1>
        <p className="site-detail-instructor">
          One access plan for {bundle.courses.length} published course
          {bundle.courses.length === 1 ? '' : 's'}.
        </p>

        <section className="site-detail-section">
          <h2>Courses included</h2>
          <div className="site-course-grid-2">
            {bundle.courses.map((c) => (
              <Link key={c.id} href={`/courses/${c.id}`} className="site-learn-card">
                <div className="site-course-image">
                  {c.thumbnail ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={assetUrl(c.thumbnail)} alt="" />
                  ) : (
                    <div className="site-image-placeholder"><span>{c.title.slice(0, 1)}</span></div>
                  )}
                </div>
                <div className="site-course-content">
                  {c.instructor ? <p>{c.instructor}</p> : null}
                  <h3>{c.title}</h3>
                  <span className="site-course-action">View course</span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      </div>

      <aside className="site-detail-aside">
        <p className="site-detail-purchase-heading">Choose bundle access</p>
        <BuyBox
          commerceEnabled={commerceEnabled && data.commerceEnabled}
          currency={data.currency}
          plans={data.plans}
          eligibility={data.eligibility}
          assetType="Bundle"
        />
      </aside>
    </main>
  );
}

export default function BundleDetailPage() {
  return <SiteShell>{(ctx) => <BundleDetail {...ctx} />}</SiteShell>;
}
