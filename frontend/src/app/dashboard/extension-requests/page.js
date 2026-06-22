'use client';

import { useCallback, useEffect, useState } from 'react';
import { useDashboard } from '../DashboardContext';
import { canManagePermission, inputClassName } from '@/components/dashboard/formStyles';
import { getExtensionRequests, reviewExtensionRequest } from '@/lib/api';

const STATUS_STYLES = {
  PENDING: 'bg-amber-500/15 text-amber-300',
  APPROVED: 'bg-green-500/15 text-green-300',
  DISAPPROVED: 'bg-red-500/15 text-red-300'
};
const STATUS_LABELS = {
  PENDING: 'Pending',
  APPROVED: 'Approved',
  DISAPPROVED: 'Declined'
};

// yyyy-mm-dd for a date input, from an ISO date or "now + days".
const toDateInput = (value) => {
  const d = value ? new Date(value) : new Date();
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
};
const plusDays = (base, days) => {
  const d = base ? new Date(base) : new Date();
  const from = d.getTime() > Date.now() ? d : new Date();
  from.setDate(from.getDate() + days);
  return from.toISOString().slice(0, 10);
};

export default function ExtensionRequestsPage() {
  const { currentLms } = useDashboard();
  const lmsId = currentLms ? currentLms.id : null;
  const canManage = canManagePermission(currentLms, 'manage_enrollments');

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modal, setModal] = useState(null); // { request, action }
  const [newDate, setNewDate] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!lmsId) return;
    setLoading(true);
    setError('');
    try {
      setItems(await getExtensionRequests(lmsId));
    } catch (e) {
      setError(e.message || 'Failed to load extension requests');
    } finally {
      setLoading(false);
    }
  }, [lmsId]);

  useEffect(() => {
    load();
  }, [load]);

  const openApprove = (request) => {
    setModal({ request, action: 'APPROVE' });
    setNewDate(plusDays(request.currentExpiresAt, 30));
    setNote('');
  };
  const openDisapprove = (request) => {
    setModal({ request, action: 'DISAPPROVE' });
    setNote('');
  };

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const payload = { lmsId, action: modal.action, adminResponseNote: note };
      if (modal.action === 'APPROVE') {
        if (!newDate) throw new Error('Choose a new expiry date');
        payload.newExpiresAt = new Date(newDate).toISOString();
      } else if (!note.trim()) {
        throw new Error('A note is required when disapproving');
      }
      await reviewExtensionRequest(modal.request.id, payload);
      setModal(null);
      await load();
    } catch (err) {
      setError(err.message || 'Failed to submit review');
    } finally {
      setSaving(false);
    }
  };

  if (!currentLms) return <p className="text-gray-400">Select an LMS to review extension requests.</p>;
  if (!canManage) {
    return (
      <div className="glass-panel rounded-2xl p-8 text-center">
        <h2 className="font-display text-2xl font-bold text-white">Extension requests</h2>
        <p className="mt-2 text-gray-400">You need the <span className="text-brand-gold">Manage enrollments</span> permission.</p>
      </div>
    );
  }

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-brand-blue-lighter/60 pb-6">
        <div>
          <h1 className="font-display text-3xl font-extrabold text-white md:text-4xl">Extension requests</h1>
          <p className="mt-2 text-gray-400">Approve with an explicit new expiry date, or decline with a note.</p>
        </div>
      </header>

      {error ? (
        <p className="mt-6 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</p>
      ) : null}

      <div className="mt-8 glass-panel overflow-hidden rounded-2xl">
        {loading ? (
          <p className="p-8 text-sm text-gray-400">Loading requests…</p>
        ) : items.length === 0 ? (
          <p className="p-8 text-center text-gray-400">No extension requests yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-brand-blue-lighter/60 bg-brand-blue/40 text-gray-400">
                <tr>
                  <th className="px-5 py-3 font-medium">Student</th>
                  <th className="px-5 py-3 font-medium">Asset</th>
                  <th className="px-5 py-3 font-medium">Current expiry</th>
                  <th className="px-5 py-3 font-medium">Reason</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((req) => (
                  <tr key={req.id} className="border-b border-brand-blue-lighter/40 last:border-b-0 hover:bg-brand-blue/30 align-top">
                    <td className="px-5 py-4 text-gray-200">
                      <div className="font-medium text-white">{req.studentName || '—'}</div>
                      <div className="text-xs text-gray-500">{req.studentEmail || ''}</div>
                    </td>
                    <td className="px-5 py-4 text-gray-200">
                      <span className="text-xs text-gray-500">{req.assetType || '—'}</span>
                      <div>{req.assetName || '—'}</div>
                    </td>
                    <td className="px-5 py-4 text-gray-300">{req.currentExpiresAt ? new Date(req.currentExpiresAt).toLocaleDateString() : '—'}</td>
                    <td className="px-5 py-4 text-gray-300 max-w-xs">{req.message}</td>
                    <td className="px-5 py-4">
                      <span className={`rounded px-2 py-0.5 text-xs ${STATUS_STYLES[req.status] || ''}`}>
                        {STATUS_LABELS[req.status] || req.status}
                      </span>
                      {req.status === 'APPROVED' && req.newExpiresAt ? (
                        <div className="mt-1 text-xs text-gray-500">→ {new Date(req.newExpiresAt).toLocaleDateString()}</div>
                      ) : null}
                    </td>
                    <td className="px-5 py-4">
                      {req.status === 'PENDING' ? (
                        <div className="flex justify-end gap-2">
                          <button type="button" onClick={() => openApprove(req)} className="rounded-lg border border-green-500/30 px-3 py-1.5 text-xs font-medium text-green-300 transition hover:bg-green-500/10">Approve</button>
                          <button type="button" onClick={() => openDisapprove(req)} className="rounded-lg border border-red-500/30 px-3 py-1.5 text-xs font-medium text-red-300 transition hover:bg-red-500/10">Decline</button>
                        </div>
                      ) : (
                        <span className="block text-right text-xs text-gray-500">Reviewed</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="glass-panel w-full max-w-lg rounded-2xl p-6">
            <h2 className="font-display text-xl font-bold text-white">
              {modal.action === 'APPROVE' ? 'Approve extension' : 'Decline extension'}
            </h2>
            <p className="mt-1 text-sm text-gray-400">{modal.request.studentName} · {modal.request.assetName}</p>
            <form onSubmit={submit} className="mt-5 space-y-4">
              {modal.action === 'APPROVE' ? (
                <div>
                  <label className="mb-1.5 block text-sm text-gray-300">New expiry date</label>
                  <input type="date" value={newDate} onChange={(e) => setNewDate(e.target.value)} className={inputClassName} />
                  <div className="mt-2 flex gap-2">
                    <button type="button" onClick={() => setNewDate(plusDays(modal.request.currentExpiresAt, 30))} className="rounded-lg border border-brand-blue-lighter px-3 py-1 text-xs text-gray-200 hover:border-brand-gold/50">+30 days</button>
                    <button type="button" onClick={() => setNewDate(plusDays(modal.request.currentExpiresAt, 90))} className="rounded-lg border border-brand-blue-lighter px-3 py-1 text-xs text-gray-200 hover:border-brand-gold/50">+90 days</button>
                  </div>
                </div>
              ) : null}
              <div>
                <label className="mb-1.5 block text-sm text-gray-300">
                  Note {modal.action === 'DISAPPROVE' ? '(required when declining)' : '(optional)'}
                </label>
                <textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} className={inputClassName} />
              </div>
              <div className="flex gap-3 pt-2">
                <button type="submit" disabled={saving} className="btn-primary px-5 py-2.5 text-sm disabled:opacity-60">
                  {saving ? 'Saving…' : modal.action === 'APPROVE' ? 'Approve' : 'Decline'}
                </button>
                <button type="button" onClick={() => setModal(null)} className="btn-secondary px-5 py-2.5 text-sm">Cancel</button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </>
  );
}
