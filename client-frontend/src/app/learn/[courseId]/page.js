'use client';

import { use } from 'react';
import StudentShell from '@/components/StudentShell';
import CoursePlayer from '@/components/CoursePlayer';

export default function CourseLearnPage({ params }) {
  const { courseId } = use(params);

  return (
    <StudentShell>
      {({ tenant, token }) => (
        <CoursePlayer tenant={tenant} token={token} courseId={courseId} />
      )}
    </StudentShell>
  );
}
