'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import SiteShell from '@/components/SiteShell';
import BuyBox from '@/components/BuyBox';
import { getCategoryDetail } from '@/lib/api';
import { assetUrl } from '@/lib/theme';

function CategoryDetail({ tenant, token, commerceEnabled }) {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    getCategoryDetail(tenant, id, token)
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

  const { category } = data;
  const hasPlans = data.plans && data.plans.length > 0;

  return (
    <main className="site-detail">
      <div className="site-detail-main">
        <p className="site-eyebrow">Category</p>
        <h1>{category.name}</h1>
        <p className="site-detail-instructor">{category.courses.length} courses</p>

        <div className="site-course-grid-2">
          {category.courses.map((c) => (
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
                <p>{c.instructor || 'Academy instructor'}</p>
                <h3>{c.title}</h3>
              </div>
            </Link>
          ))}
        </div>
      </div>

      {hasPlans ? (
        <aside className="site-detail-aside">
          <p className="site-buybox-note">Subscribe to {category.name}</p>
          <BuyBox
            commerceEnabled={commerceEnabled && data.commerceEnabled}
            currency={data.currency}
            plans={data.plans}
            eligibility={data.eligibility}
            assetType="Category"
          />
        </aside>
      ) : null}
    </main>
  );
}

export default function CategoryDetailPage() {
  return <SiteShell>{(ctx) => <CategoryDetail {...ctx} />}</SiteShell>;
}
