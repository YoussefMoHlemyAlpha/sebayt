'use client';

import { useCallback, useEffect, useState } from 'react';
import { useDashboard } from '../DashboardContext';
import { canManagePermission } from '@/components/dashboard/formStyles';
import { getTransactions, refundTransaction } from '@/lib/api';

export default function TransactionsPage() {
  const { currentLms } = useDashboard();
  const lmsId = currentLms ? currentLms.id : null;
  const canView = canManagePermission(currentLms, 'view_transactions');
  const canRefund = canManagePermission(currentLms, 'manage_payments');

  const [data, setData] = useState({ transactions: [], total: 0, page: 1, limit: 50 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [refunding, setRefunding] = useState(null);

  const load = useCallback(async () => {
    if (!lmsId) return;
    setLoading(true);
    setError('');
    try {
      const result = await getTransactions(lmsId, page, 50);
      setData(result);
    } catch (e) {
      setError(e.message || 'Failed to load transactions');
    } finally {
      setLoading(false);
    }
  }, [lmsId, page]);

  useEffect(() => {
    load();
  }, [load]);

  const handleRefund = async (txn) => {
    const reason = window.prompt('Refund reason (revokes the related access; certificates are kept):', '');
    if (reason === null) return;
    setRefunding(txn.id);
    setError('');
    try {
      await refundTransaction(txn.id, lmsId, reason);
      await load();
    } catch (e) {
      setError(e.message || 'Refund failed');
    } finally {
      setRefunding(null);
    }
  };

  if (!currentLms) return <p className="text-gray-400">Select an LMS to view transactions.</p>;
  if (!canView) {
    return (
      <div className="glass-panel rounded-2xl p-8 text-center">
        <h2 className="font-display text-2xl font-bold text-white">Transactions</h2>
        <p className="mt-2 text-gray-400">You need the <span className="text-brand-gold">View transactions</span> permission.</p>
      </div>
    );
  }

  const totalPages = Math.max(1, Math.ceil((data.total || 0) / (data.limit || 50)));
  const isReversal = (t) => t.amountSpent < 0;

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-brand-blue-lighter/60 pb-6">
        <div>
          <h1 className="font-display text-3xl font-extrabold text-white md:text-4xl">Transactions</h1>
          <p className="mt-2 text-gray-400">Sales and refunds for {currentLms.name}.</p>
        </div>
      </header>

      {error ? (
        <p className="mt-6 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</p>
      ) : null}

      <div className="mt-8 glass-panel overflow-hidden rounded-2xl">
        {loading ? (
          <p className="p-8 text-sm text-gray-400">Loading transactions…</p>
        ) : data.transactions.length === 0 ? (
          <p className="p-8 text-center text-gray-400">No transactions yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-brand-blue-lighter/60 bg-brand-blue/40 text-gray-400">
                <tr>
                  <th className="px-5 py-3 font-medium">Date</th>
                  <th className="px-5 py-3 font-medium">Asset</th>
                  <th className="px-5 py-3 font-medium">Gateway</th>
                  <th className="px-5 py-3 font-medium">Amount</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {data.transactions.map((t) => (
                  <tr key={t.id} className="border-b border-brand-blue-lighter/40 last:border-b-0 hover:bg-brand-blue/30">
                    <td className="px-5 py-4 text-gray-300">{t.dateAndTime ? new Date(t.dateAndTime).toLocaleString() : '—'}</td>
                    <td className="px-5 py-4 text-gray-200">
                      <span className="text-xs text-gray-500">{t.assetType || '—'}</span>
                      <div className="font-medium text-white">{t.assetName || '—'}</div>
                    </td>
                    <td className="px-5 py-4 text-gray-300">{t.gatewayType}</td>
                    <td className="px-5 py-4 font-medium text-white">{t.currency} {t.amountSpent}</td>
                    <td className="px-5 py-4">
                      {isReversal(t) ? (
                        <span className="rounded bg-red-500/15 px-2 py-0.5 text-xs text-red-300">Reversal</span>
                      ) : t.status === 'refunded' ? (
                        <span className="rounded bg-red-500/15 px-2 py-0.5 text-xs text-red-300">Refunded</span>
                      ) : (
                        <span className="rounded bg-green-500/15 px-2 py-0.5 text-xs text-green-300">Completed</span>
                      )}
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex justify-end">
                        {canRefund && !isReversal(t) && t.status !== 'refunded' ? (
                          <button
                            type="button"
                            disabled={refunding === t.id}
                            onClick={() => handleRefund(t)}
                            className="rounded-lg border border-red-500/30 px-3 py-1.5 text-xs font-medium text-red-300 transition hover:bg-red-500/10 disabled:opacity-60"
                          >
                            {refunding === t.id ? 'Refunding…' : 'Refund'}
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {totalPages > 1 ? (
        <div className="mt-4 flex items-center justify-center gap-3 text-sm text-gray-300">
          <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="btn-secondary px-4 py-2 disabled:opacity-50">Previous</button>
          <span>Page {data.page} of {totalPages}</span>
          <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} className="btn-secondary px-4 py-2 disabled:opacity-50">Next</button>
        </div>
      ) : null}
    </>
  );
}
