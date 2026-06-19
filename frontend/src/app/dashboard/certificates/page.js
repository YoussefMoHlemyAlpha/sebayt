'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useDashboard } from '../DashboardContext';
import { canManagePermission } from '@/components/dashboard/formStyles';
import { deleteCertificateTemplate, getCertificateTemplates, getUploadUrl } from '@/lib/api';

export default function CertificatesPage() {
  const { currentLms } = useDashboard();
  const lmsId = currentLms ? currentLms.id : null;
  const canManage = canManagePermission(currentLms, 'manage_certificates');

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [deletingId, setDeletingId] = useState(null);

  const loadItems = useCallback(async () => {
    if (!lmsId) {
      return;
    }

    setLoading(true);
    setError('');

    try {
      const data = await getCertificateTemplates(lmsId);
      setItems(data);
    } catch (loadError) {
      setError(loadError.message || 'Failed to load certificate templates');
    } finally {
      setLoading(false);
    }
  }, [lmsId]);

  useEffect(() => {
    loadItems();
  }, [loadItems]);

  const handleDelete = async (item) => {
    if (!window.confirm(`Delete "${item.name}"? This cannot be undone.`)) {
      return;
    }

    setDeletingId(item.id);
    setError('');

    try {
      await deleteCertificateTemplate(lmsId, item.id);
      await loadItems();
    } catch (deleteError) {
      setError(deleteError.message || 'Failed to delete template');
    } finally {
      setDeletingId(null);
    }
  };

  if (!currentLms) {
    return <p className="text-gray-400">Select an LMS to manage certificate templates.</p>;
  }

  if (!canManage) {
    return (
      <div className="glass-panel rounded-2xl p-8 text-center">
        <h2 className="font-display text-2xl font-bold text-white">Certificates</h2>
        <p className="mt-2 text-gray-400">
          You need the <span className="text-brand-gold">Manage certificates</span> permission.
        </p>
      </div>
    );
  }

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-brand-blue-lighter/60 pb-6">
        <div>
          <h1 className="font-display text-3xl font-extrabold text-white md:text-4xl">Certificate templates</h1>
          <p className="mt-2 text-gray-400">Design certificates for {currentLms.name}.</p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/dashboard/certificates/issued"
            className="rounded-lg border border-brand-blue-lighter px-4 py-2.5 text-sm font-medium text-gray-200 transition hover:border-brand-gold/50 hover:text-white"
          >
            Issued certificates
          </Link>
          <Link href="/dashboard/certificates/new" className="btn-primary px-5 py-2.5 text-sm">
            New template
          </Link>
        </div>
      </header>

      {error ? (
        <p className="mt-6 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {error}
        </p>
      ) : null}

      <div className="mt-8 glass-panel overflow-hidden rounded-2xl">
        {loading ? (
          <p className="p-8 text-sm text-gray-400">Loading templates…</p>
        ) : items.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-gray-400">No certificate templates yet.</p>
            <Link href="/dashboard/certificates/new" className="btn-primary mt-4 inline-block px-5 py-2.5 text-sm">
              Create your first template
            </Link>
          </div>
        ) : (
          <div className="grid gap-4 p-5 sm:grid-cols-2 xl:grid-cols-3">
            {items.map((item) => (
              <article
                key={item.id}
                className="overflow-hidden rounded-xl border border-brand-blue-lighter/70 bg-brand-blue/35"
              >
                {item.backgroundUrl ? (
                  <img
                    src={getUploadUrl(item.backgroundUrl)}
                    alt={item.name}
                    className="h-36 w-full object-cover"
                  />
                ) : (
                  <div className="flex h-36 items-center justify-center bg-brand-blue-lighter/40 text-sm text-gray-500">
                    No preview
                  </div>
                )}
                <div className="p-4">
                  <h3 className="font-display text-lg font-semibold text-white">{item.name}</h3>
                  <p className="mt-1 text-xs text-gray-400">
                    {item.certificateFields?.length || 0} mapped field(s)
                  </p>
                  <div className="mt-4 flex gap-2">
                    <Link
                      href={`/dashboard/certificates/${item.id}/edit`}
                      className="rounded-lg border border-brand-blue-lighter px-3 py-1.5 text-xs font-medium text-gray-200 transition hover:border-brand-gold/50 hover:text-white"
                    >
                      Edit
                    </Link>
                    <button
                      type="button"
                      disabled={deletingId === item.id}
                      onClick={() => handleDelete(item)}
                      className="rounded-lg border border-red-500/30 px-3 py-1.5 text-xs font-medium text-red-300 transition hover:bg-red-500/10 disabled:opacity-60"
                    >
                      {deletingId === item.id ? 'Deleting…' : 'Delete'}
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
