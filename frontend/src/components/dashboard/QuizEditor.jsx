'use client';

import { useState } from 'react';
import Link from 'next/link';
import { inputClassName } from '@/components/dashboard/formStyles';
import QuestionFields, {
  emptyQuestionForm,
  buildQuestionPayload
} from '@/components/dashboard/QuestionFields';
import QuestionImportModal from '@/components/dashboard/QuestionImportModal';
import { createQuestion } from '@/lib/api';

const quizToForm = (quiz) => ({
  name: quiz?.name || '',
  timeLimit: quiz?.timeLimit ?? '',
  passPercentage: quiz?.passPercentage ?? 50,
  unlimitedAttempts: quiz ? quiz.maxAttempts === null : false,
  maxAttempts: quiz?.maxAttempts ?? 1,
  scoringMode: quiz?.scoringMode || 'best',
  cooldownMinutes: quiz?.cooldownMinutes ?? 0,
  standaloneEnabled: quiz?.standaloneEnabled ?? false
});

/**
 * Dedicated quiz editor (replaces the old modal). Handles quiz settings plus the
 * question list, with two ways to add questions:
 *   - "Add new question" → inline form; creates the question in the bank
 *     (background) and attaches it to the quiz.
 *   - "Import from bank" → modal picker of existing questions.
 * Order/removal are local until Save, which calls onSubmit({..., questionIds}).
 */
