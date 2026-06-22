'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useDashboard } from '../../../DashboardContext';
import CourseForm from '@/components/dashboard/CourseForm';
import { inputClassName } from '@/components/dashboard/formStyles';
import {
  createMonetizationPlan,
  getCategories,
  getCertificateTemplates,
  getCourse,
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
  { id: 4, label: 'Publish', hint: 'Review changes' }
];

const emptyPricingForm = {
  name: '',
  price: 0,
  policyType: 'LIFETIME',
  durationDays: 30,
  fixedEndDate: '',
  allowExtensionRequest: false
};

function WizardProgress({ step, onChange }) {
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
          return (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => onChange(item.id)}
                className={`w-full rounded-xl border p-3 text-left transition ${
                  active
                    ? 'border-brand-gold/60 bg-brand-gold/10'
                    : 'border-brand-blue-lighter/60 bg-brand-blue/30 hover:border-brand-gold/30'
                }`}
              >
                <span className="flex items-center gap-3">
                  <span
                    className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs font-bold ${
                      active
                        ? 'bg-brand-gold text-brand-blue'
                        : 'bg-brand-blue-lighter text-gray-300'
                    }`}
                  >
                    {item.id}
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

export default function EditCoursePage() {
  const router = useRouter();
  const params = useParams();
  const courseId = params.id;
  const { currentLms } = useDashboard();
  const lmsId = currentLms ? currentLms.id : null;
  const canManage =
    currentLms &&
    (currentLms.accountType === 'owner' ||
      (currentLms.permissions || []).includes('manage_courses'));
  const canManagePayments =
    currentLms &&
    (currentLms.accountType === 'owner' ||
      (currentLms.permissions || []).includes('manage_payments'));
  const commerceEnabled = currentLms?.metadata?.commerce?.enabled !== false;

  const [step, setStep] = useState(1);
  const [formOptions, setFormOptions] = useState(null);
  const [course, setCourse] = useState(null);
  const [plans, setPlans] = useState([]);
  const [publishChecks, setPublishChecks] = useState([]);
  const [enrolledCount, setEnrolledCount] = useState(0);
  const [pricingForm, setPricingForm] = useState(emptyPricingForm);
  const [loading, setLoading] = useState(true);
  const [savingPlan, setSavingPlan] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    if (!lmsId || !courseId) return;
    setLoading(true);
    try {
      const [
        categories,
        instructors,
        certificateTemplates,
        courses,
        mediaFiles,
        quizzes,
        courseData,
        publishStatus,
        coverage
      ] = await Promise.all([
        getCategories(lmsId),
        getInstructors(lmsId),
        getCertificateTemplates(lmsId),
        getCourses(lmsId),
        getMediaFiles(lmsId),
        getQuizzes(lmsId),
        getCourse(lmsId, courseId),
        getCoursePublishChecks(lmsId, courseId),
        getCoursePricingCoverage(lmsId, courseId)
      ]);
      setFormOptions({
        categories: categories.map((item) => ({ id: item.id, name: item.categoryName })),
        instructors: instructors.map((item) => ({ id: item.id, name: item.name })),
        certificateTemplates: certificateTemplates.map((item) => ({ id: item.id, name: item.name })),
        courses: courses.map((item) => ({ id: item.id, title: item.title })),
        mediaFiles,
        quizzes
      });
      setCourse(courseData);
      setEnrolledCount(publishStatus?.enrolledCount || 0);
      setPublishChecks(publishStatus?.checks || []);
      setPlans(coverage?.plans || []);
      setError('');
    } catch (loadError) {
      setError(loadError.message || 'Failed to load course');
    } finally {
      setLoading(false);
    }
  }, [lmsId, courseId]);

  useEffect(() => {
    const timer = window.setTimeout(loadData, 0);
    return () => window.clearTimeout(timer);
  }, [loadData]);

  const initialValues = useMemo(() => {
    if (!course) return null;
    return {
      courseId: course.id,
      title: course.title,
      description: course.description,
      thumbnail: course.thumbnail,
      categoryId: course.categoryId ? String(course.categoryId) : '',
      instructorId: course.instructorId ? String(course.instructorId) : '',
      certificateTemplateId: course.certificateTemplateId
        ? String(course.certificateTemplateId)
        : '',
      prerequisites: course.prerequisites || [],
      sections:
        course.sections && course.sections.length > 0
          ? course.sections.map((section) => ({
              id: section.id,
              sectionTitle: section.sectionTitle,
              sectionType: section.sectionType,
              resourceId: section.resourceId || '',
              sectionPrerequisites: (section.sectionPrerequisites || []).map((prereq) => ({
                sectionId: prereq.sectionId,
                percentageOfCompletion: prereq.percentageOfCompletion
              }))
            }))
          : []
    };
  }, [course]);

  const refreshWorkflow = async () => {
    const [courseData, publishStatus, coverage] = await Promise.all([
      getCourse(lmsId, courseId),
      getCoursePublishChecks(lmsId, courseId),
      getCoursePricingCoverage(lmsId, courseId)
    ]);
    setCourse(courseData);
    setPublishChecks(publishStatus?.checks || []);
    setEnrolledCount(publishStatus?.enrolledCount || 0);
    setPlans(coverage?.plans || []);
  };

  const handleUpdate = async (payload) => {
    await updateCourse(courseId, payload);
    await refreshWorkflow();
    setStep(3);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const createPlan = async (event) => {
    event.preventDefault();
    setSavingPlan(true);
    setError('');
    try {
      const defaultPolicy =
        pricingForm.policyType === 'EXPIRES_AFTER_X'
          ? {
              type: 'EXPIRES_AFTER_X',
              duration_days: Number(pricingForm.durationDays),
              allow_extension_request: pricingForm.allowExtensionRequest
            }
          : pricingForm.policyType === 'ENDS_ON_DATE'
            ? {
                type: 'ENDS_ON_DATE',
                fixed_end_date: pricingForm.fixedEndDate,
                allow_extension_request: pricingForm.allowExtensionRequest
              }
            : { type: 'LIFETIME' };
      await createMonetizationPlan({
        lmsId,
        name: pricingForm.name,
        asset_type: 'Course',
        asset_id: courseId,
        monetization_type: 'ONE_TIME',
        price: Number(pricingForm.price),
        default_policy: defaultPolicy
      });
      setPricingForm(emptyPricingForm);
      await refreshWorkflow();
    } catch (planError) {
      setError(planError.message || 'Could not create the pricing plan');
    } finally {
      setSavingPlan(false);
    }
  };

  const publish = async () => {
    setPublishing(true);
    setError('');
    try {
      await setCourseStatus(lmsId, courseId, 'Published');
      router.push('/dashboard/courses');
    } catch (publishError) {
      setError(publishError.message || 'Could not publish the course');
      if (publishError.checks) setPublishChecks(publishError.checks);
    } finally {
      setPublishing(false);
    }
  };

  if (!currentLms) return <p className="text-gray-400">Select an LMS to edit this course.</p>;
  if (!canManage) {
    return (
      <div className="glass-panel rounded-2xl p-8 text-center">
        <h2 className="font-display text-2xl font-bold text-white">Edit course</h2>
        <p className="mt-2 text-gray-400">
          You need the <span className="text-brand-gold">Manage courses</span> permission.
        </p>
      </div>
    );
  }

  const activePlans = plans.filter((plan) => !plan.archived);
  const ready = publishChecks.length > 0 && publishChecks.every((check) => check.ok);

  return (
    <div className="min-w-0">
      <header className="border-b border-brand-blue-lighter/60 pb-6">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-gold">Guided editing</p>
        <h1 className="mt-2 font-display text-3xl font-extrabold text-white md:text-4xl">Edit course</h1>
        <p className="mt-2 text-gray-400">{course?.title || 'Update the course in clear phases.'}</p>
      </header>

      <div className="mt-6">
        <WizardProgress step={step} onChange={setStep} />
      </div>

      {error ? (
        <p className="mt-6 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {error}
        </p>
      ) : null}

      <div className="mt-8">
        {loading || !initialValues ? (
          <p className="text-sm text-gray-400">Loading course…</p>
        ) : step <= 2 ? (
          <CourseForm
            lmsId={lmsId}
            initialValues={initialValues}
            formOptions={formOptions}
            onSubmit={handleUpdate}
            submitLabel="Save changes & continue to pricing →"
            cancelHref="/dashboard/courses"
            enrolledCount={enrolledCount}
            wizardMode
            onWizardStepChange={setStep}
            initialAuthoringStep={step}
          />
        ) : step === 3 ? (
          <section className="glass-panel rounded-2xl p-6">
            <p className="text-xs font-semibold uppercase tracking-wider text-brand-gold">Step 3</p>
            <h2 className="mt-2 font-display text-2xl font-bold text-white">Pricing and access</h2>
            <p className="mt-2 text-sm text-gray-400">
              Review existing access plans or add another plan for this course.
            </p>

            {activePlans.length > 0 ? (
              <div className="mt-5 grid gap-3 md:grid-cols-2">
                {activePlans.map((plan) => (
                  <article key={plan.id} className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-4">
                    <strong className="text-white">{plan.name || 'Course access'}</strong>
                    <p className="mt-1 text-sm text-gray-400">
                      {Number(plan.price) <= 0 ? 'Free' : `${currentLms.currency || ''} ${plan.price}`}
                    </p>
                  </article>
                ))}
              </div>
            ) : (
              <p className="mt-5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
                No active pricing path exists for this course yet.
              </p>
            )}

            {commerceEnabled && canManagePayments ? (
              <form onSubmit={createPlan} className="mt-6 rounded-xl border border-brand-blue-lighter/60 bg-brand-blue/30 p-5">
                <h3 className="font-display text-lg font-bold text-white">Add course plan</h3>
                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  <input
                    value={pricingForm.name}
                    onChange={(event) => setPricingForm((previous) => ({ ...previous, name: event.target.value }))}
                    className={inputClassName}
                    placeholder="Plan name"
                  />
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={pricingForm.price}
                    onChange={(event) => setPricingForm((previous) => ({ ...previous, price: event.target.value }))}
                    className={inputClassName}
                    placeholder="Price"
                  />
                  <select
                    value={pricingForm.policyType}
                    onChange={(event) => setPricingForm((previous) => ({ ...previous, policyType: event.target.value }))}
                    className={inputClassName}
                  >
                    <option value="LIFETIME" className="bg-brand-blue">Lifetime</option>
                    <option value="EXPIRES_AFTER_X" className="bg-brand-blue">Number of days</option>
                    <option value="ENDS_ON_DATE" className="bg-brand-blue">Fixed end date</option>
                  </select>
                  {pricingForm.policyType === 'EXPIRES_AFTER_X' ? (
                    <input
                      type="number"
                      min="1"
                      value={pricingForm.durationDays}
                      onChange={(event) => setPricingForm((previous) => ({ ...previous, durationDays: event.target.value }))}
                      className={inputClassName}
                      aria-label="Duration in days"
                    />
                  ) : null}
                  {pricingForm.policyType === 'ENDS_ON_DATE' ? (
                    <input
                      type="date"
                      required
                      value={pricingForm.fixedEndDate}
                      onChange={(event) => setPricingForm((previous) => ({ ...previous, fixedEndDate: event.target.value }))}
                      className={inputClassName}
                    />
                  ) : null}
                </div>
                <button type="submit" disabled={savingPlan} className="btn-primary mt-4 px-5 py-2.5 text-sm disabled:opacity-60">
                  {savingPlan ? 'Creating…' : 'Create plan'}
                </button>
              </form>
            ) : null}

            <div className="mt-6 flex flex-wrap gap-3">
              <button type="button" onClick={() => setStep(4)} className="btn-primary px-6 py-2.5">
                Continue to review →
              </button>
              <button type="button" onClick={() => setStep(2)} className="btn-secondary px-6 py-2.5 text-sm">
                ← Edit content
              </button>
            </div>
          </section>
        ) : (
          <section className="glass-panel rounded-2xl p-6">
            <p className="text-xs font-semibold uppercase tracking-wider text-brand-gold">Step 4</p>
            <h2 className="mt-2 font-display text-2xl font-bold text-white">Review and publish</h2>
            <ul className="mt-5 space-y-3">
              {publishChecks.map((check) => (
                <li
                  key={check.key}
                  className={`rounded-xl border p-4 text-sm ${
                    check.ok
                      ? 'border-emerald-500/25 bg-emerald-500/5 text-emerald-200'
                      : 'border-red-500/25 bg-red-500/5 text-red-200'
                  }`}
                >
                  {check.ok ? '✓' : '✗'} {check.label}
                  {!check.ok && check.message ? <span className="mt-1 block text-xs text-gray-400">{check.message}</span> : null}
                </li>
              ))}
            </ul>
            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                disabled={!ready || publishing}
                onClick={publish}
                className="btn-primary px-6 py-2.5 disabled:opacity-50"
              >
                {publishing ? 'Publishing…' : course.status === 'Published' ? 'Save and finish' : 'Publish course'}
              </button>
              <button type="button" onClick={() => setStep(3)} className="btn-secondary px-6 py-2.5 text-sm">
                ← Pricing
              </button>
              <button type="button" onClick={() => setStep(1)} className="btn-secondary px-6 py-2.5 text-sm">
                Edit details
              </button>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
