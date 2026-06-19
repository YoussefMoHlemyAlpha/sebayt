'use client';

import { useCallback, useEffect, useState } from 'react';
import { useDashboard } from '../DashboardContext';
import { canManagePermission, inputClassName } from '@/components/dashboard/formStyles';
import {
  getCoupons,
  createCouponApi,
  updateCouponApi,
  deleteCouponApi,
  getMonetizationPlans
} from '@/lib/api';

const emptyForm = () => ({
  coupon_name: '',
  coupon_type: 'percentage',
  discount_Value: 10,
  Minimum_Activation: 0,
  Monetization_plans_IDs: [],
  usageLimit: '',
  perStudentLimit: '',
  validFrom: '',
  validUntil: ''
});

const toDateInput = (value) => (value ? new Date(value).toISOString().slice(0, 10) : '');

export default function CouponsPage() {
  const { currentLms } = useDashboard();
  const lmsId = currentLms ? currentLms.id : null;
  const canManage = canManagePermission(currentLms, 'manage_payments');

  const [coupons, setCoupons] = useState([]);
  const [plans, setPlans] = useState([]);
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
      const [c, p] = await Promise.all([getCoupons(lmsId), getMonetizationPlans(lmsId)]);
      setCoupons(c);
      setPlans(p);
    } catch (e) {
      setError(e.message || 'Failed to load coupons');
    } finally {
      setLoading(false);
    }
  }, [lmsId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const openCreate = () => {
    setEditingItem(null);
    setForm(emptyForm());
    setModalOpen(true);
  };

  const openEdit = (coupon) => {
    setEditingItem(coupon);
    setForm({
      coupon_name: coupon.couponName,
      coupon_type: coupon.couponType,
      discount_Value: coupon.discountValue,
      Minimum_Activation: coupon.minimumActivation || 0,
      Monetization_plans_IDs: (coupon.monetizationPlanIds || []).map(String),
      usageLimit: coupon.usageLimit ?? '',
      perStudentLimit: coupon.perStudentLimit ?? '',
      validFrom: toDateInput(coupon.validFrom),
      validUntil: toDateInput(coupon.validUntil)
    });
    setModalOpen(true);
  };

  const togglePlan = (planId) => {
    setForm((prev) => {
      const has = prev.Monetization_plans_IDs.includes(planId);
      return {
        ...prev,
        Monetization_plans_IDs: has
          ? prev.Monetization_plans_IDs.filter((id) => id !== planId)
          : [...prev.Monetization_plans_IDs, planId]
      };
    });
  };

  const handleSave = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const payload = {
        lmsId,
        coupon_name: form.coupon_name.trim(),
        coupon_type: form.coupon_type,
        discount_Value: Number(form.discount_Value),
        Minimum_Activation: Number(form.Minimum_Activation) || 0,
        Monetization_plans_IDs: form.Monetization_plans_IDs,
        usageLimit: form.usageLimit === '' ? null : Number(form.usageLimit),
        perStudentLimit: form.perStudentLimit === '' ? null : Number(form.perStudentLimit),
        validFrom: form.validFrom || null,
        validUntil: form.validUntil || null
      };
      if (editingItem) {
        await updateCouponApi(editingItem.id, payload);
      } else {
        await createCouponApi(payload);
      }
      setModalOpen(false);
      await loadAll();
    } catch (e) {
      setError(e.message || 'Failed to save coupon');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (coupon) => {
    if (!window.confirm(`Delete coupon "${coupon.couponName}"?`)) return;
    setBusyId(coupon.id);
    setError('');
    try {
      await deleteCouponApi(coupon.id, lmsId);
      await loadAll();
    } catch (e) {
      setError(e.message || 'Failed to delete coupon');
    } finally {
      setBusyId(null);
    }
  };

  if (!currentLms) return <p className="text-gray-400">Select an LMS to manage coupons.</p>;
  if (!canManage) {
    return (
      <div className="glass-panel rounded-2xl p-8 text-center">
        <h2 className="font-display text-2xl font-bold text-white">Coupons</h2>
        <p className="mt-2 text-gray-400">You need the <span className="text-brand-gold">Manage payments</span> permission.</p>
      </div>
    );
  }

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-brand-blue-lighter/60 pb-6">
        <div>
          <h1 className="font-display text-3xl font-extrabold text-white md:text-4xl">Coupons</h1>
          <p className="mt-2 text-gray-400">Percentage or fixed discounts for {currentLms.name}.</p>
        </div>
        <button type="button" onClick={openCreate} className="btn-primary px-5 py-2.5 text-sm">New coupon</button>
      </header>

      {error ? (
        <p className="mt-6 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</p>
      ) : null}

      <div className="mt-8 glass-panel overflow-hidden rounded-2xl">
        {loading ? (
          <p className="p-8 text-sm text-gray-400">Loading coupons…</p>
        ) : coupons.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-gray-400">No coupons yet.</p>
            <button type="button" onClick={openCreate} className="btn-primary mt-4 px-5 py-2.5 text-sm">Create your first coupon</button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-brand-blue-lighter/60 bg-brand-blue/40 text-gray-400">
                <tr>
                  <th className="px-5 py-3 font-medium">Code</th>
                  <th className="px-5 py-3 font-medium">Discount</th>
                  <th className="px-5 py-3 font-medium">Minimum</th>
                  <th className="px-5 py-3 font-medium">Applies to</th>
                  <th className="px-5 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {coupons.map((coupon) => (
                  <tr key={coupon.id} className="border-b border-brand-blue-lighter/40 last:border-b-0 hover:bg-brand-blue/30">
                    <td className="px-5 py-4 font-medium text-white">{coupon.couponName}</td>
                    <td className="px-5 py-4 text-gray-300">
                      {coupon.couponType === 'percentage' ? `${coupon.discountValue}%` : `${currentLms.currency || ''} ${coupon.discountValue}`}
                    </td>
                    <td className="px-5 py-4 text-gray-300">{coupon.minimumActivation || '—'}</td>
                    <td className="px-5 py-4 text-gray-300">
                      {(coupon.monetizationPlanIds || []).length === 0 ? 'All plans' : `${coupon.monetizationPlanIds.length} plan(s)`}
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex justify-end gap-2">
                        <button type="button" onClick={() => openEdit(coupon)} className="rounded-lg border border-brand-blue-lighter px-3 py-1.5 text-xs font-medium text-gray-200 transition hover:border-brand-gold/50 hover:text-white">Edit</button>
                        <button type="button" disabled={busyId === coupon.id} onClick={() => handleDelete(coupon)} className="rounded-lg border border-red-500/30 px-3 py-1.5 text-xs font-medium text-red-300 transition hover:bg-red-500/10 disabled:opacity-60">
                          {busyId === coupon.id ? 'Deleting…' : 'Delete'}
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
            <h2 className="font-display text-xl font-bold text-white">{editingItem ? 'Edit coupon' : 'New coupon'}</h2>
            <form onSubmit={handleSave} className="mt-5 space-y-4">
              <div>
                <label className="mb-1.5 block text-sm text-gray-300">Code (no spaces)</label>
                <input required value={form.coupon_name} onChange={(e) => setForm((p) => ({ ...p, coupon_name: e.target.value }))} className={inputClassName} placeholder="LAUNCH20" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1.5 block text-sm text-gray-300">Type</label>
                  <select value={form.coupon_type} onChange={(e) => setForm((p) => ({ ...p, coupon_type: e.target.value }))} className={inputClassName}>
                    <option value="percentage">Percentage</option>
                    <option value="fixed">Fixed</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1.5 block text-sm text-gray-300">Value</label>
                  <input type="number" min="0" step="0.01" value={form.discount_Value} onChange={(e) => setForm((p) => ({ ...p, discount_Value: e.target.value }))} className={inputClassName} />
                </div>
              </div>
              <div>
                <label className="mb-1.5 block text-sm text-gray-300">Minimum cart total (0 = none)</label>
                <input type="number" min="0" step="0.01" value={form.Minimum_Activation} onChange={(e) => setForm((p) => ({ ...p, Minimum_Activation: e.target.value }))} className={inputClassName} />
              </div>
              <div>
                <label className="mb-1.5 block text-sm text-gray-300">Applies to plans (none = all)</label>
                <div className="max-h-40 overflow-y-auto rounded-lg border border-brand-blue-lighter/60 p-2">
                  {plans.length === 0 ? (
                    <p className="px-2 py-1 text-xs text-gray-500">No plans yet.</p>
                  ) : (
                    plans.map((plan) => (
                      <label key={plan.id} className="flex items-center gap-2 px-2 py-1 text-sm text-gray-200">
                        <input
                          type="checkbox"
                          checked={form.Monetization_plans_IDs.includes(String(plan.id))}
                          onChange={() => togglePlan(String(plan.id))}
                        />
                        {plan.name || `${plan.assetType} · ${plan.price}`}
                      </label>
                    ))
                  )}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1.5 block text-sm text-gray-300">Total redemption limit</label>
                  <input type="number" min="0" placeholder="Unlimited" value={form.usageLimit} onChange={(e) => setForm((p) => ({ ...p, usageLimit: e.target.value }))} className={inputClassName} />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm text-gray-300">Per-student limit</label>
                  <input type="number" min="0" placeholder="Unlimited" value={form.perStudentLimit} onChange={(e) => setForm((p) => ({ ...p, perStudentLimit: e.target.value }))} className={inputClassName} />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm text-gray-300">Valid from</label>
                  <input type="date" value={form.validFrom} onChange={(e) => setForm((p) => ({ ...p, validFrom: e.target.value }))} className={inputClassName} />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm text-gray-300">Valid until</label>
                  <input type="date" value={form.validUntil} onChange={(e) => setForm((p) => ({ ...p, validUntil: e.target.value }))} className={inputClassName} />
                </div>
              </div>

              <div className="flex gap-3 pt-2">
                <button type="submit" disabled={saving} className="btn-primary px-5 py-2.5 text-sm disabled:opacity-60">
                  {saving ? 'Saving…' : editingItem ? 'Save changes' : 'Create coupon'}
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
