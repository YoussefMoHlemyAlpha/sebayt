'use client';

import { inputClassName } from '@/components/dashboard/formStyles';

// Shared question form shape + helpers so the Question bank modal and the inline
// "Add new question" panel in the quiz editor stay in sync (one source of truth).

export const emptyQuestionForm = () => ({
  questionText: '',
  questionType: 'MCQ',
  points: 1,
  learningOutcomeId: '',
  options: ['', ''],
  correctAnswer: 0,
  gradingRubric: ''
});

export const questionToForm = (item) => ({
  questionText: item.questionText,
  questionType: item.questionType,
  points: item.points,
  learningOutcomeId: item.learningOutcomeId ? String(item.learningOutcomeId) : '',
  options: item.options?.length ? item.options : ['', ''],
  correctAnswer: item.correctAnswer ?? 0,
  gradingRubric: item.gradingRubric || ''
});

export const buildQuestionPayload = (form, lmsId) => ({
  lmsId,
  questionText: form.questionText,
  questionType: form.questionType,
  points: Number(form.points),
  learningOutcomeId: form.learningOutcomeId || undefined,
  options: form.questionType === 'MCQ' ? form.options : undefined,
  correctAnswer: form.questionType === 'MCQ' ? Number(form.correctAnswer) : form.correctAnswer,
  gradingRubric: form.questionType === 'Essay' ? form.gradingRubric : undefined
});

/**
 * Renders the question fields (type, text, points, outcome, MCQ options / Essay
 * rubric). Controlled via `form` + `setForm`. The MCQ radio group name is
 * parameterised so multiple instances on one page (e.g. bank modal + inline add)
 * don't collide.
 */
export default function QuestionFields({ form, setForm, outcomes, radioName = 'correctAnswer' }) {
  const updateOption = (index, value) => {
    setForm((prev) => {
      const options = [...prev.options];
      options[index] = value;
      return { ...prev, options };
    });
  };

  const addOption = () => {
    setForm((prev) => ({ ...prev, options: [...prev.options, ''] }));
  };

  const removeOption = (index) => {
    setForm((prev) => {
      const options = prev.options.filter((_, itemIndex) => itemIndex !== index);
      const correctAnswer =
        prev.correctAnswer >= options.length ? Math.max(0, options.length - 1) : prev.correctAnswer;
      return { ...prev, options, correctAnswer };
    });
  };

  return (
    <div className="space-y-4">
      <div>
        <label className="mb-1.5 block text-sm text-gray-300">Question text</label>
        <textarea
          required
          value={form.questionText}
          onChange={(event) => setForm({ ...form, questionText: event.target.value })}
          rows={3}
          className={inputClassName}
        />
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        <div>
          <label className="mb-1.5 block text-sm text-gray-300">Type</label>
          <select
            value={form.questionType}
            onChange={(event) => setForm({ ...form, questionType: event.target.value })}
            className={inputClassName}
          >
            <option value="MCQ" className="bg-brand-blue">
              MCQ
            </option>
            <option value="Essay" className="bg-brand-blue">
              Essay
            </option>
          </select>
        </div>
        <div>
          <label className="mb-1.5 block text-sm text-gray-300">Points</label>
          <input
            required
            type="number"
            min={1}
            value={form.points}
            onChange={(event) => setForm({ ...form, points: event.target.value })}
            className={inputClassName}
          />
        </div>
        <div>
          <label className="mb-1.5 block text-sm text-gray-300">Learning outcome</label>
          <select
            value={form.learningOutcomeId}
            onChange={(event) => setForm({ ...form, learningOutcomeId: event.target.value })}
            className={inputClassName}
          >
            <option value="" className="bg-brand-blue">
              None
            </option>
            {outcomes.map((item) => (
              <option key={item.id} value={item.id} className="bg-brand-blue">
                {item.name}
              </option>
            ))}
          </select>
          {!form.learningOutcomeId ? (
            <p className="mt-1 text-xs text-gray-500">
              Optional — untagged questions only give students a “General” review, not
              topic-specific feedback.
            </p>
          ) : null}
        </div>
      </div>

      {form.questionType === 'MCQ' ? (
        <div>
          <div className="mb-2 flex items-center justify-between">
            <label className="text-sm text-gray-300">Options</label>
            <button type="button" onClick={addOption} className="text-xs text-brand-gold">
              + Add option
            </button>
          </div>
          <div className="space-y-2">
            {form.options.map((option, index) => (
              <div key={index} className="flex items-center gap-2">
                <input
                  type="radio"
                  name={radioName}
                  checked={Number(form.correctAnswer) === index}
                  onChange={() => setForm({ ...form, correctAnswer: index })}
                  className="accent-[#FFD700]"
                />
                <input
                  required
                  value={option}
                  onChange={(event) => updateOption(index, event.target.value)}
                  placeholder={`Option ${index + 1}`}
                  className={inputClassName}
                />
                {form.options.length > 2 ? (
                  <button
                    type="button"
                    onClick={() => removeOption(index)}
                    className="text-xs text-red-300"
                  >
                    Remove
                  </button>
                ) : null}
              </div>
            ))}
          </div>
          <p className="mt-1 text-xs text-gray-500">Select the radio button for the correct answer.</p>
        </div>
      ) : (
        <div>
          <label className="mb-1.5 block text-sm text-gray-300">
            Grading rubric &amp; reference answer (guides essay grading)
          </label>
          <textarea
            required
            value={form.gradingRubric}
            onChange={(event) => setForm({ ...form, gradingRubric: event.target.value })}
            rows={5}
            placeholder="Describe how essays should be evaluated…"
            className={inputClassName}
          />
        </div>
      )}
    </div>
  );
}
