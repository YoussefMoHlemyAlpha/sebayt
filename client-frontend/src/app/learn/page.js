'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import StudentShell from '@/components/StudentShell';
import { getMyCourses } from '@/lib/api';

function MyCourses({ tenant, token }) {
  const [courses, setCourses] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    getMyCourses(tenant, token)
      .then(setCourses)
      .catch((e) => setError(e.message || 'Failed to load your courses'));
  }, [tenant, token]);

  return (
    <main className="site-learn">
      <div className="site-learn-head">
        <h1>My learning</h1>
        <p>Continue where you left off.</p>
      </div>

      {error ? <p className="site-form-error">{error}</p> : null}

      {!courses ? (
        <p className="site-progress-label">Loading…</p>
      ) : courses.length === 0 ? (
        <p className="site-progress-label">
          You’re not enrolled in any courses yet.
        </p>
      ) : (
        <div className="site-course-grid-2">
          {courses.map((course) => (
            <Link key={course.id} href={`/learn/${course.id}`} className="site-learn-card">
              <div className="site-learn-card-body">
                <h3>{course.title}</h3>
                <p>{course.description || `${course.sectionCount} section${course.sectionCount === 1 ? '' : 's'}`}</p>
                <div className="site-progress">
                  <i style={{ width: `${course.percentComplete}%` }} />
                </div>
                <div className="site-progress-label">
                  {course.completed ? '✓ Completed' : `${course.percentComplete}% complete`}
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </main>
  );
}

export default function LearnPage() {
  return <StudentShell>{(ctx) => <MyCourses {...ctx} />}</StudentShell>;
}
