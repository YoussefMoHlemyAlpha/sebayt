'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import SiteShell from '@/components/SiteShell';
import BuyBox from '@/components/BuyBox';
import CourseCard from '@/components/CourseCard';
import { getCategoryDetail } from '@/lib/api';
import { assetUrl } from '@/lib/theme';
import '@/app/courses/[id]/course-reference.css';

function CategoryDetail({ tenant, token, commerceEnabled }) {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('newest');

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

  const normalizedQuery = query.trim().toLowerCase();
  const filteredCourses = category.courses
    .filter((course) => {
      if (!normalizedQuery) return true;
      return [course.title, course.description, course.instructor]
        .some((value) => String(value || '').toLowerCase().includes(normalizedQuery));
    })
    .sort((left, right) => {
      if (sort === 'title') {
        return left.title.localeCompare(right.title);
      }
      if (sort === 'price-low') {
        const leftPrice = left.cheapestPrice ?? Number.POSITIVE_INFINITY;
        const rightPrice = right.cheapestPrice ?? Number.POSITIVE_INFINITY;
        return leftPrice - rightPrice;
      }
      return 0; // newest/default
    });

  return (
    <main className="site-cp">
      <section className="site-cp-hero">
        <nav className="site-cp-breadcrumb" aria-label="Breadcrumb">
          <Link href="/courses">Explore</Link>
          <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>
          <span>{category.name}</span>
        </nav>
        <p className="site-eyebrow">Category</p>
        <h1>{category.name}</h1>
        <p className="site-cp-lead">
          {category.description || `Explore ${category.courses.length} course${category.courses.length === 1 ? '' : 's'} in this learning path.`}
        </p>
      </section>

      <div className={hasPlans ? "site-cp-grid" : ""}>
        <div className={hasPlans ? "site-cp-main" : ""}>
          <div className="site-catalog-tools" aria-label="Course filters">
            <label className="site-catalog-search">
              <span>Search courses</span>
              <input
                className="site-input"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Course, instructor, or topic"
              />
            </label>
            <label style={{ gridColumn: 'span 2' }}>
              <span>Sort by</span>
              <select
                className="site-select"
                value={sort}
                onChange={(event) => setSort(event.target.value)}
              >
                <option value="newest">Newest</option>
                <option value="title">Title</option>
                {(commerceEnabled && data.commerceEnabled) ? <option value="price-low">Lowest price</option> : null}
              </select>
            </label>
          </div>

          <div className="site-catalog-result">
            <strong>{filteredCourses.length}</strong> course{filteredCourses.length === 1 ? '' : 's'}
            {query ? (
              <button
                type="button"
                className="site-link-button"
                onClick={() => setQuery('')}
              >
                Clear search
              </button>
            ) : null}
          </div>

          {filteredCourses.length === 0 ? (
            <div className="site-cart-empty">
              <h3>No matching courses</h3>
              <p>Try a broader search term.</p>
              <button
                type="button"
                className="site-button site-button-secondary"
                onClick={() => setQuery('')}
              >
                Clear search
              </button>
            </div>
          ) : (
            <div className="site-course-grid-2 site-course-grid-v2">
              {filteredCourses.map((c) => (
                <CourseCard
                  key={c.id}
                  course={c}
                  commerceEnabled={commerceEnabled && data.commerceEnabled}
                  currency={data.currency}
                />
              ))}
            </div>
          )}
        </div>

        {hasPlans ? (
          <aside className="site-cp-aside">
            <div className="site-cp-buy">
              <p className="site-eyebrow">Full Access</p>
              <h2>Unlock this learning path</h2>
              <BuyBox
                commerceEnabled={commerceEnabled && data.commerceEnabled}
                currency={data.currency}
                plans={data.plans}
                eligibility={data.eligibility}
                assetType="Category"
              />
              <ul className="site-cp-buy-list">
                <li>
                  <svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9"/><polyline points="8 12 11 15 16 9"/></svg>
                  Access to all {category.courses.length} courses
                </li>
                <li>
                  <svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9"/><polyline points="8 12 11 15 16 9"/></svg>
                  Save compared to buying individually
                </li>
              </ul>
            </div>
          </aside>
        ) : null}
      </div>
    </main>
  );
}

export default function CategoryDetailPage() {
  return <SiteShell>{(ctx) => <CategoryDetail {...ctx} />}</SiteShell>;
}
