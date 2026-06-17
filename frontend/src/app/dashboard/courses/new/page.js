'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useDashboard } from '../../DashboardContext';
import CourseForm from '@/components/dashboard/CourseForm';
import {
  createCourse,
  getCategories,
  getCertificateTemplates,
  getCourses,
  getInstructors,
  getMediaFiles,
  getQuizzes
} from '@/lib/api';

export default function NewCoursePage() {
  const router = useRouter();
  const { currentLms } = useDashboard();
  const lmsId = currentLms ? currentLms.id : null;
  const canManage =
    currentLms &&
    (currentLms.accountType === 'owner' ||
      (currentLms.permissions || []).includes('manage_courses'));

  const [formOptions, setFormOptions] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadOptions = useCallback(async () => {
    if (!lmsId) {
      return;
    }

    setLoading(true);

    try {
      const [categories, instructors, certificateTemplates, courses, mediaFiles, quizzes] =
        await Promise.all([
          getCategories(lmsId),
          getInstructors(lmsId),
          getCertificateTemplates(lmsId),
          getCourses(lmsId),
          getMediaFiles(lmsId),
          getQuizzes(lmsId)
        ]);

      setFormOptions({
        categories: categories.map((item) => ({ id: item.id, name: item.categoryName })),
        instructors: instructors.map((item) => ({ id: item.id, name: item.name })),
        certificateTemplates: certificateTemplates.map((item) => ({ id: item.id, name: item.name })),
        courses: courses.map((item) => ({ id: item.id, title: item.title })),
        mediaFiles,
        quizzes
      });
      setError('');
    } catch (loadError) {
      setError(loadError.message || 'Failed to load form options');
    } finally {
      setLoading(false);
    }
  }, [lmsId]);

  useEffect(() => {
    loadOptions();
  }, [loadOptions]);

  const handleCreate = async (payload) => {
    await createCourse(payload);
    router.push('/dashboard/courses');
  };

  if (!currentLms) {
    return <p className="text-gray-400">Select an LMS to create a course.</p>;
  }

  if (!canManage) {
    return (
      <div className="glass-panel rounded-2xl p-8 text-center">
        <h2 className="font-display text-2xl font-bold text-white">Create course</h2>
        <p className="mt-2 text-gray-400">
          You need the <span className="text-brand-gold">Manage courses</span> permission.
        </p>
      </div>
    );
  }

  return (
    <>
      <header className="border-b border-brand-blue-lighter/60 pb-6">
        <h1 className="font-display text-3xl font-extrabold text-white md:text-4xl">New course</h1>
        <p className="mt-2 text-gray-400">Add a course to {currentLms.name}.</p>
      </header>

      {error ? (
        <p className="mt-6 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {error}
        </p>
      ) : null}

      <div className="mt-8">
        {loading ? (
          <p className="text-sm text-gray-400">Loading form…</p>
        ) : (
          <CourseForm
            lmsId={lmsId}
            formOptions={formOptions}
            onSubmit={handleCreate}
            submitLabel="Create course"
            cancelHref="/dashboard/courses"
          />
        )}
      </div>
    </>
  );
}
