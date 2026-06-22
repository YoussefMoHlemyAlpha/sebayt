'use client';

import { useCallback, useEffect, useState } from 'react';
import { useDashboard } from '../DashboardContext';
import { canManagePermission, inputClassName } from '@/components/dashboard/formStyles';
import {
  deleteMediaFile,
  getMediaFiles,
  getMediaPreviewUrl,
  getUploadUrl,
  uploadMediaFile
} from '@/lib/api';

const FILE_TYPE_LABELS = {
  Video: 'Video',
  Content: 'Content (PDF/PPT)'
};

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

const readVideoDuration = (file) =>
  new Promise((resolve) => {
    if (!file?.type?.startsWith('video/')) {
      resolve(null);
      return;
    }
    const video = document.createElement('video');
    const objectUrl = URL.createObjectURL(file);
    video.preload = 'metadata';
    video.onloadedmetadata = () => {
      const duration = Number.isFinite(video.duration) ? video.duration : null;
      URL.revokeObjectURL(objectUrl);
      resolve(duration);
    };
    video.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(null);
    };
    video.src = objectUrl;
  });

export default function MediaPage() {
  const { currentLms } = useDashboard();
  const lmsId = currentLms ? currentLms.id : null;
  const canManage = canManagePermission(currentLms, 'manage_courses');

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [deletingId, setDeletingId] = useState(null);
  const [viewingId, setViewingId] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);

  const loadItems = useCallback(async () => {
    if (!lmsId) {
      return;
    }

    setLoading(true);
    setError('');

    try {
      const data = await getMediaFiles(lmsId);
      setItems(data);
    } catch (loadError) {
      setError(loadError.message || 'Failed to load media files');
    } finally {
      setLoading(false);
    }
  }, [lmsId]);

  useEffect(() => {
    const timer = window.setTimeout(loadItems, 0);
    return () => window.clearTimeout(timer);
  }, [loadItems]);

  const openUpload = () => {
    setTitle('');
    setFile(null);
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setTitle('');
    setFile(null);
  };

  const handleUpload = async (event) => {
    event.preventDefault();

    if (!file) {
      setError('Please select a file to upload');
      return;
    }

    setUploading(true);
    setError('');

    try {
      const durationSeconds = await readVideoDuration(file);
      await uploadMediaFile(lmsId, file, title || file.name, durationSeconds);
      closeModal();
      await loadItems();
    } catch (uploadError) {
      setError(uploadError.message || 'Failed to upload media file');
    } finally {
      setUploading(false);
    }
  };

  // Protected media is served only via a short-lived signed URL (Decision 44):
  // fetch one on demand, then open it.
  const handleView = async (item) => {
    setViewingId(item.id);
    setError('');

    try {
      const data = await getMediaPreviewUrl(lmsId, item.id);
      window.open(getUploadUrl(data.url), '_blank', 'noopener,noreferrer');
    } catch (viewError) {
      setError(viewError.message || 'Could not open the file');
    } finally {
      setViewingId(null);
    }
  };

  const handleDelete = async (item) => {
    if (!window.confirm(`Delete "${item.title}"? This cannot be undone.`)) {
      return;
    }

    setDeletingId(item.id);
    setError('');

    try {
      await deleteMediaFile(lmsId, item.id);
      await loadItems();
    } catch (deleteError) {
      // Decision 46 — deletion is blocked while a course section references it;
      // surface where it is used so the admin can reassign/remove first.
      if (deleteError.usage && deleteError.usage.length) {
        const courses = deleteError.usage.map((u) => u.courseTitle).join(', ');
        setError(`${deleteError.message} Used in: ${courses}.`);
      } else {
        setError(deleteError.message || 'Failed to delete media file');
      }
    } finally {
      setDeletingId(null);
    }
  };

  if (!currentLms) {
    return <p className="text-gray-400">Select an LMS to manage media files.</p>;
  }

  if (!canManage) {
    return (
      <div className="glass-panel rounded-2xl p-8 text-center">
        <h2 className="font-display text-2xl font-bold text-white">Media library</h2>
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
          <h1 className="font-display text-3xl font-extrabold text-white md:text-4xl">Media library</h1>
          <p className="mt-2 text-gray-400">
            Upload and manage videos and content files (PDF/PPT) for {currentLms.name}.
          </p>
        </div>
        <button type="button" onClick={openUpload} className="btn-primary px-5 py-2.5 text-sm">
          Upload file
        </button>
      </header>

      {error ? (
        <p className="mt-6 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {error}
        </p>
      ) : null}

      <div className="mt-8 glass-panel overflow-hidden rounded-2xl">
        {loading ? (
          <p className="p-8 text-sm text-gray-400">Loading media files…</p>
        ) : items.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-gray-400">No media files uploaded yet.</p>
            <button type="button" onClick={openUpload} className="btn-primary mt-4 px-5 py-2.5 text-sm">
              Upload your first file
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-brand-blue-lighter/60 bg-brand-blue/40 text-gray-400">
                <tr>
                  <th className="px-5 py-3 font-medium">Title</th>
                  <th className="px-5 py-3 font-medium">Type</th>
                  <th className="px-5 py-3 font-medium">Size (MB)</th>
                  <th className="px-5 py-3 font-medium">Uploaded</th>
                  <th className="px-5 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr
                    key={item.id}
                    className="border-b border-brand-blue-lighter/40 last:border-b-0 hover:bg-brand-blue/30"
                  >
                    <td className="px-5 py-4 font-medium text-white">{item.title}</td>
                    <td className="px-5 py-4 text-gray-300">
                      {FILE_TYPE_LABELS[item.fileType] || item.fileType || '—'}
                    </td>
                    <td className="px-5 py-4 text-gray-300">
                      {item.sizeMb != null ? item.sizeMb.toFixed(2) : '—'}
                    </td>
                    <td className="px-5 py-4 text-gray-300">{formatDate(item.uploadedAt)}</td>
                    <td className="px-5 py-4">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          disabled={viewingId === item.id}
                          onClick={() => handleView(item)}
                          className="rounded-lg border border-brand-blue-lighter px-3 py-1.5 text-xs font-medium text-gray-200 transition hover:border-brand-gold/50 hover:text-white disabled:opacity-60"
                        >
                          {viewingId === item.id ? 'Opening…' : 'View'}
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
            <h2 className="font-display text-xl font-bold text-white">Upload media file</h2>
            <form onSubmit={handleUpload} className="mt-5 space-y-4">
              <div>
                <label className="mb-1.5 block text-sm text-gray-300">Title</label>
                <input
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  className={inputClassName}
                  placeholder="Optional — defaults to file name"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm text-gray-300">File</label>
                <input
                  required
                  type="file"
                  accept="video/*,application/pdf,.ppt,.pptx,image/*,.doc,.docx,.txt"
                  onChange={(event) => setFile(event.target.files?.[0] || null)}
                  className="block w-full text-sm text-gray-400 file:mr-3 file:rounded-lg file:border-0 file:bg-brand-gold file:px-4 file:py-2 file:text-sm file:font-medium file:text-brand-blue"
                />
                <p className="mt-1 text-xs text-gray-500">
                  Videos are classified as Video; PDFs, PPTs, and documents as Content. Max 200 MB.
                </p>
              </div>
              <div className="flex gap-3 pt-2">
                <button type="submit" disabled={uploading} className="btn-primary px-5 py-2.5 text-sm disabled:opacity-60">
                  {uploading ? 'Uploading…' : 'Upload'}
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
