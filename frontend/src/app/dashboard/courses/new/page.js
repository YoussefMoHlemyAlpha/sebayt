'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useDashboard } from '../../DashboardContext';
import CourseForm from '@/components/dashboard/CourseForm';
import {
  canManagePermission,
  inputClassName
} from '@/components/dashboard/formStyles';
import {
  createCourse,
  createMonetizationPlan,
  getCategories,
  getCertificateTemplates,
  getCoursePricingCoverage,
  getCoursePublishChecks,
  getCourses,
  getInstructors,
  getMediaFiles,
  getQuizzes,
  setCourseStatus,
  updateCourse
} from '@/lib/api';

const STEPS = [
  { id: 1, label: 'Course details', hint: 'Describe and organize' },
  { id: 2, label: 'Content', hint: 'Build lessons' },
  { id: 3, label: 'Pricing', hint: 'Choose access' },
  { id: 4, label: 'Publish', hint: 'Review and launch' }
];

const emptyPricingForm = {
  name: '',
  price: 0,
  policyType: 'LIFETIME',
  durationDays: 30,
  fixedEndDate: '',
  allowExtensionRequest: false
};

const planPolicyLabel = (plan) => {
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

const coverageLabel = (plan) => {
  if (plan.assetType === 'Platform') return 'Platform-wide plan';
  if (plan.assetType === 'Category') return 'Category plan';
  return 'Course plan';
};

function WizardProgress({ step }) {
  return (
    <div>
      <div className="mb-4 h-1.5 overflow-hidden rounded-full bg-brand-blue-lighter/50">
        <span
          className="block h-full rounded-full bg-brand-gold transition-[width] duration-300"
          style={{ width: `${((step - 1) / (STEPS.length - 1)) * 100}%` }}
        />
      </div>
      <ol className="grid gap-3 md:grid-cols-4">
        {STEPS.map((item) => {
          const active = item.id === step;
          const complete = item.id < step;
          return (
            <li
              key={item.id}
              className={`rounded-xl border p-3 transition ${
                active
                  ? 'border-brand-gold/60 bg-brand-gold/10'
                  : complete
                    ? 'border-emerald-500/30 bg-emerald-500/10'
                    : 'border-brand-blue-lighter/60 bg-brand-blue/30'
              }`}
            >
              <div className="flex items-center gap-3">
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
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function PricingStep({
  course,
  plans,
  commerceEnabled,
  canManagePayments,
  currency,
  onPlanCreated,
  onContinue,
  onBack
}) {
  const [form, setForm] = useState(emptyPricingForm);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const coverage = useMemo(
    () =>
      plans.filter((plan) => {
        if (plan.archived) return false;
        if (plan.assetType === 'Platform') return true;
        if (
          plan.assetType === 'Category' &&
          course.categoryId &&
          String(plan.assetId) === String(course.categoryId)
        ) {
          return true;
        }
        return (
          plan.assetType === 'Course' &&
          String(plan.assetId) === String(course.id)
        );
      }),
    [course, plans]
  );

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
        lmsId: course.lmsId,
        name: form.name,
        asset_type: 'Course',
        asset_id: course.id,
        monetization_type: 'ONE_TIME',
        price: Number(form.price),
        default_policy: defaultPolicy
      });
      onPlanCreated(created);
      setShowForm(false);
      setForm(emptyPricingForm);
    } catch (saveError) {
      setError(saveError.message || 'Could not create the pricing plan');
    } finally {
      setSaving(false);
    }
  };

  if (!commerceEnabled) {
    return (
      <section className="glass-panel rounded-2xl p-6">
        <p className="text-xs font-semibold uppercase tracking-wider text-brand-gold">Step 3</p>
        <h2 className="mt-2 font-display text-2xl font-bold text-white">Pricing is turned off</h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-gray-400">
          This LMS is currently browse-only, so a pricing plan is not required to publish.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <button type="button" onClick={onContinue} className="btn-primary px-6 py-2.5">
            Continue to publish →
          </button>
          <button type="button" onClick={onBack} className="btn-secondary px-6 py-2.5 text-sm">
            ← Edit content
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="glass-panel overflow-hidden rounded-2xl">
      <div className="border-b border-brand-blue-lighter/60 p-6">
        <p className="text-xs font-semibold uppercase tracking-wider text-brand-gold">Step 3</p>
        <h2 className="mt-2 font-display text-2xl font-bold text-white">How can students access this course?</h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-gray-400">
          A course can be sold directly, included in its category, or included in platform-wide access.
          We found the plans below automatically.
        </p>
      </div>

      <div className="p-6">
        {coverage.length > 0 ? (
          <div>
            <div className="flex items-center gap-2 text-sm text-emerald-300">
              <span>✓</span>
              <strong>This course has a storefront pricing path.</strong>
            </div>
            <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {coverage.map((plan) => (
                <article
                  key={plan.id}
                  className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-4"
                >
                  <span className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                    {coverageLabel(plan)}
                  </span>
                  <h3 className="mt-2 font-semibold text-white">{plan.name || coverageLabel(plan)}</h3>
                  <p className="mt-1 text-sm text-gray-400">{planPolicyLabel(plan)}</p>
                  <p className="mt-3 font-display text-lg font-bold text-white">
                    {Number(plan.price) <= 0 ? 'Free' : `${currency || ''} ${plan.price}`}
                  </p>
                </article>
              ))}
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-5">
            <h3 className="font-semibold text-amber-200">Add a pricing plan to publish this course</h3>
            <p className="mt-2 text-sm leading-6 text-amber-100/70">
              No course, category, or platform plan currently gives students a way to enroll.
              Create a course plan here—there’s no need to leave this workflow.
            </p>
          </div>
        )}

        {error ? (
          <p className="mt-5 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
            {error}
          </p>
        ) : null}

        {canManagePayments && (showForm || coverage.length === 0) ? (
          <form onSubmit={savePlan} className="mt-6 rounded-xl border border-brand-blue-lighter/60 bg-brand-blue/30 p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-bold text-white">Course pricing plan</h3>
                <p className="mt-1 text-xs text-gray-500">This plan applies only to “{course.title}”.</p>
              </div>
              {coverage.length > 0 ? (
                <button type="button" onClick={() => setShowForm(false)} className="text-xs text-gray-400 hover:text-white">
                  Close
                </button>
              ) : null}
            </div>

            <div className="mt-5 grid gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-sm text-gray-300">Plan name</label>
                <input
                  value={form.name}
                  onChange={(event) => setForm((previous) => ({ ...previous, name: event.target.value }))}
                  className={inputClassName}
                  placeholder="Lifetime access"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm text-gray-300">Price</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.price}
                  onChange={(event) => setForm((previous) => ({ ...previous, price: event.target.value }))}
                  className={inputClassName}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm text-gray-300">Access duration</label>
                <select
                  value={form.policyType}
                  onChange={(event) => setForm((previous) => ({ ...previous, policyType: event.target.value }))}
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
                    onChange={(event) => setForm((previous) => ({ ...previous, durationDays: event.target.value }))}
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
                    onChange={(event) => setForm((previous) => ({ ...previous, fixedEndDate: event.target.value }))}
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
                    Students can request more time from the purchased course page.
                  </span>
                </span>
              </label>
            ) : null}

            <button type="submit" disabled={saving} className="btn-primary mt-5 px-5 py-2.5 text-sm disabled:opacity-60">
              {saving ? 'Creating plan…' : 'Create course plan'}
            </button>
          </form>
        ) : null}

        {!canManagePayments && coverage.length === 0 ? (
          <p className="mt-5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
            You need the Manage payments permission to add the required pricing plan.
          </p>
        ) : null}

        {canManagePayments && coverage.length > 0 && !showForm ? (
          <button
            type="button"
            onClick={() => setShowForm(true)}
            className="mt-5 text-sm font-medium text-brand-gold hover:text-white"
          >
            + Add a dedicated course plan
          </button>
        ) : null}

        <div className="mt-7 flex flex-wrap gap-3 border-t border-brand-blue-lighter/50 pt-5">
          <button
            type="button"
            disabled={coverage.length === 0}
            onClick={onContinue}
            className="btn-primary px-6 py-2.5 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Continue to publish →
          </button>
          <button type="button" onClick={onBack} className="btn-secondary px-6 py-2.5 text-sm">
            ← Edit course content
          </button>
        </div>
      </div>
    </section>
  );
}

function PublishStep({
  course,
  checks,
  publishing,
  error,
  onPublish,
  onBack,
  onEditContent
}) {
  const ready = checks.length > 0 && checks.every((check) => check.ok);
  return (
    <section className="glass-panel overflow-hidden rounded-2xl">
      <div className="border-b border-brand-blue-lighter/60 p-6">
        <p className="text-xs font-semibold uppercase tracking-wider text-brand-gold">Step 4</p>
        <h2 className="mt-2 font-display text-2xl font-bold text-white">Ready to publish?</h2>
        <p className="mt-2 text-sm text-gray-400">
          Review the launch checks for “{course.title}”. The course stays safely in Draft until you publish.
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
            {publishing ? 'Publishing…' : 'Publish course'}
          </button>
          <button type="button" onClick={onBack} className="btn-secondary px-6 py-2.5 text-sm">
            ← Pricing
          </button>
          <Link href="/dashboard/courses" className="btn-secondary px-6 py-2.5 text-sm">
            Save as draft
          </Link>
          {!ready ? (
            <button
              type="button"
              onClick={onEditContent}
              className="px-3 py-2.5 text-sm font-medium text-brand-gold"
            >
              Fix course content
            </button>
          ) : null}
        </div>
      </div>
    </section>
  );
}

export default function NewCoursePage() {
  const router = useRouter();
  const { currentLms } = useDashboard();
  const lmsId = currentLms ? currentLms.id : null;
  const canManage = canManagePermission(currentLms, 'manage_courses');
  const canManagePayments = canManagePermission(currentLms, 'manage_payments');
  const commerceEnabled = currentLms?.metadata?.commerce?.enabled !== false;

  const [step, setStep] = useState(1);
  const [formOptions, setFormOptions] = useState(null);
  const [plans, setPlans] = useState([]);
  const [draftCourse, setDraftCourse] = useState(null);
  const [publishChecks, setPublishChecks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [publishing, setPublishing] = useState(false);

  const draftInitialValues = useMemo(() => {
    if (!draftCourse) return null;
    return {
      courseId: draftCourse.id,
      title: draftCourse.title,
      description: draftCourse.description,
      thumbnail: draftCourse.thumbnail,
      categoryId: draftCourse.categoryId ? String(draftCourse.categoryId) : '',
      instructorId: draftCourse.instructorId ? String(draftCourse.instructorId) : '',
      certificateTemplateId: draftCourse.certificateTemplateId
        ? String(draftCourse.certificateTemplateId)
        : '',
      prerequisites: draftCourse.prerequisites || [],
      sections: (draftCourse.sections || []).map((section) => ({
        id: section.id,
        sectionTitle: section.sectionTitle,
        sectionType: section.sectionType,
        resourceId: section.resourceId || '',
        sectionPrerequisites: section.sectionPrerequisites || []
      }))
    };
  }, [draftCourse]);

  const loadOptions = useCallback(async () => {
    if (!lmsId) return;
    setLoading(true);
    try {
      const requests = [
        getCategories(lmsId),
        getInstructors(lmsId),
        getCertificateTemplates(lmsId),
        getCourses(lmsId),
        getMediaFiles(lmsId),
        getQuizzes(lmsId)
      ];
      const [categories, instructors, certificateTemplates, courses, mediaFiles, quizzes] =
        await Promise.all(requests);
      setFormOptions({
        categories: categories.map((item) => ({ id: item.id, name: item.categoryName })),
        instructors: instructors.map((item) => ({ id: item.id, name: item.name })),
        certificateTemplates: certificateTemplates.map((item) => ({ id: item.id, name: item.name })),
        courses: courses.map((item) => ({ id: item.id, title: item.title })),
        mediaFiles,
        quizzes
      });
      setError('');
    } catch (loadError) {
      setError(loadError.message || 'Failed to prepare the course builder');
    } finally {
      setLoading(false);
    }
  }, [lmsId]);

  useEffect(() => {
    const timer = window.setTimeout(loadOptions, 0);
    return () => window.clearTimeout(timer);
  }, [loadOptions]);

  const refreshPublishChecks = async (courseId) => {
    const status = await getCoursePublishChecks(lmsId, courseId);
    setPublishChecks(status.checks || []);
  };

  const refreshPricingCoverage = async (courseId) => {
    const coverage = await getCoursePricingCoverage(lmsId, courseId);
    setPlans(coverage.plans || []);
  };

  const saveCourseDraft = async (payload) => {
    const course = draftCourse
      ? await updateCourse(draftCourse.id, payload)
      : await createCourse(payload);
    setDraftCourse(course);
    await Promise.all([
      refreshPublishChecks(course.id),
      refreshPricingCoverage(course.id)
    ]);
    setStep(3);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const continueToPublish = async () => {
    await refreshPublishChecks(draftCourse.id);
    setStep(4);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const publish = async () => {
    setPublishing(true);
    setError('');
    try {
      await setCourseStatus(lmsId, draftCourse.id, 'Published');
      router.push('/dashboard/courses');
    } catch (publishError) {
      setError(publishError.message || 'Could not publish the course');
      if (publishError.checks) {
        setPublishChecks(publishError.checks);
      }
    } finally {
      setPublishing(false);
    }
  };

  if (!currentLms) {
    return <p className="text-gray-400">Select an LMS to create a course.</p>;
  }

  if (!canManage) {
    return (
      <div className="glass-panel rounded-2xl p-8 text-center">
        <h2 className="font-display text-2xl font-bold text-white">Create course</h2>
        <p className="mt-2 text-gray-400">
          You need the <span className="text-brand-gold">Manage courses</span> permission.
        </p>
      </div>
    );
  }

  return (
    <div className="min-w-0">
      <header className="border-b border-brand-blue-lighter/60 pb-6">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-gold">Guided setup</p>
        <h1 className="mt-2 font-display text-3xl font-extrabold text-white md:text-4xl">Create a course</h1>
        <p className="mt-2 text-gray-400">
          Build, price, and publish without jumping between dashboard pages.
        </p>
      </header>

      <div className="mt-6">
        <WizardProgress step={step} />
      </div>

      {error && step < 4 ? (
        <p className="mt-6 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {error}
        </p>
      ) : null}

      <div className="mt-8 min-w-0">
        {loading ? (
          <p className="text-sm text-gray-400">Preparing your course builder…</p>
        ) : step <= 2 ? (
          <CourseForm
            lmsId={lmsId}
            initialValues={draftInitialValues}
            formOptions={formOptions}
            onSubmit={saveCourseDraft}
            submitLabel="Save course & continue to pricing →"
            cancelHref="/dashboard/courses"
            wizardMode
            onWizardStepChange={setStep}
            initialAuthoringStep={step}
          />
        ) : step === 3 && draftCourse ? (
          <PricingStep
            course={draftCourse}
            plans={plans}
            commerceEnabled={commerceEnabled}
            canManagePayments={canManagePayments}
            currency={currentLms.currency}
            onPlanCreated={(plan) => setPlans((previous) => [plan, ...previous])}
            onContinue={continueToPublish}
            onBack={() => setStep(2)}
          />
        ) : step === 4 && draftCourse ? (
          <PublishStep
            course={draftCourse}
            checks={publishChecks}
            publishing={publishing}
            error={error}
            onPublish={publish}
            onBack={() => setStep(3)}
            onEditContent={() => setStep(2)}
          />
        ) : null}
      </div>
    </div>
  );
}
