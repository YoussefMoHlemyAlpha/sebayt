'use client';

import { useEffect, useState } from 'react';
import { useFieldArray, useForm, useWatch } from 'react-hook-form';
import Link from 'next/link';
import { inputClassName } from '@/components/dashboard/formStyles';
import { uploadMediaFile } from '@/lib/api';

const SECTION_TYPES = ['Video', 'Content', 'Quiz'];

const SECTION_MEDIA_TYPES = {
  Video: 'Video',
  Content: 'Content'
};

// Stable 24-hex id so a section's identity (and the prerequisite links pointing
// at it) survive reordering/deletion — matches the backend ObjectId format.
const makeSectionId = () =>
  Array.from({ length: 24 }, () => Math.floor(Math.random() * 16).toString(16)).join('');

const emptySection = () => ({
  id: makeSectionId(),
  sectionTitle: '',
  sectionType: 'Video',
  resourceId: '',
  sectionPrerequisites: []
});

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

export default function CourseForm({
  lmsId,
  initialValues,
  formOptions,
  onSubmit,
  submitLabel,
  cancelHref,
  enrolledCount = 0,
  wizardMode = false,
  onWizardStepChange,
  initialAuthoringStep = 1
}) {
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [authoringStep, setAuthoringStep] = useState(initialAuthoringStep);
  const [availableMediaFiles, setAvailableMediaFiles] = useState(
    formOptions?.mediaFiles || []
  );

  const {
    register,
    control,
    handleSubmit,
    setValue,
    trigger,
    reset,
    formState: { errors }
  } = useForm({
    defaultValues: {
      title: '',
      description: '',
      thumbnail: '',
      categoryId: '',
      instructorId: '',
      certificateTemplateId: '',
      prerequisites: [],
      sections: [emptySection()],
      ...initialValues
    }
  });

  // keyName '_rhfId' so react-hook-form's internal key does not clobber our
  // section `id` field (its default keyName is 'id').
  const { fields, append, remove, move } = useFieldArray({
    control,
    name: 'sections',
    keyName: '_rhfId'
  });

  const watchedSections = useWatch({ control, name: 'sections' });
  const watchedPrerequisites = useWatch({ control, name: 'prerequisites' }) || [];
  const thumbnailPreview = useWatch({ control, name: 'thumbnail' }) || '';

  useEffect(() => {
    if (!initialValues) {
      return undefined;
    }

    const timer = window.setTimeout(() => {
      reset({
        title: '',
        description: '',
        thumbnail: '',
        categoryId: '',
        instructorId: '',
        certificateTemplateId: '',
        prerequisites: [],
        sections: [emptySection()],
        ...initialValues
      });
    }, 0);

    return () => window.clearTimeout(timer);
  }, [initialValues, reset]);

  useEffect(() => {
    const timer = window.setTimeout(
      () => setAvailableMediaFiles(formOptions?.mediaFiles || []),
      0
    );
    return () => window.clearTimeout(timer);
  }, [formOptions?.mediaFiles]);

  useEffect(() => {
    const timer = window.setTimeout(() => setAuthoringStep(initialAuthoringStep), 0);
    return () => window.clearTimeout(timer);
  }, [initialAuthoringStep]);

  const handleThumbnailFile = (event) => {
    const file = event.target.files && event.target.files[0];

    if (!file) {
      return;
    }

    const reader = new FileReader();

    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      setValue('thumbnail', result, { shouldDirty: true });
    };

    reader.readAsDataURL(file);
  };

  const togglePrerequisite = (courseId) => {
    const id = String(courseId);
    const next = watchedPrerequisites.includes(id)
      ? watchedPrerequisites.filter((item) => item !== id)
      : [...watchedPrerequisites, id];

    setValue('prerequisites', next);
  };

  const removeSection = (index) => {
    // Decision 18 — warn before a destructive edit when students are enrolled.
    if (
      enrolledCount > 0 &&
      !window.confirm(
        `${enrolledCount} student(s) are enrolled. Removing this section drops their progress for it. Continue?`
      )
    ) {
      return;
    }
    remove(index);
  };

  const continueToContent = async () => {
    const valid = await trigger('title');
    if (!valid) {
      return;
    }
    setAuthoringStep(2);
    onWizardStepChange?.(2);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const returnToDetails = () => {
    setAuthoringStep(1);
    onWizardStepChange?.(1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const uploadSectionMedia = async (file, title) => {
    const durationSeconds = await readVideoDuration(file);
    const uploaded = await uploadMediaFile(
      lmsId,
      file,
      title || file.name,
      durationSeconds
    );
    setAvailableMediaFiles((previous) => [
      uploaded,
      ...previous.filter((item) => String(item.id) !== String(uploaded.id))
    ]);
    return uploaded;
  };

  const submitForm = async (values) => {
    setSubmitting(true);
    setSubmitError('');

    try {
      await onSubmit({
        lmsId,
        title: values.title,
        description: values.description,
        thumbnail: values.thumbnail,
        // `null` intentionally clears an existing optional assignment.
        categoryId: values.categoryId || null,
        instructorId: values.instructorId || null,
        certificateTemplateId: values.certificateTemplateId || null,
        prerequisites: values.prerequisites || [],
        sections: (values.sections || []).map((section) => {
          const byId = new Map((values.sections || []).map((s) => [String(s.id), s]));
          return {
            id: section.id,
            sectionTitle: section.sectionTitle,
            sectionType: section.sectionType,
            resourceId: section.resourceId || undefined,
            sectionPrerequisites: (section.sectionPrerequisites || []).map((prereq) => {
              const refSection = byId.get(String(prereq.sectionId));
              // FR-07 — Content prerequisites carry no completion percentage.
              const isContent = refSection && refSection.sectionType === 'Content';
              return {
                sectionId: String(prereq.sectionId),
                percentageOfCompletion: isContent ? 0 : Number(prereq.percentageOfCompletion) || 0
              };
            })
          };
        })
      });
    } catch (error) {
      setSubmitError(error.message || 'Could not save course');
    } finally {
      setSubmitting(false);
    }
  };

  const prerequisiteCourseOptions = (formOptions?.courses || []).filter(
    (course) => !initialValues?.courseId || String(course.id) !== String(initialValues.courseId)
  );

  return (
    <form onSubmit={handleSubmit(submitForm)} className="space-y-8">
      {enrolledCount > 0 ? (
        <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
          {enrolledCount} student(s) are enrolled. Edits apply immediately — adding or removing
          sections re-computes their completion.
        </p>
      ) : null}

      {(!wizardMode || authoringStep === 1) ? (
      <section className="glass-panel rounded-2xl p-6">
        <h2 className="font-display text-xl font-bold text-white">Basic information</h2>
        <p className="mt-1 text-sm text-gray-400">Title, description, and thumbnail for the course.</p>

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <div className="md:col-span-2">
            <label className="mb-1.5 block text-sm text-gray-300">Title</label>
            <input
              {...register('title', { required: 'Title is required' })}
              placeholder="Introduction to Web Development"
              className={inputClassName}
            />
            {errors.title ? (
              <p className="mt-1 text-xs text-red-300">{errors.title.message}</p>
            ) : null}
          </div>

          <div className="md:col-span-2">
            <label className="mb-1.5 block text-sm text-gray-300">Description</label>
            <textarea
              {...register('description')}
              rows={4}
              placeholder="What will students learn?"
              className={inputClassName}
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm text-gray-300">Thumbnail URL</label>
            <input
              {...register('thumbnail')}
              placeholder="https://example.com/thumbnail.jpg"
              className={inputClassName}
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm text-gray-300">Upload thumbnail</label>
            <input
              type="file"
              accept="image/*"
              onChange={handleThumbnailFile}
              className="block w-full text-sm text-gray-400 file:mr-3 file:rounded-lg file:border-0 file:bg-brand-gold file:px-4 file:py-2 file:text-sm file:font-medium file:text-brand-blue"
            />
            <p className="mt-1 text-xs text-gray-500">Stored as a data URL when uploaded locally.</p>
          </div>

          {thumbnailPreview ? (
            <div className="md:col-span-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={thumbnailPreview}
                alt="Thumbnail preview"
                className="h-32 w-56 rounded-lg object-cover"
              />
            </div>
          ) : null}
        </div>
      </section>
      ) : null}

      {(!wizardMode || authoringStep === 1) ? (
      <section className="glass-panel rounded-2xl p-6">
        <h2 className="font-display text-xl font-bold text-white">Relationships</h2>
        <p className="mt-1 text-sm text-gray-400">
          Link optional course relationships. A certificate is only issued when a template is selected.
        </p>

        <div className="mt-5 grid gap-4 md:grid-cols-3">
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-3">
              <label className="block text-sm text-gray-300">Category</label>
              <span className="rounded-full bg-brand-blue-lighter/60 px-2 py-0.5 text-[11px] text-gray-400">
                Optional
              </span>
            </div>
            <select {...register('categoryId')} className={inputClassName}>
              <option value="" className="bg-brand-blue">
                No category
              </option>
              {(formOptions?.categories || []).map((item) => (
                <option key={item.id} value={item.id} className="bg-brand-blue">
                  {item.name}
                </option>
              ))}
            </select>
            <p className="mt-1 text-xs text-gray-500">
              Leave empty to publish the course without a category.
            </p>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-3">
              <label className="block text-sm text-gray-300">Instructor</label>
              <span className="rounded-full bg-brand-blue-lighter/60 px-2 py-0.5 text-[11px] text-gray-400">
                Optional
              </span>
            </div>
            <select {...register('instructorId')} className={inputClassName}>
              <option value="" className="bg-brand-blue">
                No instructor
              </option>
              {(formOptions?.instructors || []).map((item) => (
                <option key={item.id} value={item.id} className="bg-brand-blue">
                  {item.name}
                </option>
              ))}
            </select>
            <p className="mt-1 text-xs text-gray-500">
              Leave empty when the course has no assigned instructor.
            </p>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-3">
              <label className="block text-sm text-gray-300">Certificate template</label>
              <span className="rounded-full bg-brand-blue-lighter/60 px-2 py-0.5 text-[11px] text-gray-400">
                Optional
              </span>
            </div>
            <select {...register('certificateTemplateId')} className={inputClassName}>
              <option value="" className="bg-brand-blue">
                No certificate for this course
              </option>
              {(formOptions?.certificateTemplates || []).map((item) => (
                <option key={item.id} value={item.id} className="bg-brand-blue">
                  {item.name}
                </option>
              ))}
            </select>
            <p className="mt-1 text-xs text-gray-500">
              Students can complete the course normally without receiving a certificate.
            </p>
          </div>
        </div>
      </section>
      ) : null}

      {(!wizardMode || authoringStep === 1) ? (
      <section className="glass-panel rounded-2xl p-6">
        <h2 className="font-display text-xl font-bold text-white">Course prerequisites</h2>
        <p className="mt-1 text-sm text-gray-400">
          Students must complete these courses before they can start this one.
        </p>

        {prerequisiteCourseOptions.length === 0 ? (
          <p className="mt-4 text-sm text-gray-500">No other courses available yet.</p>
        ) : (
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {prerequisiteCourseOptions.map((course) => {
              const checked = watchedPrerequisites.includes(String(course.id));

              return (
                <label
                  key={course.id}
                  className={`flex cursor-pointer items-center gap-2.5 rounded-lg border p-3 transition ${
                    checked
                      ? 'border-brand-gold/50 bg-brand-gold/10'
                      : 'border-brand-blue-lighter/70 bg-brand-blue/40 hover:border-brand-gold/30'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => togglePrerequisite(course.id)}
                    className="accent-[#FFD700]"
                  />
                  <span className="text-sm text-white">{course.title}</span>
                </label>
              );
            })}
          </div>
        )}
      </section>
      ) : null}

      {(!wizardMode || authoringStep === 2) ? (
      <section className="glass-panel rounded-2xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold text-white">Sections</h2>
            <p className="mt-1 text-sm text-gray-400">
              Build the course structure. Reorder sections with the arrow buttons.
            </p>
          </div>
          <button
            type="button"
            onClick={() => append(emptySection())}
            className="btn-secondary px-4 py-2 text-sm"
          >
            Add section
          </button>
        </div>

        <div className="mt-5 space-y-5">
          {fields.map((field, index) => (
            <SectionEditor
              key={field._rhfId}
              index={index}
              totalSections={fields.length}
              register={register}
              control={control}
              inputClassName={inputClassName}
              watchedSection={watchedSections?.[index]}
              allSections={watchedSections || []}
              mediaFiles={availableMediaFiles}
              quizzes={formOptions?.quizzes || []}
              setValue={setValue}
              onUploadMedia={uploadSectionMedia}
              onMoveUp={() => move(index, index - 1)}
              onMoveDown={() => move(index, index + 1)}
              onRemove={() => removeSection(index)}
            />
          ))}
        </div>
      </section>
      ) : null}

      {submitError ? (
        <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {submitError}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-3">
        {wizardMode && authoringStep === 1 ? (
          <button type="button" onClick={continueToContent} className="btn-primary px-6 py-2.5">
            Continue to content →
          </button>
        ) : (
          <button type="submit" disabled={submitting} className="btn-primary px-6 py-2.5 disabled:opacity-60">
            {submitting ? 'Saving draft…' : submitLabel}
          </button>
        )}
        {wizardMode && authoringStep === 2 ? (
          <button type="button" onClick={returnToDetails} className="btn-secondary px-6 py-2.5 text-sm">
            ← Course details
          </button>
        ) : null}
        <Link href={cancelHref} className="btn-secondary px-6 py-2.5 text-sm">
          Cancel
        </Link>
      </div>
    </form>
  );
}

function SectionEditor({
  index,
  totalSections,
  register,
  control,
  inputClassName,
  watchedSection,
  allSections,
  mediaFiles,
  quizzes,
  setValue,
  onUploadMedia,
  onMoveUp,
  onMoveDown,
  onRemove
}) {
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const {
    fields: prerequisiteFields,
    append: appendPrerequisite,
    remove: removePrerequisite
  } = useFieldArray({
    control,
    name: `sections.${index}.sectionPrerequisites`
  });

  const sectionType = watchedSection?.sectionType || 'Video';
  const isQuizSection = sectionType === 'Quiz';
  const filteredMediaFiles = mediaFiles.filter(
    (item) => item.fileType === SECTION_MEDIA_TYPES[sectionType]
  );
  const resourceOptions = isQuizSection ? quizzes : filteredMediaFiles;

  // A prerequisite may only reference an EARLIER section, addressed by its
  // stable id (not array index).
  const previousSectionOptions = allSections.slice(0, index).map((section, sectionIndex) => ({
    value: section.id,
    label: section.sectionTitle
      ? `Section ${sectionIndex + 1} — ${section.sectionTitle}`
      : `Section ${sectionIndex + 1}`,
    type: section.sectionType
  }));

  const sectionTypeById = new Map(allSections.map((s) => [String(s.id), s.sectionType]));

  const handleInlineUpload = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || isQuizSection) {
      return;
    }

    const detectedType = file.type.startsWith('video/') ? 'Video' : 'Content';
    if (detectedType !== SECTION_MEDIA_TYPES[sectionType]) {
      setUploadError(
        sectionType === 'Video'
          ? 'Choose a video file for a Video section.'
          : 'Choose a document or image for a Content section.'
      );
      return;
    }

    setUploading(true);
    setUploadError('');
    try {
      const uploaded = await onUploadMedia(
        file,
        watchedSection?.sectionTitle || file.name
      );
      if (uploaded.fileType !== SECTION_MEDIA_TYPES[sectionType]) {
        throw new Error(
          `This file was detected as ${uploaded.fileType}. Choose a ${sectionType.toLowerCase()} file.`
        );
      }
      setValue(`sections.${index}.resourceId`, String(uploaded.id), {
        shouldDirty: true
      });
    } catch (error) {
      setUploadError(error.message || 'Could not upload this file');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="rounded-xl border border-brand-blue-lighter/70 bg-brand-blue/35 p-5">
      {/* Hidden — keep the stable section id in form state and submitted payload. */}
      <input type="hidden" {...register(`sections.${index}.id`)} />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-lg font-semibold text-white">Section {index + 1}</h3>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={index === 0}
            onClick={onMoveUp}
            className="rounded-lg border border-brand-blue-lighter px-2.5 py-1 text-xs text-gray-300 disabled:opacity-40"
          >
            ↑
          </button>
          <button
            type="button"
            disabled={index >= totalSections - 1}
            onClick={onMoveDown}
            className="rounded-lg border border-brand-blue-lighter px-2.5 py-1 text-xs text-gray-300 disabled:opacity-40"
          >
            ↓
          </button>
          <button
            type="button"
            disabled={totalSections <= 1}
            onClick={onRemove}
            className="rounded-lg border border-red-500/30 px-2.5 py-1 text-xs text-red-300 disabled:opacity-40"
          >
            Remove
          </button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <label className="mb-1.5 block text-sm text-gray-300">Section title</label>
          <input
            {...register(`sections.${index}.sectionTitle`, { required: true })}
            placeholder="Welcome & overview"
            className={inputClassName}
          />
        </div>

        <div>
          <label className="mb-1.5 block text-sm text-gray-300">Section type</label>
          <select {...register(`sections.${index}.sectionType`)} className={inputClassName}>
            {SECTION_TYPES.map((type) => (
              <option key={type} value={type} className="bg-brand-blue">
                {type}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2">
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
            <label className="block text-sm text-gray-300">
              {isQuizSection ? 'Quiz' : 'Lesson resource'}
            </label>
            {!isQuizSection ? (
              <label className="cursor-pointer rounded-lg border border-brand-gold/40 bg-brand-gold/10 px-3 py-1.5 text-xs font-medium text-brand-gold transition hover:bg-brand-gold/15">
                {uploading ? 'Uploading…' : 'Upload new file'}
                <input
                  type="file"
                  disabled={uploading}
                  accept={
                    sectionType === 'Video'
                      ? 'video/mp4,video/webm,video/quicktime'
                      : '.pdf,.ppt,.pptx,.doc,.docx,.txt,image/*'
                  }
                  onChange={handleInlineUpload}
                  className="sr-only"
                />
              </label>
            ) : null}
          </div>
          <select
            {...register(`sections.${index}.resourceId`)}
            value={watchedSection?.resourceId || ''}
            className={inputClassName}
          >
            <option value="" className="bg-brand-blue">
              {isQuizSection ? 'No quiz selected' : 'No media file selected'}
            </option>
            {resourceOptions.map((item) => (
              <option key={item.id} value={item.id} className="bg-brand-blue">
                {isQuizSection
                  ? `${item.name} (${item.totalPoints ?? 0} pts)`
                  : `${item.title} (${item.fileType})`}
              </option>
            ))}
          </select>
          <p className="mt-1 text-xs text-gray-500">
            {resourceOptions.length === 0
              ? isQuizSection
                ? 'No quizzes created yet. Add quizzes under Assessment builder.'
                : `No ${sectionType.toLowerCase()} files yet. Upload one here to continue.`
              : isQuizSection
                ? 'Showing quizzes from your assessment builder.'
                : `Select a previously uploaded file, or upload a new one without leaving the course.`}
          </p>
          {uploadError ? <p className="mt-2 text-xs text-red-300">{uploadError}</p> : null}
        </div>
      </div>

      <div className="mt-4">
        <div className="mb-2 flex items-center justify-between">
          <p className="text-sm font-medium text-gray-300">Section prerequisites</p>
          <button
            type="button"
            disabled={previousSectionOptions.length === 0}
            onClick={() =>
              appendPrerequisite({
                sectionId: previousSectionOptions[0]?.value ?? '',
                percentageOfCompletion: 100
              })
            }
            className="text-xs text-brand-gold disabled:opacity-40"
          >
            + Add prerequisite
          </button>
        </div>

        {prerequisiteFields.length === 0 ? (
          <p className="text-xs text-gray-500">No section prerequisites.</p>
        ) : (
          <div className="space-y-2">
            {prerequisiteFields.map((prereqField, prereqIndex) => {
              const refId = watchedSection?.sectionPrerequisites?.[prereqIndex]?.sectionId;
              const refIsContent = sectionTypeById.get(String(refId)) === 'Content';
              return (
                <div key={prereqField.id} className="flex flex-wrap items-end gap-2">
                  <div className="min-w-[10rem] flex-1">
                    <label className="mb-1 block text-xs text-gray-400">Requires section</label>
                    <select
                      {...register(`sections.${index}.sectionPrerequisites.${prereqIndex}.sectionId`)}
                      className={inputClassName}
                    >
                      {previousSectionOptions.map((option) => (
                        <option key={option.value} value={option.value} className="bg-brand-blue">
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  {/* FR-07 — Content has no watch %, so the threshold is hidden. */}
                  {refIsContent ? (
                    <div className="w-32">
                      <label className="mb-1 block text-xs text-gray-400">Completion</label>
                      <p className="rounded-lg border border-brand-blue-lighter/70 bg-brand-blue/40 px-3 py-2.5 text-xs text-gray-400">
                        On open
                      </p>
                    </div>
                  ) : (
                    <div className="w-32">
                      <label className="mb-1 block text-xs text-gray-400">Completion %</label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        {...register(
                          `sections.${index}.sectionPrerequisites.${prereqIndex}.percentageOfCompletion`,
                          { valueAsNumber: true }
                        )}
                        className={inputClassName}
                      />
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => removePrerequisite(prereqIndex)}
                    className="rounded-lg border border-red-500/30 px-3 py-2.5 text-xs text-red-300"
                  >
                    Remove
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
