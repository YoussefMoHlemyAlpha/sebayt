'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import SiteShell from '@/components/SiteShell';
import CourseCard from '@/components/CourseCard';
import { getInstructorDetail } from '@/lib/api';
import { assetUrl } from '@/lib/theme';

function InstructorProfile({ tenant, token }) {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    getInstructorDetail(tenant, id, token).then(setData).catch((loadError) => {
      setError(loadError.message || 'Could not load instructor');
    });
  }, [tenant, token, id]);

  if (error) return <main className="site-section"><p className="site-buybox-error">{error}</p></main>;
  if (!data) return <main className="site-section"><div className="site-skeleton" /></main>;

  const { instructor } = data;
  const courseCount = data.courses.length;

  return (
    <main className="site-instructor-page">
      <nav className="site-breadcrumb">
        <Link href="/">Home</Link>
        <span aria-hidden="true">/</span>
        <span>{instructor.name}</span>
      </nav>
      <section className="site-instructor-profile-hero">
        <div className="site-instructor-profile-visual">
          <div className="site-instructor-profile-photo">
            {instructor.photo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={assetUrl(instructor.photo)} alt={instructor.name} />
            ) : (
              <span>{instructor.name.slice(0, 1)}</span>
            )}
          </div>
          <div className="site-instructor-profile-count">
            <strong>{courseCount}</strong>
            <span>Published course{courseCount === 1 ? '' : 's'}</span>
          </div>
        </div>
        <div className="site-instructor-profile-copy">
          <p className="site-eyebrow">Instructor profile</p>
          <h1>{instructor.name}</h1>
          <div className="site-instructor-profile-bio">
            <h2>About {instructor.name}</h2>
            <p>
              {instructor.description || 'Explore this instructor’s published courses and start learning.'}
            </p>
          </div>
          {courseCount > 0 ? (
            <a className="site-button site-button-primary" href="#instructor-courses">
              Explore courses
              <span aria-hidden="true">↓</span>
            </a>
          ) : (
            <Link className="site-button site-button-secondary" href="/courses">
              Browse all courses
            </Link>
          )}
        </div>
      </section>
      <section id="instructor-courses" className="site-instructor-courses">
        <div className="site-section-heading">
          <div>
            <p className="site-eyebrow">Published courses</p>
            <h2>Learn with {instructor.name}</h2>
          </div>
          {courseCount > 0 ? <span>{courseCount} course{courseCount === 1 ? '' : 's'}</span> : null}
        </div>
        {courseCount ? (
          <div className="site-course-grid site-course-grid-v2">
            {data.courses.map((course) => (
              <CourseCard
                key={course.id}
                course={course}
                commerceEnabled={data.commerceEnabled}
                currency={data.currency}
              />
            ))}
          </div>
        ) : (
          <div className="site-instructor-empty">
            <h3>No published courses yet</h3>
            <p>Browse the full course catalog to keep exploring.</p>
            <Link className="site-button site-button-secondary" href="/courses">
              View all courses
            </Link>
          </div>
        )}
      </section>
    </main>
  );
}

export default function InstructorPage() {
  return <SiteShell>{(context) => <InstructorProfile {...context} />}</SiteShell>;
}
