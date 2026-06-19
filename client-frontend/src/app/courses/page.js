'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import SiteShell from '@/components/SiteShell';
import { getCatalog } from '@/lib/api';
import { assetUrl } from '@/lib/theme';
import { formatPrice } from '@/lib/format';

const PriceTag = ({ commerceEnabled, currency, cheapestPrice, eligibility }) => {
  if (!commerceEnabled) return null;
  if (eligibility && (eligibility.state === 'active' || eligibility.state === 'covered')) {
    return <span className="site-price owned">Owned</span>;
  }
  if (cheapestPrice === null || cheapestPrice === undefined) {
    return <span className="site-price muted">Not for sale</span>;
  }
  if (cheapestPrice <= 0) {
    return <span className="site-price">Free</span>;
  }
  return <span className="site-price">from {formatPrice(cheapestPrice, currency)}</span>;
};

function Catalog({ tenant, token }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    getCatalog(tenant, token)
      .then((d) => active && setData(d))
      .catch((e) => active && setError(e.message));
    return () => {
      active = false;
    };
  }, [tenant, token]);

  if (error) return <main className="site-section"><p className="site-buybox-error">{error}</p></main>;
  if (!data) return <main className="site-section"><div className="site-skeleton" /></main>;

  const commerceEnabled = data.commerceEnabled;

  return (
    <main className="site-section">
      <div className="site-section-heading">
        <div>
          <p className="site-eyebrow">Explore</p>
          <h2>All courses</h2>
        </div>
      </div>

      {data.courses.length === 0 ? (
        <p className="site-buybox-note">No courses published yet.</p>
      ) : (
        <div className="site-course-grid">
          {data.courses.map((course) => (
            <Link key={course.id} href={`/courses/${course.id}`} className="site-course-card">
              <div className="site-course-image">
                {course.thumbnail ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={assetUrl(course.thumbnail)} alt="" />
                ) : (
                  <div className="site-image-placeholder"><span>{course.title.slice(0, 1)}</span></div>
                )}
                <span className="site-course-badge">{course.category || 'Course'}</span>
              </div>
              <div className="site-course-content">
                <p>{course.instructor || 'Academy instructor'}</p>
                <h3>{course.title}</h3>
                <span>{course.description}</span>
                <div className="site-course-meta">
                  <span>{course.lessons || 0} lessons</span>
                  <PriceTag commerceEnabled={commerceEnabled} currency={data.currency} cheapestPrice={course.cheapestPrice} eligibility={course.eligibility} />
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}

      {data.bundles && data.bundles.length > 0 ? (
        <>
          <div className="site-section-heading">
            <div>
              <p className="site-eyebrow">Save with</p>
              <h2>Bundles</h2>
            </div>
          </div>
          <div className="site-course-grid">
            {data.bundles.map((bundle) => (
              <Link key={bundle.id} href={`/bundles/${bundle.id}`} className="site-course-card">
                <div className="site-course-content">
                  <p>Bundle</p>
                  <h3>{bundle.name}</h3>
                  <div className="site-course-meta">
                    <span>{bundle.courseCount} courses</span>
                    <PriceTag commerceEnabled={commerceEnabled} currency={data.currency} cheapestPrice={bundle.cheapestPrice} eligibility={bundle.eligibility} />
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </>
      ) : null}

      {data.categories && data.categories.length > 0 ? (
        <>
          <div className="site-section-heading">
            <div>
              <p className="site-eyebrow">Browse</p>
              <h2>Categories</h2>
            </div>
          </div>
          <div className="site-category-grid">
            {data.categories.map((category, index) => (
              <Link key={category.id} href={`/categories/${category.id}`} className="site-category-card">
                {category.photo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={assetUrl(category.photo)} alt="" />
                ) : (
                  <span className="site-category-icon">{['✦', '⌁', '◇', '↗'][index % 4]}</span>
                )}
                <div>
                  <h3>{category.name}</h3>
                  <PriceTag commerceEnabled={commerceEnabled} currency={data.currency} cheapestPrice={category.cheapestPrice} eligibility={category.eligibility} />
                </div>
                <span aria-hidden="true">→</span>
              </Link>
            ))}
          </div>
        </>
      ) : null}
    </main>
  );
}

export default function CoursesPage() {
  return <SiteShell>{(ctx) => <Catalog {...ctx} />}</SiteShell>;
}
