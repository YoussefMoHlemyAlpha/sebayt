'use client';

import { useCallback, useEffect, useState } from 'react';
import { useDashboard } from '../DashboardContext';
import { canManagePermission, inputClassName } from '@/components/dashboard/formStyles';
import {
  createBundle,
  deleteBundle,
  getBundles,
  getCourses,
  updateBundle
} from '@/lib/api';

const emptyForm = () => ({ name: '', courseIds: [] });

export default function BundlesPage() {
  const { currentLms } = useDashboard();
  const lmsId = currentLms ? currentLms.id : null;
  const canManage = canManagePermission(currentLms, 'manage_courses');

  const [items, setItems] = useState([]);
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [deletingId, setDeletingId] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [form, setForm] = useState(emptyForm());
  const [saving, setSaving] = useState(false);

  const loadItems = useCallback(async () => {
    if (!lmsId) {
      return;
    }

    setLoading(true);
    setError('');

    try {
      const [bundles, courseList] = await Promise.all([
        getBundles(lmsId),
        getCourses(lmsId).catch(() => [])
      ]);
      setItems(bundles);
      setCourses(courseList);
    } catch (loadError) {
      setError(loadError.message || 'Failed to load bundles');
    } finally {
      setLoading(false);
    }
  }, [lmsId]);

  useEffect(() => {
    loadItems();
  }, [loadItems]);

  const courseTitle = (id) => {
    const course = courses.find((c) => String(c.id) === String(id));
    return course ? course.title : id;
  };

  const openCreate = () => {
    setEditingItem(null);
    setForm(emptyForm());
    setModalOpen(true);
  };

  const openEdit = (item) => {
    setEditingItem(item);
    setForm({ name: item.name || '', courseIds: item.courseIds || [] });
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setEditingItem(null);
    setForm(emptyForm());
  };

  const toggleCourse = (id) => {
    setForm((prev) => ({
      ...prev,
      courseIds: prev.courseIds.includes(id)
        ? prev.courseIds.filter((c) => c !== id)
        : [...prev.courseIds, id]
    }));
  };

  const handleSave = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');

    try {
      const payload = { lmsId, name: form.name, courseIds: form.courseIds };

      if (editingItem) {
        await updateBundle(editingItem.id, payload);
      } else {
        await createBundle(payload);
      }

      closeModal();
      await loadItems();
    } catch (saveError) {
      setError(saveError.message || 'Failed to save bundle');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (item) => {
    if (!window.confirm(`Delete bundle "${item.name}"? This cannot be undone.`)) {
      return;
    }

    setDeletingId(item.id);
    setError('');

    try {
      await deleteBundle(lmsId, item.id);
      await loadItems();
    } catch (deleteError) {
      setError(deleteError.message || 'Failed to delete bundle');
    } finally {
      setDeletingId(null);
    }
  };

  if (!currentLms) {
    return <p className="text-gray-400">Select an LMS to manage bundles.</p>;
  }

  if (!canManage) {
    return (
      <div className="glass-panel rounded-2xl p-8 text-center">
        <h2 className="font-display text-2xl font-bold text-white">Bundles</h2>
        <p className="mt-2 text-gray-400">
          You need the <span className="text-brand-gold">Manage courses</span> permission.
        </p>
      </div>
    );
  }

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-brand-blue-lighter/60 pb-6">
        <div>
          <h1 className="font-display text-3xl font-extrabold text-white md:text-4xl">Bundles</h1>
          <p className="mt-2 text-gray-400">
            Group courses together to sell or grant as a single package.
          </p>
        </div>
        <button type="button" onClick={openCreate} className="btn-primary px-5 py-2.5 text-sm">
          New bundle
        </button>
      </header>

      {error ? (
        <p className="mt-6 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {error}
        </p>
      ) : null}

      <div className="mt-8 glass-panel overflow-hidden rounded-2xl">
        {loading ? (
          <p className="p-8 text-sm text-gray-400">Loading bundles…</p>
        ) : items.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-gray-400">No bundles yet.</p>
            <button type="button" onClick={openCreate} className="btn-primary mt-4 px-5 py-2.5 text-sm">
              Create your first bundle
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-brand-blue-lighter/60 bg-brand-blue/40 text-gray-400">
                <tr>
                  <th className="px-5 py-3 font-medium">Bundle</th>
                  <th className="px-5 py-3 font-medium">Courses</th>
                  <th className="px-5 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr
                    key={item.id}
                    className="border-b border-brand-blue-lighter/40 last:border-b-0 hover:bg-brand-blue/30"
                  >
                    <td className="px-5 py-4 font-medium text-white">{item.name}</td>
                    <td className="px-5 py-4 text-gray-300">
                      {item.courseIds.length === 0
                        ? '—'
                        : `${item.courseIds.length} course${item.courseIds.length === 1 ? '' : 's'}`}
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => openEdit(item)}
                          className="rounded-lg border border-brand-blue-lighter px-3 py-1.5 text-xs font-medium text-gray-200 transition hover:border-brand-gold/50 hover:text-white"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          disabled={deletingId === item.id}
                          onClick={() => handleDelete(item)}
                          className="rounded-lg border border-red-500/30 px-3 py-1.5 text-xs font-medium text-red-300 transition hover:bg-red-500/10 disabled:opacity-60"
                        >
                          {deletingId === item.id ? 'Deleting…' : 'Delete'}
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

      {modalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="glass-panel max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl p-6">
            <h2 className="font-display text-xl font-bold text-white">
              {editingItem ? 'Edit bundle' : 'New bundle'}
            </h2>
            <form onSubmit={handleSave} className="mt-5 space-y-4">
              <div>
                <label className="mb-1.5 block text-sm text-gray-300">Bundle name</label>
                <input
                  required
                  value={form.name}
                  onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
                  className={inputClassName}
                  placeholder="e.g. Full-Stack Track"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm text-gray-300">Courses in this bundle</label>
                {courses.length === 0 ? (
                  <p className="rounded-lg border border-brand-blue-lighter/60 bg-brand-blue/40 px-3 py-2 text-xs text-gray-400">
                    No courses yet — create courses first.
                  </p>
                ) : (
                  <div className="max-h-56 space-y-1.5 overflow-y-auto rounded-lg border border-brand-blue-lighter/60 bg-brand-blue/40 p-3">
                    {courses.map((course) => (
                      <label key={course.id} className="flex items-center gap-2 text-sm text-gray-200">
                        <input
                          type="checkbox"
                          checked={form.courseIds.includes(String(course.id))}
                          onChange={() => toggleCourse(String(course.id))}
                          className="h-4 w-4"
                        />
                        {course.title}
                      </label>
                    ))}
                  </div>
                )}
                {form.courseIds.length > 0 ? (
                  <p className="mt-1.5 text-xs text-gray-500">
                    Selected: {form.courseIds.map(courseTitle).join(', ')}
                  </p>
                ) : null}
              </div>
              <div className="flex gap-3 pt-2">
                <button type="submit" disabled={saving} className="btn-primary px-5 py-2.5 text-sm disabled:opacity-60">
                  {saving ? 'Saving…' : editingItem ? 'Save changes' : 'Create bundle'}
                </button>
                <button type="button" onClick={closeModal} className="btn-secondary px-5 py-2.5 text-sm">
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </>
  );
}
