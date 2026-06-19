'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useDashboard } from '../../../DashboardContext';
import CourseForm from '@/components/dashboard/CourseForm';
import { getCourse, updateCourse, getCategories, getInstructors, getCertificateTemplates, getCourses, getMediaFiles, getQuizzes, getCoursePublishChecks } from '@/lib/api';

export default function EditCoursePage() {
  const router = useRouter();
  const params = useParams();
  const courseId = params.id;
  const { currentLms } = useDashboard();
  const lmsId = currentLms ? currentLms.id : null;
  const canManage =
    currentLms &&
    (currentLms.accountType === 'owner' ||
      (currentLms.permissions || []).includes('manage_courses'));

  const [formOptions, setFormOptions] = useState(null);
  const [course, setCourse] = useState(null);
  const [enrolledCount, setEnrolledCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    if (!lmsId || !courseId) {
      return;
    }

    setLoading(true);

    try {
      const [categories, instructors, certificateTemplates, courses, mediaFiles, quizzes, courseData, publishStatus] =
        await Promise.all([
          getCategories(lmsId),
          getInstructors(lmsId),
          getCertificateTemplates(lmsId),
          getCourses(lmsId),
          getMediaFiles(lmsId),
          getQuizzes(lmsId),
          getCourse(lmsId, courseId),
          getCoursePublishChecks(lmsId, courseId)
        ]);
      setEnrolledCount(publishStatus?.enrolledCount || 0);

      setFormOptions({
        categories: categories.map((item) => ({ id: item.id, name: item.categoryName })),
        instructors: instructors.map((item) => ({ id: item.id, name: item.name })),
        certificateTemplates: certificateTemplates.map((item) => ({ id: item.id, name: item.name })),
        courses: courses.map((item) => ({ id: item.id, title: item.title })),
        mediaFiles,
        quizzes
      });
      setCourse(courseData);
      setError('');
    } catch (loadError) {
      setError(loadError.message || 'Failed to load course');
    } finally {
      setLoading(false);
    }
  }, [lmsId, courseId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const initialValues = useMemo(() => {
    if (!course) {
      return null;
    }

    return {
      courseId: course.id,
      title: course.title,
      description: course.description,
      thumbnail: course.thumbnail,
      categoryId: course.categoryId ? String(course.categoryId) : '',
      instructorId: course.instructorId ? String(course.instructorId) : '',
      certificateTemplateId: course.certificateTemplateId
        ? String(course.certificateTemplateId)
        : '',
      prerequisites: course.prerequisites || [],
      sections:
        course.sections && course.sections.length > 0
          ? course.sections.map((section) => ({
              id: section.id,
              sectionTitle: section.sectionTitle,
              sectionType: section.sectionType,
              resourceId: section.resourceId || '',
              sectionPrerequisites: (section.sectionPrerequisites || []).map((prereq) => ({
                sectionId: prereq.sectionId,
                percentageOfCompletion: prereq.percentageOfCompletion
              }))
            }))
          : [{ sectionTitle: '', sectionType: 'Video', resourceId: '', sectionPrerequisites: [] }]
    };
  }, [course]);

  const handleUpdate = async (payload) => {
    await updateCourse(courseId, payload);
    router.push('/dashboard/courses');
  };

  if (!currentLms) {
    return <p className="text-gray-400">Select an LMS to edit this course.</p>;
  }

  if (!canManage) {
    return (
      <div className="glass-panel rounded-2xl p-8 text-center">
        <h2 className="font-display text-2xl font-bold text-white">Edit course</h2>
        <p className="mt-2 text-gray-400">
          You need the <span className="text-brand-gold">Manage courses</span> permission.
        </p>
      </div>
    );
  }

  return (
    <>
      <header className="border-b border-brand-blue-lighter/60 pb-6">
        <h1 className="font-display text-3xl font-extrabold text-white md:text-4xl">Edit course</h1>
        <p className="mt-2 text-gray-400">
          {course ? course.title : 'Update course details and sections.'}
        </p>
      </header>

      {error ? (
        <p className="mt-6 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {error}
        </p>
      ) : null}

      <div className="mt-8">
        {loading || !initialValues ? (
          <p className="text-sm text-gray-400">Loading course…</p>
        ) : (
          <CourseForm
            lmsId={lmsId}
            initialValues={initialValues}
            formOptions={formOptions}
            onSubmit={handleUpdate}
            submitLabel="Save changes"
            cancelHref="/dashboard/courses"
            enrolledCount={enrolledCount}
          />
        )}
      </div>
    </>
  );
}
