'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useDashboard } from '../DashboardContext';
import { deleteCourse, getCourses } from '@/lib/api';

const formatDate = (value) => {
  if (!value) {
    return '—';
  }

  return new Date(value).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  });
};

export default function CoursesPage() {
  const { currentLms } = useDashboard();
  const lmsId = currentLms ? currentLms.id : null;
  const canManage =
    currentLms &&
    (currentLms.accountType === 'owner' ||
      (currentLms.permissions || []).includes('manage_courses'));

  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [deletingId, setDeletingId] = useState(null);

  const loadCourses = useCallback(async () => {
    if (!lmsId) {
      return;
    }

    setLoading(true);
    setError('');

    try {
      const data = await getCourses(lmsId);
      setCourses(data);
    } catch (loadError) {
      setError(loadError.message || 'Failed to load courses');
    } finally {
      setLoading(false);
    }
  }, [lmsId]);

  useEffect(() => {
    loadCourses();
  }, [loadCourses]);

  const handleDelete = async (courseId, title) => {
    if (!window.confirm(`Delete "${title}"? This cannot be undone.`)) {
      return;
    }

    setDeletingId(courseId);
    setError('');

    try {
      await deleteCourse(lmsId, courseId);
      await loadCourses();
    } catch (deleteError) {
      setError(deleteError.message || 'Failed to delete course');
    } finally {
      setDeletingId(null);
    }
  };

  if (!currentLms) {
    return <p className="text-gray-400">Select an LMS to manage courses.</p>;
  }

  if (!canManage) {
    return (
      <div className="glass-panel rounded-2xl p-8 text-center">
        <h2 className="font-display text-2xl font-bold text-white">Courses</h2>
        <p className="mt-2 text-gray-400">
          You need the <span className="text-brand-gold">Manage courses</span> permission to access
          this area.
        </p>
      </div>
    );
  }

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-brand-blue-lighter/60 pb-6">
        <div>
          <h1 className="font-display text-3xl font-extrabold text-white md:text-4xl">Courses</h1>
          <p className="mt-2 text-gray-400">Create and manage courses for {currentLms.name}.</p>
        </div>
        <Link href="/dashboard/courses/new" className="btn-primary px-5 py-2.5 text-sm">
          New course
        </Link>
      </header>

      {error ? (
        <p className="mt-6 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {error}
        </p>
      ) : null}

      <div className="mt-8 glass-panel overflow-hidden rounded-2xl">
        {loading ? (
          <p className="p-8 text-sm text-gray-400">Loading courses…</p>
        ) : courses.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-gray-400">No courses yet.</p>
            <Link href="/dashboard/courses/new" className="btn-primary mt-4 inline-block px-5 py-2.5 text-sm">
              Create your first course
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-brand-blue-lighter/60 bg-brand-blue/40 text-gray-400">
                <tr>
                  <th className="px-5 py-3 font-medium">Thumbnail</th>
                  <th className="px-5 py-3 font-medium">Title</th>
                  <th className="px-5 py-3 font-medium">Category</th>
                  <th className="px-5 py-3 font-medium">Date added</th>
                  <th className="px-5 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {courses.map((course) => (
                  <tr
                    key={course.id}
                    className="border-b border-brand-blue-lighter/40 last:border-b-0 hover:bg-brand-blue/30"
                  >
                    <td className="px-5 py-4">
                      {course.thumbnail ? (
                        <img
                          src={course.thumbnail}
                          alt=""
                          className="h-12 w-20 rounded-lg object-cover"
                        />
                      ) : (
                        <div className="flex h-12 w-20 items-center justify-center rounded-lg bg-brand-blue-lighter/50 text-xs text-gray-500">
                          No image
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-4 font-medium text-white">{course.title}</td>
                    <td className="px-5 py-4 text-gray-300">{course.categoryName || '—'}</td>
                    <td className="px-5 py-4 text-gray-300">{formatDate(course.dateAdded)}</td>
                    <td className="px-5 py-4">
                      <div className="flex justify-end gap-2">
                        <Link
                          href={`/dashboard/courses/${course.id}/edit`}
                          className="rounded-lg border border-brand-blue-lighter px-3 py-1.5 text-xs font-medium text-gray-200 transition hover:border-brand-gold/50 hover:text-white"
                        >
                          Edit
                        </Link>
                        <button
                          type="button"
                          disabled={deletingId === course.id}
                          onClick={() => handleDelete(course.id, course.title)}
                          className="rounded-lg border border-red-500/30 px-3 py-1.5 text-xs font-medium text-red-300 transition hover:bg-red-500/10 disabled:opacity-60"
                        >
                          {deletingId === course.id ? 'Deleting…' : 'Delete'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
