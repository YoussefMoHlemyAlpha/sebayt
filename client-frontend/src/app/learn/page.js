'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import StudentShell from '@/components/StudentShell';
import ExtensionRequest from '@/components/ExtensionRequest';
import { getMyCourses, getMyExtensionRequests } from '@/lib/api';
import { renewHref } from '@/lib/format';

function LearningCourseCard({ course, tenant, token, extensionStatus, featured = false }) {
  const expired = course.accessState === 'expired';
  const href = renewHref({ via: course.via, courseId: course.id, assetId: course.assetId });

  return (
    <article
      className={featured ? 'site-learn-card site-learn-card-featured' : 'site-learn-card'}
    >
      <div className="site-learn-card-body">
        <div className="site-learn-card-statuses">
          {expired ? <span className="site-badge refunded">Expired</span> : null}
          {course.expiringSoon ? <span className="site-badge">Expiring soon</span> : null}
          {!expired && course.prerequisiteLocked ? (
            <span className="site-badge">Locked — finish prerequisite</span>
          ) : null}
          {featured ? <span className="site-badge">Continue learning</span> : null}
        </div>
        <h3>
          {expired ? course.title : <Link href={`/courses/${course.id}`}>{course.title}</Link>}
        </h3>
        <p>{course.description || `${course.sectionCount} section${course.sectionCount === 1 ? '' : 's'}`}</p>
        <div
          className="site-progress"
          role="progressbar"
          aria-label={`${course.title} progress`}
          aria-valuemin="0"
          aria-valuemax="100"
          aria-valuenow={course.percentComplete}
        >
          <i style={{ width: `${course.percentComplete}%` }} />
        </div>
        <div className="site-progress-label">
          {course.completed ? 'Completed' : `${course.percentComplete}% complete`}
        </div>
        {course.expiresAt ? (
          <p className="site-access-date">
            Access {expired ? 'ended' : 'ends'}{' '}
            {new Date(course.expiresAt).toLocaleDateString(undefined, {
              year: 'numeric',
              month: 'short',
              day: 'numeric'
            })}
          </p>
        ) : null}

        {!expired ? (
          <Link
            href={`/courses/${course.id}`}
            className={featured ? 'site-button site-button-primary' : 'site-course-action'}
          >
            {featured ? 'Continue course' : course.completed ? 'Review course' : 'Open course'}
          </Link>
        ) : null}

        {expired ? (
          <div className="site-learn-card-actions">
            <p className="site-progress-label">Access expired — your progress is saved.</p>
            <Link href={href} className="site-button site-button-primary">Renew to continue</Link>
            <ExtensionRequest
              tenant={tenant}
              token={token}
              enrollmentId={course.enrollmentId}
              status={extensionStatus}
            />
          </div>
        ) : course.expiringSoon ? (
          <div className="site-learn-card-actions">
            <ExtensionRequest
              tenant={tenant}
              token={token}
              enrollmentId={course.enrollmentId}
              status={extensionStatus}
            />
          </div>
        ) : null}
      </div>
    </article>
  );
}

function CourseGroup({ title, items, tenant, token, extByEnrollment }) {
  if (!items.length) {
    return null;
  }

  return (
    <section className="site-learning-group">
      <h2>{title}</h2>
      <div className="site-course-grid-2">
        {items.map((course) => (
          <LearningCourseCard
            key={course.id}
            course={course}
            tenant={tenant}
            token={token}
            extensionStatus={extByEnrollment[course.enrollmentId]}
          />
        ))}
      </div>
    </section>
  );
}

function MyCourses({ tenant, token }) {
  const [courses, setCourses] = useState(null);
  const [extByEnrollment, setExtByEnrollment] = useState({});
  const [error, setError] = useState('');

  useEffect(() => {
    getMyCourses(tenant, token)
      .then(setCourses)
      .catch((e) => setError(e.message || 'Failed to load your courses'));
    // Map enrollmentId → latest request status (for the badge).
    getMyExtensionRequests(tenant, token)
      .then((reqs) => {
        const map = {};
        reqs.forEach((r) => {
          if (!map[r.enrollmentId]) map[r.enrollmentId] = r.status;
        });
        setExtByEnrollment(map);
      })
      .catch(() => {});
  }, [tenant, token]);

  const activeCourses = (courses || []).filter((course) => course.accessState !== 'expired');
  const continueCourse = activeCourses.find(
    (course) => !course.completed && course.percentComplete > 0 && !course.prerequisiteLocked
  ) || activeCourses.find((course) => !course.completed && !course.prerequisiteLocked);
  const inProgress = activeCourses.filter(
    (course) => course.id !== continueCourse?.id && !course.completed && course.percentComplete > 0
  );
  const notStarted = activeCourses.filter(
    (course) => course.id !== continueCourse?.id && !course.completed && course.percentComplete <= 0
  );
  const completed = activeCourses.filter((course) => course.completed);
  const expiredCourses = (courses || []).filter((course) => course.accessState === 'expired');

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
        <div className="site-cart-empty">
          <h2>Your learning space is ready</h2>
          <p>You’re not enrolled in any courses yet.</p>
          <Link href="/courses" className="site-button site-button-primary">Explore courses</Link>
        </div>
      ) : (
        <>
          {continueCourse ? (
            <section className="site-learning-continue">
              <p className="site-eyebrow">Pick up where you left off</p>
              <LearningCourseCard
                course={continueCourse}
                tenant={tenant}
                token={token}
                extensionStatus={extByEnrollment[continueCourse.enrollmentId]}
                featured
              />
            </section>
          ) : null}
          <CourseGroup title="In progress" items={inProgress} tenant={tenant} token={token} extByEnrollment={extByEnrollment} />
          <CourseGroup title="Not started" items={notStarted} tenant={tenant} token={token} extByEnrollment={extByEnrollment} />
          <CourseGroup title="Completed" items={completed} tenant={tenant} token={token} extByEnrollment={extByEnrollment} />
          <CourseGroup title="Expired access" items={expiredCourses} tenant={tenant} token={token} extByEnrollment={extByEnrollment} />
        </>
      )}
    </main>
  );
}

export default function LearnPage() {
  return <StudentShell>{(ctx) => <MyCourses {...ctx} />}</StudentShell>;
}
