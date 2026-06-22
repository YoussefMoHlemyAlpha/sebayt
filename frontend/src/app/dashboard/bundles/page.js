'use client';

import { useCallback, useEffect, useState } from 'react';
import { useDashboard } from '../DashboardContext';
import { canManagePermission, inputClassName } from '@/components/dashboard/formStyles';
import {
  createBundle,
  createMonetizationPlan,
  deleteBundle,
  getBundlePricingCoverage,
  getBundlePublishChecks,
  getBundles,
  getCourses,
  setBundleStatus,
  updateBundle
} from '@/lib/api';

const STEPS = [
  { id: 1, label: 'Bundle details', hint: 'Name and courses' },
  { id: 2, label: 'Pricing', hint: 'Create an access plan' },
  { id: 3, label: 'Publish', hint: 'Review and launch' }
];

const STATUS_BADGE = {
  Published:
    'rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-300',
  Draft:
    'rounded-full border border-brand-blue-lighter bg-brand-blue-lighter/40 px-2.5 py-1 text-xs font-medium text-gray-300',
  Archived:
    'rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-300'
};

const emptyForm = () => ({ name: '', courseIds: [] });
const emptyPricingForm = () => ({
  name: '',
  price: 0,
  policyType: 'LIFETIME',
  durationDays: 30,
  fixedEndDate: '',
  allowExtensionRequest: false
});

const policyLabel = (plan) => {
  const policy = plan.defaultPolicy;
  if (!policy || policy.type === 'LIFETIME') return 'Lifetime access';
  if (policy.type === 'EXPIRES_AFTER_X') {
    return `${policy.duration_days || 0} days of access`;
  }
  if (policy.type === 'ENDS_ON_DATE' && policy.fixed_end_date) {
    return `Access until ${new Date(policy.fixed_end_date).toLocaleDateString()}`;
  }
  return 'Timed access';
};

