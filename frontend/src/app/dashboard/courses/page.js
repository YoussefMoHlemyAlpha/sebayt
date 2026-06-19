'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useDashboard } from '../DashboardContext';
import { deleteCourse, getCourses, setCourseStatus } from '@/lib/api';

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

const STATUS_BADGE = {
  Published:
    'rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-300',
  Draft:
    'rounded-full border border-brand-blue-lighter bg-brand-blue-lighter/40 px-2.5 py-1 text-xs font-medium text-gray-300',
  Archived:
    'rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-300'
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
  const [busyId, setBusyId] = useState(null);
  // { title, checks: [{ key, label, ok, message }] }
  const [publishModal, setPublishModal] = useState(null);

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

  const handleStatus = async (course, nextStatus) => {
    setBusyId(course.id);
    setError('');

    try {
      await setCourseStatus(lmsId, course.id, nextStatus);
      await loadCourses();
    } catch (statusError) {
      if (statusError.checks) {
        // Publish blocked — show the failing validity checks (Decision 17).
        setPublishModal({ title: course.title, checks: statusError.checks });
      } else {
        setError(statusError.message || 'Failed to update course status');
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (course) => {
    if (!window.confirm(`Delete "${course.title}"? This cannot be undone.`)) {
      return;
    }

    setDeletingId(course.id);
    setError('');

    try {
      await deleteCourse(lmsId, course.id);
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

  const actionBtn =
    'rounded-lg border border-brand-blue-lighter px-3 py-1.5 text-xs font-medium text-gray-200 transition hover:border-brand-gold/50 hover:text-white disabled:opacity-60';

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
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium">Category</th>
                  <th className="px-5 py-3 font-medium">Date added</th>
                  <th className="px-5 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {courses.map((course) => {
                  const status = course.status || 'Draft';
                  const busy = busyId === course.id;
                  return (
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
                      <td className="px-5 py-4">
                        <span className={STATUS_BADGE[status] || STATUS_BADGE.Draft}>{status}</span>
                      </td>
                      <td className="px-5 py-4 text-gray-300">{course.categoryName || '—'}</td>
                      <td className="px-5 py-4 text-gray-300">{formatDate(course.dateAdded)}</td>
                      <td className="px-5 py-4">
                        <div className="flex flex-wrap justify-end gap-2">
                          {status !== 'Published' ? (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleStatus(course, 'Published')}
                              className="rounded-lg border border-emerald-500/30 px-3 py-1.5 text-xs font-medium text-emerald-300 transition hover:bg-emerald-500/10 disabled:opacity-60"
                            >
                              Publish
                            </button>
                          ) : null}
                          {status === 'Published' ? (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleStatus(course, 'Draft')}
                              className={actionBtn}
                            >
                              Unpublish
                            </button>
                          ) : null}
                          {status !== 'Archived' ? (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleStatus(course, 'Archived')}
                              className="rounded-lg border border-amber-500/30 px-3 py-1.5 text-xs font-medium text-amber-300 transition hover:bg-amber-500/10 disabled:opacity-60"
                            >
                              Archive
                            </button>
                          ) : null}
                          <Link
                            href={`/dashboard/courses/${course.id}/edit`}
                            className={actionBtn}
                          >
                            Edit
                          </Link>
                          {status === 'Draft' ? (
                            <button
                              type="button"
                              disabled={deletingId === course.id}
                              onClick={() => handleDelete(course)}
                              className="rounded-lg border border-red-500/30 px-3 py-1.5 text-xs font-medium text-red-300 transition hover:bg-red-500/10 disabled:opacity-60"
                            >
                              {deletingId === course.id ? 'Deleting…' : 'Delete'}
                            </button>
                          ) : (
                            <span
                              title="Courses with enrollment or sales history can be archived but not deleted."
                              className="cursor-help rounded-lg border border-brand-blue-lighter/40 px-3 py-1.5 text-xs font-medium text-gray-500"
                            >
                              Delete
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {publishModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="glass-panel w-full max-w-lg rounded-2xl p-6">
            <h2 className="font-display text-xl font-bold text-white">
              “{publishModal.title}” can’t be published yet
            </h2>
            <p className="mt-2 text-sm text-gray-400">
              Resolve the following before publishing to the storefront:
            </p>
            <ul className="mt-4 space-y-2">
              {publishModal.checks.map((check) => (
                <li
                  key={check.key}
                  className={`flex items-start gap-2 text-sm ${
                    check.ok ? 'text-emerald-300' : 'text-red-300'
                  }`}
                >
                  <span>{check.ok ? '✓' : '✗'}</span>
                  <span>
                    {check.label}
                    {!check.ok && check.message ? (
                      <span className="block text-xs text-gray-400">{check.message}</span>
                    ) : null}
                  </span>
                </li>
              ))}
            </ul>
            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => setPublishModal(null)}
                className="btn-primary px-5 py-2 text-sm"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
