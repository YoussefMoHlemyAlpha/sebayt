'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import SiteShell from '@/components/SiteShell';
import BuyBox from '@/components/BuyBox';
import { getCourseDetail } from '@/lib/api';
import { assetUrl } from '@/lib/theme';
import { formatPrice } from '@/lib/format';

function UpsellModule({ upsells, currency }) {
  if (!upsells || upsells.length === 0) return null;

  const href = (u) =>
    u.type === 'Bundle' ? `/bundles/${u.id}` : u.type === 'Category' ? `/categories/${u.id}` : '/pricing';

  return (
    <section className="site-upsell">
      <h2>Get more for less</h2>
      <div className="site-upsell-grid">
        {upsells.map((u) => (
          <Link key={`${u.type}:${u.id || 'platform'}`} href={href(u)} className="site-upsell-card">
            <span className="site-upsell-kind">{u.type}</span>
            <strong>{u.name}</strong>
            {u.type === 'Bundle' ? <span>{u.courseCount} courses</span> : null}
            {u.type === 'Platform' ? <span>Access everything</span> : null}
            <span className="site-upsell-price">from {formatPrice(u.cheapestPrice, currency)}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}

function CourseDetail({ tenant, token, commerceEnabled }) {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    getCourseDetail(tenant, id, token)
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

  const { course } = data;

  return (
    <main className="site-detail">
      <div className="site-detail-main">
        <p className="site-eyebrow">{course.category || 'Course'}</p>
        <h1>{course.title}</h1>
        <p className="site-detail-instructor">By {course.instructor || 'Academy instructor'}</p>
        <div className="site-detail-media">
          {course.thumbnail ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={assetUrl(course.thumbnail)} alt="" />
          ) : (
            <div className="site-image-placeholder"><span>{course.title.slice(0, 1)}</span></div>
          )}
        </div>
        <p className="site-detail-description">{course.description}</p>

        {course.sections && course.sections.length > 0 ? (
          <div className="site-detail-curriculum">
            <h2>What you’ll cover</h2>
            <ol>
              {course.sections.map((s, i) => (
                <li key={i}>
                  <span className="site-section-type">{s.type}</span>
                  {s.title}
                </li>
              ))}
            </ol>
          </div>
        ) : null}

        {course.prerequisites && course.prerequisites.length > 0 ? (
          <div className="site-detail-curriculum">
            <h2>Before you start</h2>
            <p className="site-progress-label">
              Complete {course.prerequisites.length === 1 ? 'this course' : 'these courses'} first to
              unlock the lessons — you can still enrol any time.
            </p>
            <ol>
              {course.prerequisites.map((p) => (
                <li key={p.id}>
                  <Link href={`/courses/${p.id}`}>{p.title}</Link>
                </li>
              ))}
            </ol>
          </div>
        ) : null}

        <UpsellModule upsells={data.upsells} currency={data.currency} />
      </div>

      <aside className="site-detail-aside">
        <BuyBox
          commerceEnabled={commerceEnabled && data.commerceEnabled}
          currency={data.currency}
          plans={data.plans}
          eligibility={data.eligibility}
          assetType="Course"
          courseId={course.id}
        />
      </aside>
    </main>
  );
}

export default function CourseDetailPage() {
  return <SiteShell>{(ctx) => <CourseDetail {...ctx} />}</SiteShell>;
}
