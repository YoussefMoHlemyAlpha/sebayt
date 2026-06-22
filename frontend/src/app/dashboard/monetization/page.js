'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useDashboard } from '../DashboardContext';
import { canManagePermission, inputClassName } from '@/components/dashboard/formStyles';
import {
  getMonetizationPlans,
  createMonetizationPlan,
  updateMonetizationPlan,
  archiveMonetizationPlan,
  getCourses,
  getBundles,
  getCategories
} from '@/lib/api';

const ASSET_TYPES = ['Course', 'Bundle', 'Category', 'Platform'];
const MONETIZATION_TYPES = ['ONE_TIME', 'SUBSCRIPTION', 'MANUAL_ONLY'];
const POLICY_TYPES = ['LIFETIME', 'EXPIRES_AFTER_X', 'ENDS_ON_DATE'];

const emptyForm = () => ({
  name: '',
  asset_type: 'Course',
  asset_id: '',
  monetization_type: 'ONE_TIME',
  price: 0,
  policyType: 'LIFETIME',
  durationDays: 30,
  fixedEndDate: '',
  allowExtensionRequest: false
});

const policyLabel = (policy) => {
  if (!policy || !policy.type || policy.type === 'LIFETIME') return 'Lifetime';
  if (policy.type === 'EXPIRES_AFTER_X') return `${policy.duration_days || 0} days`;
  if (policy.type === 'ENDS_ON_DATE' && policy.fixed_end_date) return `Ends ${String(policy.fixed_end_date).slice(0, 10)}`;
  return 'Lifetime';
};

