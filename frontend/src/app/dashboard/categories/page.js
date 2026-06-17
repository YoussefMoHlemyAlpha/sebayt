'use client';

import { useCallback, useEffect, useState } from 'react';
import { useDashboard } from '../DashboardContext';
import { canManagePermission, inputClassName } from '@/components/dashboard/formStyles';
import {
  createCategory,
  deleteCategory,
  getCategories,
  getUploadUrl,
  updateCategory
} from '@/lib/api';

const emptyForm = () => ({
  categoryName: '',
  photo: ''
});

export default function CategoriesPage() {
  const { currentLms } = useDashboard();
  const lmsId = currentLms ? currentLms.id : null;
  const canManage = canManagePermission(currentLms, 'manage_courses');

  const [items, setItems] = useState([]);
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
      const data = await getCategories(lmsId);
      setItems(data);
    } catch (loadError) {
      setError(loadError.message || 'Failed to load categories');
    } finally {
      setLoading(false);
    }
  }, [lmsId]);

  useEffect(() => {
    loadItems();
  }, [loadItems]);

  const openCreate = () => {
    setEditingItem(null);
    setForm(emptyForm());
    setModalOpen(true);
  };

  const openEdit = (item) => {
    setEditingItem(item);
    setForm({
      categoryName: item.categoryName || '',
      photo: item.photo || ''
    });
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setEditingItem(null);
    setForm(emptyForm());
  };

  const handlePhotoFile = (event) => {
    const file = event.target.files && event.target.files[0];

    if (!file) {
      return;
    }

    const reader = new FileReader();

    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      setForm((prev) => ({ ...prev, photo: result }));
    };

    reader.readAsDataURL(file);
  };

  const handleSave = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');

    try {
      const payload = { lmsId, categoryName: form.categoryName, photo: form.photo };

      if (editingItem) {
        await updateCategory(editingItem.id, payload);
      } else {
        await createCategory(payload);
      }

      closeModal();
      await loadItems();
    } catch (saveError) {
      setError(saveError.message || 'Failed to save category');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (item) => {
    if (!window.confirm(`Delete "${item.categoryName}"? This cannot be undone.`)) {
      return;
    }

    setDeletingId(item.id);
    setError('');

    try {
      await deleteCategory(lmsId, item.id);
      await loadItems();
    } catch (deleteError) {
      setError(deleteError.message || 'Failed to delete category');
    } finally {
      setDeletingId(null);
    }
  };

  if (!currentLms) {
    return <p className="text-gray-400">Select an LMS to manage categories.</p>;
  }

  if (!canManage) {
    return (
      <div className="glass-panel rounded-2xl p-8 text-center">
        <h2 className="font-display text-2xl font-bold text-white">Categories</h2>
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
          <h1 className="font-display text-3xl font-extrabold text-white md:text-4xl">Categories</h1>
          <p className="mt-2 text-gray-400">Organize courses for {currentLms.name}.</p>
        </div>
        <button type="button" onClick={openCreate} className="btn-primary px-5 py-2.5 text-sm">
          New category
        </button>
      </header>

      {error ? (
        <p className="mt-6 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {error}
        </p>
      ) : null}

      <div className="mt-8 glass-panel overflow-hidden rounded-2xl">
        {loading ? (
          <p className="p-8 text-sm text-gray-400">Loading categories…</p>
        ) : items.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-gray-400">No categories yet.</p>
            <button type="button" onClick={openCreate} className="btn-primary mt-4 px-5 py-2.5 text-sm">
              Create your first category
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-brand-blue-lighter/60 bg-brand-blue/40 text-gray-400">
                <tr>
                  <th className="px-5 py-3 font-medium">Photo</th>
                  <th className="px-5 py-3 font-medium">Name</th>
                  <th className="px-5 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr
                    key={item.id}
                    className="border-b border-brand-blue-lighter/40 last:border-b-0 hover:bg-brand-blue/30"
                  >
                    <td className="px-5 py-4">
                      {item.photo ? (
                        <img
                          src={getUploadUrl(item.photo)}
                          alt=""
                          className="h-12 w-12 rounded-lg object-cover"
                        />
                      ) : (
                        <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-brand-blue-lighter/50 text-xs text-gray-500">
                          —
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-4 font-medium text-white">{item.categoryName}</td>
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
          <div className="glass-panel w-full max-w-lg rounded-2xl p-6">
            <h2 className="font-display text-xl font-bold text-white">
              {editingItem ? 'Edit category' : 'New category'}
            </h2>
            <form onSubmit={handleSave} className="mt-5 space-y-4">
              <div>
                <label className="mb-1.5 block text-sm text-gray-300">Category name</label>
                <input
                  required
                  value={form.categoryName}
                  onChange={(event) => setForm((prev) => ({ ...prev, categoryName: event.target.value }))}
                  className={inputClassName}
                  placeholder="Web Development"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm text-gray-300">Photo URL</label>
                <input
                  value={form.photo}
                  onChange={(event) => setForm((prev) => ({ ...prev, photo: event.target.value }))}
                  className={inputClassName}
                  placeholder="https://example.com/photo.jpg"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm text-gray-300">Upload photo</label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoFile}
                  className="block w-full text-sm text-gray-400 file:mr-3 file:rounded-lg file:border-0 file:bg-brand-gold file:px-4 file:py-2 file:text-sm file:font-medium file:text-brand-blue"
                />
              </div>
              <div className="flex gap-3 pt-2">
                <button type="submit" disabled={saving} className="btn-primary px-5 py-2.5 text-sm disabled:opacity-60">
                  {saving ? 'Saving…' : editingItem ? 'Save changes' : 'Create category'}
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