function WizardProgress({ step, onChange, canNavigate }) {
  return (
    <div>
      <div className="mb-4 h-1.5 overflow-hidden rounded-full bg-brand-blue-lighter/50">
        <span
          className="block h-full rounded-full bg-brand-gold transition-[width] duration-300"
          style={{ width: `${((step - 1) / (STEPS.length - 1)) * 100}%` }}
        />
      </div>
      <ol className="grid gap-3 md:grid-cols-3">
        {STEPS.map((item) => {
          const active = item.id === step;
          const complete = item.id < step;
          return (
            <li key={item.id}>
              <button
                type="button"
                disabled={!canNavigate && item.id > 1}
                onClick={() => onChange?.(item.id)}
                className={`w-full rounded-xl border p-3 text-left transition disabled:cursor-not-allowed disabled:opacity-60 ${
                  active
                    ? 'border-brand-gold/60 bg-brand-gold/10'
                    : complete
                      ? 'border-emerald-500/30 bg-emerald-500/10'
                      : 'border-brand-blue-lighter/60 bg-brand-blue/30 hover:border-brand-gold/30'
                }`}
              >
                <span className="flex items-center gap-3">
                <span
                  className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs font-bold ${
                    active
                      ? 'bg-brand-gold text-brand-blue'
                      : complete
                        ? 'bg-emerald-400 text-brand-blue'
                        : 'bg-brand-blue-lighter text-gray-300'
                  }`}
                >
                  {complete ? '✓' : item.id}
                </span>
                  <span className="min-w-0">
                  <strong className="block truncate text-sm text-white">{item.label}</strong>
                  <span className="block truncate text-xs text-gray-500">{item.hint}</span>
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function PricingStep({
  bundle,
  plans,
  commerceEnabled,
  canManagePayments,
  currency,
  onPlanCreated,
  onContinue,
  onBack
}) {
  const [form, setForm] = useState(emptyPricingForm);
  const [showForm, setShowForm] = useState(plans.length === 0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const activePlans = plans.filter((plan) => !plan.archived);

  const savePlan = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');

    try {
      const defaultPolicy =
        form.policyType === 'EXPIRES_AFTER_X'
          ? {
              type: 'EXPIRES_AFTER_X',
              duration_days: Number(form.durationDays),
              allow_extension_request: form.allowExtensionRequest
            }
          : form.policyType === 'ENDS_ON_DATE'
            ? {
                type: 'ENDS_ON_DATE',
                fixed_end_date: form.fixedEndDate,
                allow_extension_request: form.allowExtensionRequest
              }
            : { type: 'LIFETIME' };

      const created = await createMonetizationPlan({
        lmsId: bundle.lmsId,
        name: form.name,
        asset_type: 'Bundle',
        asset_id: bundle.id,
        monetization_type: 'ONE_TIME',
        price: Number(form.price),
        default_policy: defaultPolicy
      });
      onPlanCreated(created);
      setForm(emptyPricingForm());
      setShowForm(false);
    } catch (saveError) {
      setError(saveError.message || 'Could not create the bundle pricing plan');
    } finally {
      setSaving(false);
    }
  };

  if (!commerceEnabled) {
    return (
      <section className="glass-panel rounded-2xl p-6">
        <p className="text-xs font-semibold uppercase tracking-wider text-brand-gold">Step 2</p>
        <h2 className="mt-2 font-display text-2xl font-bold text-white">Pricing is turned off</h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-gray-400">
          This LMS is browse-only, so a bundle plan is not required to publish.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <button type="button" onClick={onContinue} className="btn-primary px-6 py-2.5">
            Continue to publish →
          </button>
          <button type="button" onClick={onBack} className="btn-secondary px-6 py-2.5 text-sm">
            ← Bundle details
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="glass-panel overflow-hidden rounded-2xl">
      <div className="border-b border-brand-blue-lighter/60 p-6">
        <p className="text-xs font-semibold uppercase tracking-wider text-brand-gold">Step 2</p>
        <h2 className="mt-2 font-display text-2xl font-bold text-white">
          How much does this bundle cost?
        </h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-gray-400">
          A dedicated bundle plan lets students purchase every included course in one action.
        </p>
      </div>

      <div className="p-6">
        {activePlans.length > 0 ? (
          <div>
            <div className="flex items-center gap-2 text-sm text-emerald-300">
              <span>✓</span>
              <strong>This bundle has an active pricing plan.</strong>
            </div>
            <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {activePlans.map((plan) => (
                <article
                  key={plan.id}
                  className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-4"
                >
                  <span className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                    Bundle plan
                  </span>
                  <h3 className="mt-2 font-semibold text-white">{plan.name || 'Bundle access'}</h3>
                  <p className="mt-1 text-sm text-gray-400">{policyLabel(plan)}</p>
                  <p className="mt-3 font-display text-lg font-bold text-white">
                    {Number(plan.price) <= 0 ? 'Free' : `${currency || ''} ${plan.price}`}
                  </p>
                </article>
              ))}
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-5">
            <h3 className="font-semibold text-amber-200">
              Add a pricing plan to publish this bundle
            </h3>
            <p className="mt-2 text-sm leading-6 text-amber-100/70">
              Students currently have no way to purchase this bundle. Create its plan here without
              leaving the setup flow.
            </p>
          </div>
        )}

        {error ? (
          <p className="mt-5 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
            {error}
          </p>
        ) : null}

        {canManagePayments && (showForm || activePlans.length === 0) ? (
          <form
            onSubmit={savePlan}
            className="mt-6 rounded-xl border border-brand-blue-lighter/60 bg-brand-blue/30 p-5"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-bold text-white">Bundle pricing plan</h3>
                <p className="mt-1 text-xs text-gray-500">
                  This plan applies only to “{bundle.name}”.
                </p>
              </div>
              {activePlans.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="text-xs text-gray-400 hover:text-white"
                >
                  Close
                </button>
              ) : null}
            </div>

            <div className="mt-5 grid gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-sm text-gray-300">Plan name</label>
                <input
                  value={form.name}
                  onChange={(event) =>
                    setForm((previous) => ({ ...previous, name: event.target.value }))
                  }
                  className={inputClassName}
                  placeholder="Complete bundle access"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm text-gray-300">Price</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.price}
                  onChange={(event) =>
                    setForm((previous) => ({ ...previous, price: event.target.value }))
                  }
                  className={inputClassName}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm text-gray-300">Access duration</label>
                <select
                  value={form.policyType}
                  onChange={(event) =>
                    setForm((previous) => ({ ...previous, policyType: event.target.value }))
                  }
                  className={inputClassName}
                >
                  <option value="LIFETIME" className="bg-brand-blue">Lifetime</option>
                  <option value="EXPIRES_AFTER_X" className="bg-brand-blue">Number of days</option>
                  <option value="ENDS_ON_DATE" className="bg-brand-blue">Fixed end date</option>
                </select>
              </div>
              {form.policyType === 'EXPIRES_AFTER_X' ? (
                <div>
                  <label className="mb-1.5 block text-sm text-gray-300">Duration in days</label>
                  <input
                    type="number"
                    min="1"
                    value={form.durationDays}
                    onChange={(event) =>
                      setForm((previous) => ({ ...previous, durationDays: event.target.value }))
                    }
                    className={inputClassName}
                  />
                </div>
              ) : null}
              {form.policyType === 'ENDS_ON_DATE' ? (
                <div>
                  <label className="mb-1.5 block text-sm text-gray-300">Access ends on</label>
                  <input
                    type="date"
                    required
                    value={form.fixedEndDate}
                    onChange={(event) =>
                      setForm((previous) => ({ ...previous, fixedEndDate: event.target.value }))
                    }
                    className={inputClassName}
                  />
                </div>
              ) : null}
            </div>

            {form.policyType !== 'LIFETIME' ? (
              <label className="mt-4 flex items-start gap-3 rounded-lg border border-brand-blue-lighter/60 p-3">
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
                  <strong className="block text-sm text-white">Allow extension requests</strong>
                  <span className="mt-1 block text-xs text-gray-500">
                    Students can ask for more time before their bundle access expires.
                  </span>
                </span>
              </label>
            ) : null}

            <button
              type="submit"
              disabled={saving}
              className="btn-primary mt-5 px-5 py-2.5 text-sm disabled:opacity-60"
            >
              {saving ? 'Creating plan…' : 'Create bundle plan'}
            </button>
          </form>
        ) : null}

        {!canManagePayments && activePlans.length === 0 ? (
          <p className="mt-5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
            You need the Manage payments permission to add the required bundle plan.
          </p>
        ) : null}

        {canManagePayments && activePlans.length > 0 && !showForm ? (
          <button
            type="button"
            onClick={() => setShowForm(true)}
            className="mt-5 text-sm font-medium text-brand-gold hover:text-white"
          >
            + Add another bundle plan
          </button>
        ) : null}

        <div className="mt-7 flex flex-wrap gap-3 border-t border-brand-blue-lighter/50 pt-5">
          <button
            type="button"
            disabled={activePlans.length === 0}
            onClick={onContinue}
            className="btn-primary px-6 py-2.5 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Continue to publish →
          </button>
          <button type="button" onClick={onBack} className="btn-secondary px-6 py-2.5 text-sm">
            ← Bundle details
          </button>
        </div>
      </div>
    </section>
  );
}

function PublishStep({ bundle, checks, publishing, error, onPublish, onBack, onEdit }) {
  const ready = checks.length > 0 && checks.every((check) => check.ok);

  return (
    <section className="glass-panel overflow-hidden rounded-2xl">
      <div className="border-b border-brand-blue-lighter/60 p-6">
        <p className="text-xs font-semibold uppercase tracking-wider text-brand-gold">Step 3</p>
        <h2 className="mt-2 font-display text-2xl font-bold text-white">Ready to publish?</h2>
        <p className="mt-2 text-sm text-gray-400">
          Review the launch checks for “{bundle.name}”. It remains a draft until you publish.
        </p>
      </div>
      <div className="p-6">
        <ul className="space-y-3">
          {checks.map((check) => (
            <li
              key={check.key}
              className={`flex items-start gap-3 rounded-xl border p-4 ${
                check.ok
                  ? 'border-emerald-500/25 bg-emerald-500/5'
                  : 'border-red-500/25 bg-red-500/5'
              }`}
            >
              <span className={check.ok ? 'text-emerald-300' : 'text-red-300'}>
                {check.ok ? '✓' : '✗'}
              </span>
              <span>
                <strong className="block text-sm text-white">{check.label}</strong>
                {!check.ok && check.message ? (
                  <span className="mt-1 block text-xs text-gray-400">{check.message}</span>
                ) : null}
              </span>
            </li>
          ))}
        </ul>

        {error ? (
          <p className="mt-5 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
            {error}
          </p>
        ) : null}

        <div className="mt-7 flex flex-wrap gap-3">
          <button
            type="button"
            disabled={!ready || publishing}
            onClick={onPublish}
            className="btn-primary px-6 py-2.5 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {publishing ? 'Publishing…' : 'Publish bundle'}
          </button>
          <button type="button" onClick={onBack} className="btn-secondary px-6 py-2.5 text-sm">
            ← Pricing
          </button>
          {!ready ? (
            <button
              type="button"
              onClick={onEdit}
              className="px-3 py-2.5 text-sm font-medium text-brand-gold"
            >
              Fix bundle details
            </button>
          ) : null}
        </div>
      </div>
    </section>
  );
}

export default function BundlesPage() {
  const { currentLms } = useDashboard();
  const lmsId = currentLms ? currentLms.id : null;
  const canManage = canManagePermission(currentLms, 'manage_courses');
  const canManagePayments = canManagePermission(currentLms, 'manage_payments');
  const commerceEnabled = currentLms?.metadata?.commerce?.enabled !== false;

  const [items, setItems] = useState([]);
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [deletingId, setDeletingId] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [form, setForm] = useState(emptyForm());
  const [saving, setSaving] = useState(false);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [step, setStep] = useState(1);
  const [draftBundle, setDraftBundle] = useState(null);
  const [plans, setPlans] = useState([]);
  const [publishChecks, setPublishChecks] = useState([]);
  const [publishing, setPublishing] = useState(false);
  const [wizardError, setWizardError] = useState('');
  const [publishModal, setPublishModal] = useState(null);

  const loadItems = useCallback(async () => {
    if (!lmsId) return;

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
    const timer = window.setTimeout(loadItems, 0);
    return () => window.clearTimeout(timer);
  }, [loadItems]);

  const toggleCourse = (id) => {
    setForm((previous) => ({
      ...previous,
      courseIds: previous.courseIds.includes(id)
        ? previous.courseIds.filter((courseId) => courseId !== id)
        : [...previous.courseIds, id]
    }));
  };

  const openCreate = () => {
    setDraftBundle(null);
    setForm(emptyForm());
    setPlans([]);
    setPublishChecks([]);
    setWizardError('');
    setStep(1);
    setWizardOpen(true);
  };

  const continueDraft = async (item) => {
    setDraftBundle(item);
    setForm({ name: item.name || '', courseIds: item.courseIds || [] });
    setWizardError('');
    setStep(1);
    setWizardOpen(true);
    try {
      const [coverage, publishStatus] = await Promise.all([
        getBundlePricingCoverage(lmsId, item.id),
        getBundlePublishChecks(lmsId, item.id)
      ]);
      setPlans(coverage.plans || []);
      setPublishChecks(publishStatus.checks || []);
    } catch (loadError) {
      setPlans([]);
      setPublishChecks([]);
      setWizardError(loadError.message || 'Could not load the bundle workflow');
    }
  };

  const closeWizard = async () => {
    setWizardOpen(false);
    setDraftBundle(null);
    setForm(emptyForm());
    setPlans([]);
    setPublishChecks([]);
    setWizardError('');
    setStep(1);
    await loadItems();
  };

  const saveBundleDraft = async (event) => {
    event.preventDefault();
    setWizardError('');

    if (form.courseIds.length === 0) {
      setWizardError('Select at least one course before continuing.');
      return;
    }

    setSaving(true);
    try {
      const payload = { lmsId, name: form.name, courseIds: form.courseIds };
      const bundle = draftBundle
        ? await updateBundle(draftBundle.id, payload)
        : await createBundle(payload);
      const [coverage, publishStatus] = await Promise.all([
        getBundlePricingCoverage(lmsId, bundle.id),
        getBundlePublishChecks(lmsId, bundle.id)
      ]);
      setDraftBundle(bundle);
      setPlans(coverage.plans || []);
      setPublishChecks(publishStatus.checks || []);
      setStep(2);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (saveError) {
      setWizardError(saveError.message || 'Failed to save the bundle draft');
    } finally {
      setSaving(false);
    }
  };

  const continueToPublish = async () => {
    setWizardError('');
    try {
      const status = await getBundlePublishChecks(lmsId, draftBundle.id);
      setPublishChecks(status.checks || []);
      setStep(3);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (statusError) {
      setWizardError(statusError.message || 'Could not review the bundle');
    }
  };

  const publishBundle = async () => {
    setPublishing(true);
    setWizardError('');
    try {
      await setBundleStatus(lmsId, draftBundle.id, 'Published');
      await closeWizard();
    } catch (publishError) {
      setWizardError(publishError.message || 'Could not publish the bundle');
      if (publishError.checks) setPublishChecks(publishError.checks);
    } finally {
      setPublishing(false);
    }
  };

  const handleStatus = async (item, status) => {
    setBusyId(item.id);
    setError('');
    try {
      await setBundleStatus(lmsId, item.id, status);
      await loadItems();
    } catch (statusError) {
      if (statusError.checks) {
        setPublishModal({ title: item.name, checks: statusError.checks });
      } else {
        setError(statusError.message || 'Failed to update bundle status');
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (item) => {
    if (!window.confirm(`Delete bundle "${item.name}"? This cannot be undone.`)) return;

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

  const actionButton =
    'rounded-lg border border-brand-blue-lighter px-3 py-1.5 text-xs font-medium text-gray-200 transition hover:border-brand-gold/50 hover:text-white disabled:opacity-60';

  if (wizardOpen) {
    return (
      <div className="min-w-0">
        <header className="border-b border-brand-blue-lighter/60 pb-6">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-gold">
            Guided setup
          </p>
          <h1 className="mt-2 font-display text-3xl font-extrabold text-white md:text-4xl">
            {draftBundle ? 'Complete your bundle' : 'Create a bundle'}
          </h1>
          <p className="mt-2 text-gray-400">
            Choose the courses, set a price, and publish without leaving this flow.
          </p>
        </header>

        <div className="mt-6">
          <WizardProgress
            step={step}
            canNavigate={Boolean(draftBundle)}
            onChange={(nextStep) => {
              setWizardError('');
              setStep(nextStep);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        </div>

        {wizardError && step < 3 ? (
          <p className="mt-6 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
            {wizardError}
          </p>
        ) : null}

        <div className="mt-8">
          {step === 1 ? (
            <form onSubmit={saveBundleDraft} className="glass-panel rounded-2xl p-6">
              <p className="text-xs font-semibold uppercase tracking-wider text-brand-gold">Step 1</p>
              <h2 className="mt-2 font-display text-2xl font-bold text-white">
                Bundle details and courses
              </h2>
              <p className="mt-2 text-sm text-gray-400">
                Give the bundle a clear name, then choose the courses students receive.
              </p>

              <div className="mt-6">
                <label className="mb-1.5 block text-sm text-gray-300">Bundle name</label>
                <input
                  required
                  value={form.name}
                  onChange={(event) =>
                    setForm((previous) => ({ ...previous, name: event.target.value }))
                  }
                  className={inputClassName}
                  placeholder="e.g. Full-Stack Career Track"
                />
              </div>

              <div className="mt-5">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <label className="block text-sm text-gray-300">Included courses</label>
                    <p className="mt-1 text-xs text-gray-500">
                      All selected courses must be published before the bundle can launch.
                    </p>
                  </div>
                  <span className="text-xs font-medium text-brand-gold">
                    {form.courseIds.length} selected
                  </span>
                </div>

                {courses.length === 0 ? (
                  <p className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
                    Create at least one course before building a bundle.
                  </p>
                ) : (
                  <div className="mt-3 grid max-h-[28rem] gap-2 overflow-y-auto pr-1 md:grid-cols-2">
                    {courses.map((course) => {
                      const id = String(course.id);
                      const selected = form.courseIds.includes(id);
                      const status = course.status || 'Draft';
                      return (
                        <label
                          key={id}
                          className={`cursor-pointer rounded-xl border p-4 transition ${
                            selected
                              ? 'border-brand-gold/50 bg-brand-gold/10'
                              : 'border-brand-blue-lighter/60 bg-brand-blue/30 hover:border-brand-gold/30'
                          }`}
                        >
                          <div className="flex items-start gap-3">
                            <input
                              type="checkbox"
                              checked={selected}
                              onChange={() => toggleCourse(id)}
                              className="mt-1 h-4 w-4 accent-[#FFD700]"
                            />
                            <span className="min-w-0 flex-1">
                              <strong className="block text-sm text-white">{course.title}</strong>
                              <span className="mt-2 inline-block">
                                <span className={STATUS_BADGE[status] || STATUS_BADGE.Draft}>
                                  {status}
                                </span>
                              </span>
                            </span>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="mt-7 flex flex-wrap gap-3">
                <button
                  type="submit"
                  disabled={saving || courses.length === 0}
                  className="btn-primary px-6 py-2.5 disabled:opacity-50"
                >
                  {saving ? 'Saving draft…' : 'Save bundle & continue to pricing →'}
                </button>
                <button
                  type="button"
                  onClick={closeWizard}
                  className="btn-secondary px-6 py-2.5 text-sm"
                >
                  {draftBundle ? 'Save as draft' : 'Cancel'}
                </button>
              </div>
            </form>
          ) : step === 2 && draftBundle ? (
            <PricingStep
              bundle={draftBundle}
              plans={plans}
              commerceEnabled={commerceEnabled}
              canManagePayments={canManagePayments}
              currency={currentLms.currency}
              onPlanCreated={(plan) => setPlans((previous) => [plan, ...previous])}
              onContinue={continueToPublish}
              onBack={() => setStep(1)}
            />
          ) : step === 3 && draftBundle ? (
            <PublishStep
              bundle={draftBundle}
              checks={publishChecks}
              publishing={publishing}
              error={wizardError}
              onPublish={publishBundle}
              onBack={() => setStep(2)}
              onEdit={() => setStep(1)}
            />
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-brand-blue-lighter/60 pb-6">
        <div>
          <h1 className="font-display text-3xl font-extrabold text-white md:text-4xl">Bundles</h1>
          <p className="mt-2 text-gray-400">
            Group courses, set bundle access, and publish as one guided workflow.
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
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium">Courses</th>
                  <th className="px-5 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => {
                  const status = item.status || 'Published';
                  const busy = busyId === item.id;
                  return (
                    <tr
                      key={item.id}
                      className="border-b border-brand-blue-lighter/40 last:border-b-0 hover:bg-brand-blue/30"
                    >
                      <td className="px-5 py-4 font-medium text-white">{item.name}</td>
                      <td className="px-5 py-4">
                        <span className={STATUS_BADGE[status] || STATUS_BADGE.Draft}>{status}</span>
                      </td>
                      <td className="px-5 py-4 text-gray-300">
                        {item.courseIds.length === 0
                          ? '—'
                          : `${item.courseIds.length} course${item.courseIds.length === 1 ? '' : 's'}`}
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex flex-wrap justify-end gap-2">
                          {status === 'Draft' ? (
                            <button
                              type="button"
                              onClick={() => continueDraft(item)}
                              className="rounded-lg border border-brand-gold/40 px-3 py-1.5 text-xs font-medium text-brand-gold transition hover:bg-brand-gold/10"
                            >
                              Complete setup
                            </button>
                          ) : null}
                          {status !== 'Published' ? (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleStatus(item, 'Published')}
                              className="rounded-lg border border-emerald-500/30 px-3 py-1.5 text-xs font-medium text-emerald-300 transition hover:bg-emerald-500/10 disabled:opacity-60"
                            >
                              Publish
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleStatus(item, 'Draft')}
                              className={actionButton}
                            >
                              Unpublish
                            </button>
                          )}
                          {status !== 'Archived' ? (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleStatus(item, 'Archived')}
                              className="rounded-lg border border-amber-500/30 px-3 py-1.5 text-xs font-medium text-amber-300 transition hover:bg-amber-500/10 disabled:opacity-60"
                            >
                              Archive
                            </button>
                          ) : null}
                          <button type="button" onClick={() => continueDraft(item)} className={actionButton}>
                            Edit
                          </button>
                          {status === 'Draft' ? (
                            <button
                              type="button"
                              disabled={deletingId === item.id}
                              onClick={() => handleDelete(item)}
                              className="rounded-lg border border-red-500/30 px-3 py-1.5 text-xs font-medium text-red-300 transition hover:bg-red-500/10 disabled:opacity-60"
                            >
                              {deletingId === item.id ? 'Deleting…' : 'Delete'}
                            </button>
                          ) : (
                            <span
                              title="Published bundles are retained for enrollment and sales history. Archive them instead."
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
              Complete these requirements before launching the bundle:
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
            <button
              type="button"
              onClick={() => setPublishModal(null)}
              className="btn-primary mt-6 px-5 py-2.5 text-sm"
            >
              Got it
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}