export default function QuizEditor({
  lmsId,
  initialQuiz = null,
  bankQuestions = [],
  outcomes = [],
  onSubmit,
  cancelHref,
  usage = []
}) {
  const [form, setForm] = useState(quizToForm(initialQuiz));
  const [quizQuestions, setQuizQuestions] = useState(initialQuiz?.questions || []);
  const [bankCache, setBankCache] = useState(bankQuestions);

  const [importOpen, setImportOpen] = useState(false);

  const [addOpen, setAddOpen] = useState(false);
  const [questionForm, setQuestionForm] = useState(emptyQuestionForm());
  const [addingQuestion, setAddingQuestion] = useState(false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const totalPoints = quizQuestions.reduce((sum, q) => sum + (Number(q.points) || 0), 0);
  const includedIds = quizQuestions.map((q) => String(q.id));

  const removeQuestion = (id) => {
    setQuizQuestions((prev) => prev.filter((q) => String(q.id) !== String(id)));
  };

  const moveQuestion = (index, direction) => {
    const target = index + direction;
    if (target < 0 || target >= quizQuestions.length) {
      return;
    }
    setQuizQuestions((prev) => {
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const importQuestions = (ids) => {
    const idSet = new Set(includedIds);
    const toAdd = ids
      .map((id) => bankCache.find((q) => String(q.id) === String(id)))
      .filter((q) => q && !idSet.has(String(q.id)));
    setQuizQuestions((prev) => [...prev, ...toAdd]);
    setImportOpen(false);
  };

  const addNewQuestion = async () => {
    setAddingQuestion(true);
    setError('');
    try {
      // Persist to the bank in the background, then attach to the quiz.
      const created = await createQuestion(buildQuestionPayload(questionForm, lmsId));
      setBankCache((prev) => [created, ...prev]);
      setQuizQuestions((prev) => [...prev, created]);
      setQuestionForm(emptyQuestionForm());
      setAddOpen(false);
    } catch (addError) {
      setError(addError.message || 'Failed to add question');
    } finally {
      setAddingQuestion(false);
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    // Guardrails — fail fast with a clear message before hitting the API.
    if (includedIds.length === 0) {
      setError('Add at least one question before saving.');
      return;
    }
    if (form.passPercentage !== '' && form.passPercentage !== null) {
      const pass = Number(form.passPercentage);
      if (Number.isNaN(pass) || pass < 0 || pass > 100) {
        setError('Pass mark must be a number between 0 and 100.');
        return;
      }
    }
    setSaving(true);
    setError('');
    try {
      await onSubmit({
        name: form.name,
        timeLimit: form.timeLimit ? Number(form.timeLimit) : undefined,
        passPercentage:
          form.passPercentage === '' || form.passPercentage === null
            ? null
            : Number(form.passPercentage),
        maxAttempts: form.unlimitedAttempts ? null : Number(form.maxAttempts),
        scoringMode: form.scoringMode,
        cooldownMinutes: Number(form.cooldownMinutes) || 0,
        standaloneEnabled: form.standaloneEnabled,
        questionIds: includedIds
      });
    } catch (saveError) {
      setError(saveError.message || 'Failed to save quiz');
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="mt-8 space-y-6">
      {error ? (
        <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {error}
        </p>
      ) : null}

      {usage.length > 0 ? (
        <p
          className={`rounded-lg border px-4 py-3 text-sm ${
            usage.length > 1
              ? 'border-amber-500/30 bg-amber-500/10 text-amber-200'
              : 'border-brand-blue-lighter/60 bg-brand-blue/40 text-gray-300'
          }`}
        >
          Used in {usage.length} course section{usage.length === 1 ? '' : 's'}
          {usage.length > 1 ? ' — edits affect every course it appears in.' : '.'}
        </p>
      ) : null}

      {/* Quiz settings */}
      <section className="glass-panel rounded-2xl p-6">
        <h2 className="font-display text-lg font-bold text-white">Quiz settings</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm text-gray-300">Quiz name</label>
            <input
              required
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              className={inputClassName}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm text-gray-300">Time limit (minutes)</label>
            <input
              type="number"
              min={1}
              value={form.timeLimit}
              onChange={(event) => setForm({ ...form, timeLimit: event.target.value })}
              placeholder="Leave blank for no limit"
              className={inputClassName}
            />
            <p className="mt-1 text-xs text-gray-500">Leave blank for no time limit.</p>
          </div>
          <div>
            <label className="mb-1.5 block text-sm text-gray-300">Pass mark (%)</label>
            <input
              type="number"
              min={0}
              max={100}
              value={form.passPercentage}
              onChange={(event) => setForm({ ...form, passPercentage: event.target.value })}
              className={inputClassName}
            />
            <p className="mt-1 text-xs text-gray-500">
              Default 50% if left blank. Sections gated by this quiz unlock at or above the mark.
            </p>
          </div>
          <div>
            <label className="mb-1.5 block text-sm text-gray-300">Scoring</label>
            <select
              value={form.scoringMode}
              onChange={(event) => setForm({ ...form, scoringMode: event.target.value })}
              className={inputClassName}
            >
              <option value="best" className="bg-brand-blue">
                Best score counts
              </option>
              <option value="last" className="bg-brand-blue">
                Last attempt counts
              </option>
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-sm text-gray-300">Max attempts</label>
            <div className="flex items-center gap-3">
              <input
                type="number"
                min={1}
                disabled={form.unlimitedAttempts}
                value={form.unlimitedAttempts ? '' : form.maxAttempts}
                onChange={(event) => setForm({ ...form, maxAttempts: event.target.value })}
                className={`${inputClassName} disabled:opacity-50`}
              />
              <label className="flex shrink-0 items-center gap-1.5 text-xs text-gray-300">
                <input
                  type="checkbox"
                  checked={form.unlimitedAttempts}
                  onChange={(event) => setForm({ ...form, unlimitedAttempts: event.target.checked })}
                  className="accent-[#FFD700]"
                />
                Unlimited
              </label>
            </div>
          </div>
          <div>
            <label className="mb-1.5 block text-sm text-gray-300">Cooldown (minutes)</label>
            <input
              type="number"
              min={0}
              value={form.cooldownMinutes}
              onChange={(event) => setForm({ ...form, cooldownMinutes: event.target.value })}
              className={inputClassName}
            />
            <p className="mt-1 text-xs text-gray-500">Wait time between attempts. 0 = no wait.</p>
          </div>
          <div className="md:col-span-2">
            <label className="flex items-start gap-3 rounded-xl border border-brand-blue-lighter/70 bg-brand-blue/40 p-3">
              <input
                type="checkbox"
                checked={form.standaloneEnabled}
                onChange={(event) => setForm({ ...form, standaloneEnabled: event.target.checked })}
                className="mt-0.5 accent-[#FFD700]"
              />
              <span className="text-sm text-gray-300">
                <span className="font-medium text-white">Make available as a standalone quiz</span>
                <span className="mt-0.5 block text-xs text-gray-500">
                  Students can take this quiz directly from their Quizzes page, outside any course.
                </span>
              </span>
            </label>
          </div>
        </div>
      </section>

      {/* Questions */}
      <section className="glass-panel rounded-2xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-white">
              Questions ({quizQuestions.length})
            </h2>
            <p className="text-sm text-gray-400">Total points: {totalPoints}</p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setQuestionForm(emptyQuestionForm());
                setAddOpen((prev) => !prev);
              }}
              className="btn-primary px-4 py-2 text-sm"
            >
              + New question
            </button>
            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="btn-secondary px-4 py-2 text-sm"
            >
              Import from bank
            </button>
          </div>
        </div>

        {addOpen ? (
          <div className="mt-4 rounded-xl border border-brand-gold/30 bg-brand-blue/40 p-4">
            <h3 className="mb-3 text-sm font-semibold text-brand-gold">New question</h3>
            <QuestionFields
              form={questionForm}
              setForm={setQuestionForm}
              outcomes={outcomes}
              radioName="newQuestionCorrect"
            />
            <div className="mt-4 flex gap-3">
              <button
                type="button"
                onClick={addNewQuestion}
                disabled={addingQuestion}
                className="btn-primary px-5 py-2.5 text-sm disabled:opacity-60"
              >
                {addingQuestion ? 'Adding…' : 'Add to quiz'}
              </button>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="btn-secondary px-5 py-2.5 text-sm"
              >
                Cancel
              </button>
            </div>
            <p className="mt-2 text-xs text-gray-500">
              New questions are also saved to your question bank for reuse.
            </p>
          </div>
        ) : null}

        <div className="mt-4 space-y-2">
          {quizQuestions.length === 0 ? (
            <p className="rounded-lg border border-dashed border-brand-blue-lighter/60 p-6 text-center text-sm text-gray-500">
              No questions yet. Add a new question or import from the bank.
            </p>
          ) : (
            quizQuestions.map((question, index) => (
              <div
                key={question.id}
                className="flex items-start justify-between gap-3 rounded-lg border border-brand-blue-lighter/70 bg-brand-blue/40 p-3"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <span className="mt-0.5 shrink-0 text-xs text-gray-500">{index + 1}.</span>
                  <span className="min-w-0 text-sm text-white">
                    <span className="block truncate">{question.questionText}</span>
                    <span className="text-xs text-gray-400">
                      {question.questionType}, {question.points} pts
                    </span>
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => moveQuestion(index, -1)}
                    disabled={index === 0}
                    className="text-xs text-gray-400 disabled:opacity-30"
                    aria-label="Move up"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    onClick={() => moveQuestion(index, 1)}
                    disabled={index === quizQuestions.length - 1}
                    className="text-xs text-gray-400 disabled:opacity-30"
                    aria-label="Move down"
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    onClick={() => removeQuestion(question.id)}
                    className="text-xs text-red-300"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={saving || quizQuestions.length === 0}
          className="btn-primary px-6 py-2.5 text-sm disabled:opacity-60"
        >
          {saving ? 'Saving…' : 'Save quiz'}
        </button>
        <Link href={cancelHref} className="btn-secondary px-6 py-2.5 text-sm">
          Cancel
        </Link>
        {quizQuestions.length === 0 ? (
          <span className="text-xs text-gray-500">Add at least one question to save.</span>
        ) : null}
      </div>

      {importOpen ? (
        <QuestionImportModal
          bankQuestions={bankCache}
          excludeIds={includedIds}
          onImport={importQuestions}
          onClose={() => setImportOpen(false)}
        />
      ) : null}
    </form>
  );
}