export default function MonetizationPage() {
  const { currentLms } = useDashboard();
  const lmsId = currentLms ? currentLms.id : null;
  const canManage = canManagePermission(currentLms, 'manage_payments');

  const [plans, setPlans] = useState([]);
  const [courses, setCourses] = useState([]);
  const [bundles, setBundles] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [form, setForm] = useState(emptyForm());
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const loadAll = useCallback(async () => {
    if (!lmsId) return;
    setLoading(true);
    setError('');
    try {
      const [p, c, b, cat] = await Promise.all([
        getMonetizationPlans(lmsId),
        getCourses(lmsId),
        getBundles(lmsId),
        getCategories(lmsId)
      ]);
      setPlans(p);
      setCourses(c);
      setBundles(b);
      setCategories(cat);
    } catch (e) {
      setError(e.message || 'Failed to load plans');
    } finally {
      setLoading(false);
    }
  }, [lmsId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const assetName = useMemo(() => {
    const map = new Map();
    courses.forEach((c) => map.set(`Course:${c.id}`, c.title || c.Title));
    bundles.forEach((b) => map.set(`Bundle:${b.id}`, b.name || b.bundleName || b.Bundle_name));
    categories.forEach((c) => map.set(`Category:${c.id}`, c.categoryName || c.Category_Name));
    return (type, id) => (type === 'Platform' ? 'Platform' : map.get(`${type}:${id}`) || '—');
  }, [courses, bundles, categories]);

  const assetOptions = (type) => {
    if (type === 'Course') return courses.map((c) => ({ id: c.id, label: c.title || c.Title }));
    if (type === 'Bundle') return bundles.map((b) => ({ id: b.id, label: b.name || b.Bundle_name }));
    if (type === 'Category') return categories.map((c) => ({ id: c.id, label: c.categoryName || c.Category_Name }));
    return [];
  };

  const openCreate = () => {
    setEditingItem(null);
    setForm(emptyForm());
    setModalOpen(true);
  };

  const openEdit = (plan) => {
    setEditingItem(plan);
    setForm({
      name: plan.name || '',
      asset_type: plan.assetType,
      asset_id: plan.assetId || '',
      monetization_type: plan.monetizationType,
      price: plan.price,
      policyType: plan.defaultPolicy ? plan.defaultPolicy.type : 'LIFETIME',
      durationDays: plan.defaultPolicy ? plan.defaultPolicy.duration_days || 30 : 30,
      fixedEndDate: plan.defaultPolicy && plan.defaultPolicy.fixed_end_date
        ? String(plan.defaultPolicy.fixed_end_date).slice(0, 10)
        : '',
      allowExtensionRequest: Boolean(
        plan.defaultPolicy && plan.defaultPolicy.allow_extension_request
      )
    });
    setModalOpen(true);
  };

  const buildPolicy = () => {
    if (form.policyType === 'EXPIRES_AFTER_X') {
      return {
        type: 'EXPIRES_AFTER_X',
        duration_days: Number(form.durationDays),
        allow_extension_request:
          form.monetization_type !== 'SUBSCRIPTION' && form.allowExtensionRequest
      };
    }
    if (form.policyType === 'ENDS_ON_DATE') {
      return {
        type: 'ENDS_ON_DATE',
        fixed_end_date: form.fixedEndDate,
        allow_extension_request:
          form.monetization_type !== 'SUBSCRIPTION' && form.allowExtensionRequest
      };
    }
    return { type: 'LIFETIME' };
  };

  const handleSave = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const policy = buildPolicy();
      if (editingItem) {
        await updateMonetizationPlan(editingItem.id, {
          lmsId,
          name: form.name,
          price: Number(form.price),
          monetization_type: form.monetization_type,
          default_policy: policy
        });
      } else {
        await createMonetizationPlan({
          lmsId,
          name: form.name,
          asset_type: form.asset_type,
          asset_id: form.asset_type === 'Platform' ? null : form.asset_id,
          monetization_type: form.monetization_type,
          price: Number(form.price),
          default_policy: policy
        });
      }
      setModalOpen(false);
      await loadAll();
    } catch (e) {
      setError(e.message || 'Failed to save plan');
    } finally {
      setSaving(false);
    }
  };

  const toggleArchive = async (plan) => {
    const next = !plan.archived;
    if (next && !window.confirm('Archive this plan? Existing students keep their access; it is only hidden from new buyers.')) {
      return;
    }
    setBusyId(plan.id);
    setError('');
    try {
      await archiveMonetizationPlan(plan.id, lmsId, next);
      await loadAll();
    } catch (e) {
      setError(e.message || 'Failed to update plan');
    } finally {
      setBusyId(null);
    }
  };

  if (!currentLms) return <p className="text-gray-400">Select an LMS to manage pricing.</p>;
  if (!canManage) {
    return (
      <div className="glass-panel rounded-2xl p-8 text-center">
        <h2 className="font-display text-2xl font-bold text-white">Pricing &amp; plans</h2>
        <p className="mt-2 text-gray-400">You need the <span className="text-brand-gold">Manage payments</span> permission.</p>
      </div>
    );
  }

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-brand-blue-lighter/60 pb-6">
        <div>
          <h1 className="font-display text-3xl font-extrabold text-white md:text-4xl">Pricing &amp; plans</h1>
          <p className="mt-2 text-gray-400">Attach prices to courses, bundles, categories, or the whole platform.</p>
        </div>
        <button type="button" onClick={openCreate} className="btn-primary px-5 py-2.5 text-sm">New plan</button>
      </header>

      {error ? (
        <p className="mt-6 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</p>
      ) : null}

      <div className="mt-8 glass-panel overflow-hidden rounded-2xl">
        {loading ? (
          <p className="p-8 text-sm text-gray-400">Loading plans…</p>
        ) : plans.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-gray-400">No plans yet. Create one to start selling.</p>
            <button type="button" onClick={openCreate} className="btn-primary mt-4 px-5 py-2.5 text-sm">Create your first plan</button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-brand-blue-lighter/60 bg-brand-blue/40 text-gray-400">
                <tr>
                  <th className="px-5 py-3 font-medium">Asset</th>
                  <th className="px-5 py-3 font-medium">Plan</th>
                  <th className="px-5 py-3 font-medium">Type</th>
                  <th className="px-5 py-3 font-medium">Access</th>
                  <th className="px-5 py-3 font-medium">Price</th>
                  <th className="px-5 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {plans.map((plan) => (
                  <tr key={plan.id} className={`border-b border-brand-blue-lighter/40 last:border-b-0 hover:bg-brand-blue/30 ${plan.archived ? 'opacity-50' : ''}`}>
                    <td className="px-5 py-4 text-gray-200">
                      <span className="text-xs text-gray-500">{plan.assetType}</span>
                      <div className="font-medium text-white">{assetName(plan.assetType, plan.assetId)}</div>
                    </td>
                    <td className="px-5 py-4 text-gray-200">{plan.name || '—'}{plan.archived ? <span className="ml-2 rounded bg-brand-blue-lighter/60 px-2 py-0.5 text-xs">Archived</span> : null}</td>
                    <td className="px-5 py-4 text-gray-300">{plan.monetizationType}</td>
                    <td className="px-5 py-4 text-gray-300">
                      <div>{policyLabel(plan.defaultPolicy)}</div>
                      {plan.monetizationType !== 'SUBSCRIPTION' &&
                      plan.defaultPolicy?.allow_extension_request ? (
                        <div className="mt-1 text-xs text-green-300">Extensions allowed</div>
                      ) : null}
                    </td>
                    <td className="px-5 py-4 font-medium text-white">{plan.price <= 0 ? 'Free' : `${currentLms.currency || ''} ${plan.price}`}</td>
                    <td className="px-5 py-4">
                      <div className="flex justify-end gap-2">
                        <button type="button" onClick={() => openEdit(plan)} className="rounded-lg border border-brand-blue-lighter px-3 py-1.5 text-xs font-medium text-gray-200 transition hover:border-brand-gold/50 hover:text-white">Edit</button>
                        <button type="button" disabled={busyId === plan.id} onClick={() => toggleArchive(plan)} className="rounded-lg border border-brand-blue-lighter px-3 py-1.5 text-xs font-medium text-gray-200 transition hover:border-brand-gold/50 hover:text-white disabled:opacity-60">
                          {plan.archived ? 'Unarchive' : 'Archive'}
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
            <h2 className="font-display text-xl font-bold text-white">{editingItem ? 'Edit plan' : 'New plan'}</h2>
            <form onSubmit={handleSave} className="mt-5 space-y-4">
              <div>
                <label className="mb-1.5 block text-sm text-gray-300">Plan name (optional)</label>
                <input value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} className={inputClassName} placeholder="Lifetime access" />
              </div>

              {!editingItem ? (
                <>
                  <div>
                    <label className="mb-1.5 block text-sm text-gray-300">Asset type</label>
                    <select value={form.asset_type} onChange={(e) => setForm((p) => ({ ...p, asset_type: e.target.value, asset_id: '' }))} className={inputClassName}>
                      {ASSET_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                    </select>
                  </div>
                  {form.asset_type !== 'Platform' ? (
                    <div>
                      <label className="mb-1.5 block text-sm text-gray-300">{form.asset_type}</label>
                      <select required value={form.asset_id} onChange={(e) => setForm((p) => ({ ...p, asset_id: e.target.value }))} className={inputClassName}>
                        <option value="">Select…</option>
                        {assetOptions(form.asset_type).map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                      </select>
                    </div>
                  ) : null}
                </>
              ) : (
                <p className="text-xs text-gray-500">Asset: {editingItem.assetType} · {assetName(editingItem.assetType, editingItem.assetId)} (cannot be changed)</p>
              )}

              <div>
                <label className="mb-1.5 block text-sm text-gray-300">Monetization type</label>
                <select value={form.monetization_type} onChange={(e) => setForm((p) => ({ ...p, monetization_type: e.target.value }))} className={inputClassName}>
                  {MONETIZATION_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-sm text-gray-300">Price (0 = free)</label>
                <input type="number" min="0" step="0.01" value={form.price} onChange={(e) => setForm((p) => ({ ...p, price: e.target.value }))} className={inputClassName} />
              </div>

              <div>
                <label className="mb-1.5 block text-sm text-gray-300">Access policy</label>
                <select value={form.policyType} onChange={(e) => setForm((p) => ({ ...p, policyType: e.target.value }))} className={inputClassName}>
                  {POLICY_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
                {form.policyType === 'LIFETIME' && (form.asset_type === 'Category' || form.asset_type === 'Platform') ? (
                  <p className="mt-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-300">
                    Heads up: a lifetime {form.asset_type} plan means students keep access to all current <em>and future</em> content forever for one payment. Consider a timed plan instead.
                  </p>
                ) : null}
              </div>

              {form.policyType === 'EXPIRES_AFTER_X' ? (
                <div>
                  <label className="mb-1.5 block text-sm text-gray-300">Duration (days)</label>
                  <input type="number" min="1" value={form.durationDays} onChange={(e) => setForm((p) => ({ ...p, durationDays: e.target.value }))} className={inputClassName} />
                  <p className="mt-1 text-xs text-gray-500">Sold as fixed-term access (e.g. “{form.durationDays} days of access”). No auto-renew.</p>
                </div>
              ) : null}

              {form.policyType === 'ENDS_ON_DATE' ? (
                <div>
                  <label className="mb-1.5 block text-sm text-gray-300">Access ends on</label>
                  <input type="date" value={form.fixedEndDate} onChange={(e) => setForm((p) => ({ ...p, fixedEndDate: e.target.value }))} className={inputClassName} />
                </div>
              ) : null}

              {form.monetization_type !== 'SUBSCRIPTION' && form.policyType !== 'LIFETIME' ? (
                <label className="flex items-start gap-3 rounded-lg border border-brand-blue-lighter/70 bg-brand-blue/30 p-3">
                  <input
                    type="checkbox"
                    checked={form.allowExtensionRequest}
                    onChange={(event) =>
                      setForm((previous) => ({
                        ...previous,
                        allowExtensionRequest: event.target.checked
                      }))
                    }
                    className="mt-1 accent-[#FFD700]"
                  />
                  <span>
                    <span className="block text-sm font-medium text-white">
                      Allow extension requests
                    </span>
                    <span className="mt-1 block text-xs text-gray-400">
                      Students can ask for more time from the purchased course page. An LMS admin must approve or decline each request.
                    </span>
                  </span>
                </label>
              ) : null}

              <div className="flex gap-3 pt-2">
                <button type="submit" disabled={saving} className="btn-primary px-5 py-2.5 text-sm disabled:opacity-60">
                  {saving ? 'Saving…' : editingItem ? 'Save changes' : 'Create plan'}
                </button>
                <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary px-5 py-2.5 text-sm">Cancel</button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </>
  );
}
