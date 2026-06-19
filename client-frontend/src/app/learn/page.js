'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import StudentShell from '@/components/StudentShell';
import ExtensionRequest from '@/components/ExtensionRequest';
import { getMyCourses, getMyExtensionRequests } from '@/lib/api';
import { renewHref } from '@/lib/format';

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
        <p className="site-progress-label">You’re not enrolled in any courses yet.</p>
      ) : (
        <div className="site-course-grid-2">
          {courses.map((course) => {
            const expired = course.accessState === 'expired';
            const href = renewHref({ via: course.via, courseId: course.id, assetId: course.assetId });
            const Card = expired ? 'div' : Link;
            const cardProps = expired ? {} : { href: `/learn/${course.id}` };
            return (
              <Card key={course.id} className="site-learn-card" {...cardProps}>
                <div className="site-learn-card-body">
                  {expired ? <span className="site-badge refunded">Expired</span> : null}
                  {course.expiringSoon ? <span className="site-badge">Expiring soon</span> : null}
                  {!expired && course.prerequisiteLocked ? (
                    <span className="site-badge">🔒 Locked — finish prerequisite</span>
                  ) : null}
                  <h3>{course.title}</h3>
                  <p>{course.description || `${course.sectionCount} section${course.sectionCount === 1 ? '' : 's'}`}</p>
                  <div className="site-progress">
                    <i style={{ width: `${course.percentComplete}%` }} />
                  </div>
                  <div className="site-progress-label">
                    {course.completed ? '✓ Completed' : `${course.percentComplete}% complete`}
                  </div>

                  {expired ? (
                    <div className="site-learn-card-actions">
                      <p className="site-progress-label">Access expired — your progress is saved.</p>
                      <Link href={href} className="site-button site-button-primary">Renew to continue</Link>
                      <ExtensionRequest
                        tenant={tenant}
                        token={token}
                        enrollmentId={course.enrollmentId}
                        status={extByEnrollment[course.enrollmentId]}
                      />
                    </div>
                  ) : course.expiringSoon ? (
                    <div className="site-learn-card-actions">
                      <ExtensionRequest
                        tenant={tenant}
                        token={token}
                        enrollmentId={course.enrollmentId}
                        status={extByEnrollment[course.enrollmentId]}
                      />
                    </div>
                  ) : null}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </main>
  );
}

export default function LearnPage() {
  return <StudentShell>{(ctx) => <MyCourses {...ctx} />}</StudentShell>;
}
