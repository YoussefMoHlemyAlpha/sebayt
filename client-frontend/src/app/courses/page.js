'use client';

import { useEffect, useState } from 'react';
import SiteShell from '@/components/SiteShell';
import { getCatalog } from '@/lib/api';
import CourseCard from '@/components/CourseCard';
import BundleCard from '@/components/BundleCard';
import CategoryCard from '@/components/CategoryCard';

function Catalog({ tenant, token }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [sort, setSort] = useState('newest');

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
  const normalizedQuery = query.trim().toLowerCase();
  const filteredCourses = data.courses
    .filter((course) => {
      const matchesQuery =
        !normalizedQuery ||
        [course.title, course.description, course.instructor, course.category]
          .some((value) => String(value || '').toLowerCase().includes(normalizedQuery));
      const matchesCategory = category === 'all' || course.category === category;
      return matchesQuery && matchesCategory;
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
      return 0;
    });
  const categoryOptions = [...new Set(data.courses.map((course) => course.category).filter(Boolean))]
    .sort((left, right) => left.localeCompare(right));

  return (
    <main className="site-section">
      <div className="site-section-heading">
        <div>
          <p className="site-eyebrow">Explore</p>
          <h2>All courses</h2>
          <p className="site-section-description">
            Search by course, instructor, or category and find the right next step.
          </p>
        </div>
      </div>

      {data.courses.length === 0 ? (
        <p className="site-buybox-note">No courses published yet.</p>
      ) : (
        <>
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
            <label>
              <span>Category</span>
              <select
                className="site-select"
                value={category}
                onChange={(event) => setCategory(event.target.value)}
              >
                <option value="all">All categories</option>
                {categoryOptions.map((option) => (
                  <option key={option} value={option}>{option}</option>
                ))}
              </select>
            </label>
            <label>
              <span>Sort by</span>
              <select
                className="site-select"
                value={sort}
                onChange={(event) => setSort(event.target.value)}
              >
                <option value="newest">Newest</option>
                <option value="title">Title</option>
                {commerceEnabled ? <option value="price-low">Lowest price</option> : null}
              </select>
            </label>
          </div>

          <div className="site-catalog-result">
            <strong>{filteredCourses.length}</strong> course{filteredCourses.length === 1 ? '' : 's'}
            {(query || category !== 'all') ? (
              <button
                type="button"
                className="site-link-button"
                onClick={() => {
                  setQuery('');
                  setCategory('all');
                }}
              >
                Clear filters
              </button>
            ) : null}
          </div>

          {filteredCourses.length === 0 ? (
            <div className="site-cart-empty">
              <h3>No matching courses</h3>
              <p>Try a broader search or clear the category filter.</p>
              <button
                type="button"
                className="site-button site-button-secondary"
                onClick={() => {
                  setQuery('');
                  setCategory('all');
                }}
              >
                Clear filters
              </button>
            </div>
          ) : (
            <div className="site-course-grid site-course-grid-v2">
              {filteredCourses.map((course) => (
                <CourseCard
                  key={course.id}
                  course={course}
                  commerceEnabled={commerceEnabled}
                  currency={data.currency}
                />
              ))}
            </div>
          )}
        </>
      )}

      {data.bundles && data.bundles.length > 0 ? (
        <>
          <div className="site-section-heading">
            <div>
              <p className="site-eyebrow">Save with</p>
              <h2>Bundles</h2>
            </div>
          </div>
          <div className="site-course-grid site-course-grid-v2">
            {data.bundles.map((bundle) => (
              <BundleCard
                key={bundle.id}
                bundle={bundle}
                commerceEnabled={commerceEnabled}
                currency={data.currency}
              />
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
              <CategoryCard
                key={category.id}
                category={category}
                index={index}
                commerceEnabled={commerceEnabled}
                currency={data.currency}
              />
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
