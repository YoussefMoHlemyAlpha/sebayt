'use client';

import { useCallback, useEffect, useState } from 'react';
import { useDashboard } from '../DashboardContext';
import { canManagePermission, inputClassName } from '@/components/dashboard/formStyles';
import {
  createLearningOutcome,
  createQuestion,
  createQuiz,
  deleteLearningOutcome,
  deleteQuestion,
  deleteQuiz,
  getLearningOutcomes,
  getQuestions,
  getQuiz,
  getQuizUsage,
  getQuizzes,
  removeQuestionFromQuiz,
  updateLearningOutcome,
  updateQuestion,
  updateQuiz
} from '@/lib/api';

const TABS = [
  { id: 'outcomes', label: 'Learning outcomes' },
  { id: 'questions', label: 'Question bank' },
  { id: 'quizzes', label: 'Quiz assembly' }
];

const emptyOutcomeForm = () => ({ name: '', description: '' });

const emptyQuestionForm = () => ({
  questionText: '',
  questionType: 'MCQ',
  points: 1,
  learningOutcomeId: '',
  options: ['', ''],
  correctAnswer: 0,
  gradingRubric: ''
});

const emptyQuizForm = () => ({
  name: '',
  timeLimit: '',
  passPercentage: 50,
  unlimitedAttempts: false,
  maxAttempts: 1,
  scoringMode: 'best',
  cooldownMinutes: 0,
  questionIds: []
});

export default function QuizzesPage() {
  const { currentLms } = useDashboard();
  const lmsId = currentLms ? currentLms.id : null;
  const canManage = canManagePermission(currentLms, 'manage_assessments');

  const [activeTab, setActiveTab] = useState('outcomes');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [outcomes, setOutcomes] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [quizzes, setQuizzes] = useState([]);

  const [outcomeModalOpen, setOutcomeModalOpen] = useState(false);
  const [editingOutcome, setEditingOutcome] = useState(null);
  const [outcomeForm, setOutcomeForm] = useState(emptyOutcomeForm());
  const [savingOutcome, setSavingOutcome] = useState(false);

  const [questionModalOpen, setQuestionModalOpen] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState(null);
  const [questionForm, setQuestionForm] = useState(emptyQuestionForm());
  const [savingQuestion, setSavingQuestion] = useState(false);

  const [quizModalOpen, setQuizModalOpen] = useState(false);
  const [editingQuiz, setEditingQuiz] = useState(null);
  const [quizForm, setQuizForm] = useState(emptyQuizForm());
  const [savingQuiz, setSavingQuiz] = useState(false);
  const [selectedQuizDetail, setSelectedQuizDetail] = useState(null);
  const [quizUsage, setQuizUsage] = useState([]);

  const loadAll = useCallback(async () => {
    if (!lmsId) {
      return;
    }

    setLoading(true);
    setError('');

    try {
      const [outcomesData, questionsData, quizzesData] = await Promise.all([
        getLearningOutcomes(lmsId),
        getQuestions(lmsId),
        getQuizzes(lmsId)
      ]);

      setOutcomes(outcomesData);
      setQuestions(questionsData);
      setQuizzes(quizzesData);
    } catch (loadError) {
      setError(loadError.message || 'Failed to load assessment data');
    } finally {
      setLoading(false);
    }
  }, [lmsId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const openCreateOutcome = () => {
    setEditingOutcome(null);
    setOutcomeForm(emptyOutcomeForm());
    setOutcomeModalOpen(true);
  };

  const openEditOutcome = (item) => {
    setEditingOutcome(item);
    setOutcomeForm({ name: item.name, description: item.description || '' });
    setOutcomeModalOpen(true);
  };

  const saveOutcome = async (event) => {
    event.preventDefault();
    setSavingOutcome(true);
    setError('');

    try {
      const payload = { lmsId, ...outcomeForm };

      if (editingOutcome) {
        await updateLearningOutcome(editingOutcome.id, payload);
      } else {
        await createLearningOutcome(payload);
      }

      setOutcomeModalOpen(false);
      await loadAll();
    } catch (saveError) {
      setError(saveError.message || 'Failed to save learning outcome');
    } finally {
      setSavingOutcome(false);
    }
  };

  const handleDeleteOutcome = async (item) => {
    if (!window.confirm(`Delete "${item.name}"?`)) {
      return;
    }

    try {
      await deleteLearningOutcome(lmsId, item.id);
      await loadAll();
    } catch (deleteError) {
      setError(deleteError.message || 'Failed to delete learning outcome');
    }
  };

  const openCreateQuestion = () => {
    setEditingQuestion(null);
    setQuestionForm(emptyQuestionForm());
    setQuestionModalOpen(true);
  };

  const openEditQuestion = (item) => {
    setEditingQuestion(item);
    setQuestionForm({
      questionText: item.questionText,
      questionType: item.questionType,
      points: item.points,
      learningOutcomeId: item.learningOutcomeId ? String(item.learningOutcomeId) : '',
      options: item.options?.length ? item.options : ['', ''],
      correctAnswer: item.correctAnswer ?? 0,
      gradingRubric: item.gradingRubric || ''
    });
    setQuestionModalOpen(true);
  };

  const updateQuestionOption = (index, value) => {
    setQuestionForm((prev) => {
      const options = [...prev.options];
      options[index] = value;
      return { ...prev, options };
    });
  };

  const addQuestionOption = () => {
    setQuestionForm((prev) => ({ ...prev, options: [...prev.options, ''] }));
  };

  const removeQuestionOption = (index) => {
    setQuestionForm((prev) => {
      const options = prev.options.filter((_, itemIndex) => itemIndex !== index);
      const correctAnswer =
        prev.correctAnswer >= options.length ? Math.max(0, options.length - 1) : prev.correctAnswer;
      return { ...prev, options, correctAnswer };
    });
  };

  const saveQuestion = async (event) => {
    event.preventDefault();
    setSavingQuestion(true);
    setError('');

    try {
      const payload = {
        lmsId,
        questionText: questionForm.questionText,
        questionType: questionForm.questionType,
        points: Number(questionForm.points),
        learningOutcomeId: questionForm.learningOutcomeId || undefined,
        options: questionForm.questionType === 'MCQ' ? questionForm.options : undefined,
        correctAnswer:
          questionForm.questionType === 'MCQ'
            ? Number(questionForm.correctAnswer)
            : questionForm.correctAnswer,
        gradingRubric: questionForm.questionType === 'Essay' ? questionForm.gradingRubric : undefined
      };

      if (editingQuestion) {
        await updateQuestion(editingQuestion.id, payload);
      } else {
        await createQuestion(payload);
      }

      setQuestionModalOpen(false);
      await loadAll();
    } catch (saveError) {
      setError(saveError.message || 'Failed to save question');
    } finally {
      setSavingQuestion(false);
    }
  };

  const handleDeleteQuestion = async (item) => {
    if (!window.confirm('Delete this question?')) {
      return;
    }

    try {
      await deleteQuestion(lmsId, item.id);
      await loadAll();
    } catch (deleteError) {
      setError(deleteError.message || 'Failed to delete question');
    }
  };

  const openCreateQuiz = () => {
    setEditingQuiz(null);
    setQuizForm(emptyQuizForm());
    setSelectedQuizDetail(null);
    setQuizUsage([]);
    setQuizModalOpen(true);
  };

  const openEditQuiz = async (item) => {
    setEditingQuiz(item);
    setQuizModalOpen(true);
    setQuizUsage([]);
    setError('');

    try {
      const [detail, usage] = await Promise.all([getQuiz(lmsId, item.id), getQuizUsage(lmsId, item.id)]);
      setSelectedQuizDetail(detail);
      setQuizUsage(usage || []);
      setQuizForm({
        name: detail.name,
        timeLimit: detail.timeLimit ?? '',
        passPercentage: detail.passPercentage ?? 50,
        unlimitedAttempts: detail.maxAttempts === null,
        maxAttempts: detail.maxAttempts ?? 1,
        scoringMode: detail.scoringMode || 'best',
        cooldownMinutes: detail.cooldownMinutes ?? 0,
        questionIds: (detail.questions || []).map((question) => String(question.id))
      });
    } catch (loadError) {
      setError(loadError.message || 'Failed to load quiz details');
    }
  };

  const toggleQuizQuestion = (questionId) => {
    const id = String(questionId);

    setQuizForm((prev) => {
      const exists = prev.questionIds.includes(id);

      return {
        ...prev,
        questionIds: exists
          ? prev.questionIds.filter((item) => item !== id)
          : [...prev.questionIds, id]
      };
    });
  };

  const saveQuiz = async (event) => {
    event.preventDefault();
    setSavingQuiz(true);
    setError('');

    try {
      const payload = {
        lmsId,
        name: quizForm.name,
        timeLimit: quizForm.timeLimit ? Number(quizForm.timeLimit) : undefined,
        passPercentage:
          quizForm.passPercentage === '' || quizForm.passPercentage === null
            ? null
            : Number(quizForm.passPercentage),
        maxAttempts: quizForm.unlimitedAttempts ? null : Number(quizForm.maxAttempts),
        scoringMode: quizForm.scoringMode,
        cooldownMinutes: Number(quizForm.cooldownMinutes) || 0,
        questionIds: quizForm.questionIds
      };

      if (editingQuiz) {
        await updateQuiz(editingQuiz.id, payload);
      } else {
        await createQuiz(payload);
      }

      setQuizModalOpen(false);
      await loadAll();
    } catch (saveError) {
      setError(saveError.message || 'Failed to save quiz');
    } finally {
      setSavingQuiz(false);
    }
  };

  const handleDeleteQuiz = async (item) => {
    if (!window.confirm(`Delete quiz "${item.name}"?`)) {
      return;
    }

    try {
      await deleteQuiz(lmsId, item.id);
      await loadAll();
    } catch (deleteError) {
      setError(deleteError.message || 'Failed to delete quiz');
    }
  };

  const handleRemoveQuestionFromQuiz = async (quizId, questionId) => {
    try {
      await removeQuestionFromQuiz(lmsId, quizId, questionId);
      const detail = await getQuiz(lmsId, quizId);
      setSelectedQuizDetail(detail);
      await loadAll();
    } catch (removeError) {
      setError(removeError.message || 'Failed to remove question from quiz');
    }
  };

  if (!currentLms) {
    return <p className="text-gray-400">Select an LMS to manage assessments.</p>;
  }

  if (!canManage) {
    return (
      <div className="glass-panel rounded-2xl p-8 text-center">
        <h2 className="font-display text-2xl font-bold text-white">Assessment builder</h2>
        <p className="mt-2 text-gray-400">
          You need the <span className="text-brand-gold">Manage assessments</span> permission.
        </p>
      </div>
    );
  }

  return (
    <>
      <header className="border-b border-brand-blue-lighter/60 pb-6">
        <h1 className="font-display text-3xl font-extrabold text-white md:text-4xl">Assessment builder</h1>
        <p className="mt-2 text-gray-400">
          Manage learning outcomes, question bank, and quizzes for {currentLms.name}.
        </p>
      </header>

      <div className="mt-6 flex flex-wrap gap-2">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
              activeTab === tab.id
                ? 'bg-brand-gold text-brand-blue'
                : 'border border-brand-blue-lighter text-gray-300 hover:border-brand-gold/40'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {error ? (
        <p className="mt-6 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {error}
        </p>
      ) : null}

      {loading ? (
        <p className="mt-8 text-sm text-gray-400">Loading…</p>
      ) : (
        <>
          {activeTab === 'outcomes' ? (
            <section className="mt-8">
              <div className="mb-4 flex justify-end">
                <button type="button" onClick={openCreateOutcome} className="btn-primary px-5 py-2.5 text-sm">
                  Add outcome
                </button>
              </div>
              <div className="glass-panel overflow-hidden rounded-2xl">
                {outcomes.length === 0 ? (
                  <p className="p-8 text-sm text-gray-400">No learning outcomes yet.</p>
                ) : (
                  <table className="min-w-full text-left text-sm">
                    <thead className="border-b border-brand-blue-lighter/60 bg-brand-blue/40 text-gray-400">
                      <tr>
                        <th className="px-5 py-3 font-medium">Name</th>
                        <th className="px-5 py-3 font-medium">Description</th>
                        <th className="px-5 py-3 font-medium text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {outcomes.map((item) => (
                        <tr key={item.id} className="border-b border-brand-blue-lighter/40 last:border-b-0">
                          <td className="px-5 py-4 font-medium text-white">{item.name}</td>
                          <td className="px-5 py-4 text-gray-300">{item.description || '—'}</td>
                          <td className="px-5 py-4 text-right">
                            <button
                              type="button"
                              onClick={() => openEditOutcome(item)}
                              className="mr-2 text-xs text-brand-gold"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteOutcome(item)}
                              className="text-xs text-red-300"
                            >
                              Delete
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </section>
          ) : null}

          {activeTab === 'questions' ? (
            <section className="mt-8">
              <div className="mb-4 flex justify-end">
                <button type="button" onClick={openCreateQuestion} className="btn-primary px-5 py-2.5 text-sm">
                  Add question
                </button>
              </div>
              <div className="glass-panel overflow-hidden rounded-2xl">
                {questions.length === 0 ? (
                  <p className="p-8 text-sm text-gray-400">No questions in the bank yet.</p>
                ) : (
                  <table className="min-w-full text-left text-sm">
                    <thead className="border-b border-brand-blue-lighter/60 bg-brand-blue/40 text-gray-400">
                      <tr>
                        <th className="px-5 py-3 font-medium">Question</th>
                        <th className="px-5 py-3 font-medium">Type</th>
                        <th className="px-5 py-3 font-medium">Points</th>
                        <th className="px-5 py-3 font-medium">Outcome</th>
                        <th className="px-5 py-3 font-medium text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {questions.map((item) => (
                        <tr key={item.id} className="border-b border-brand-blue-lighter/40 last:border-b-0">
                          <td className="max-w-md truncate px-5 py-4 text-white">{item.questionText}</td>
                          <td className="px-5 py-4 text-gray-300">{item.questionType}</td>
                          <td className="px-5 py-4 text-gray-300">{item.points}</td>
                          <td className="px-5 py-4 text-gray-300">
                            {item.learningOutcome?.name || '—'}
                          </td>
                          <td className="px-5 py-4 text-right">
                            <button
                              type="button"
                              onClick={() => openEditQuestion(item)}
                              className="mr-2 text-xs text-brand-gold"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteQuestion(item)}
                              className="text-xs text-red-300"
                            >
                              Delete
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </section>
          ) : null}

          {activeTab === 'quizzes' ? (
            <section className="mt-8">
              <div className="mb-4 flex justify-end">
                <button type="button" onClick={openCreateQuiz} className="btn-primary px-5 py-2.5 text-sm">
                  Create quiz
                </button>
              </div>
              <div className="glass-panel overflow-hidden rounded-2xl">
                {quizzes.length === 0 ? (
                  <p className="p-8 text-sm text-gray-400">No quizzes created yet.</p>
                ) : (
                  <table className="min-w-full text-left text-sm">
                    <thead className="border-b border-brand-blue-lighter/60 bg-brand-blue/40 text-gray-400">
                      <tr>
                        <th className="px-5 py-3 font-medium">Name</th>
                        <th className="px-5 py-3 font-medium">Questions</th>
                        <th className="px-5 py-3 font-medium">Total points</th>
                        <th className="px-5 py-3 font-medium">Time limit</th>
                        <th className="px-5 py-3 font-medium text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {quizzes.map((item) => (
                        <tr key={item.id} className="border-b border-brand-blue-lighter/40 last:border-b-0">
                          <td className="px-5 py-4 font-medium text-white">{item.name}</td>
                          <td className="px-5 py-4 text-gray-300">{item.questionCount}</td>
                          <td className="px-5 py-4 text-gray-300">{item.totalPoints}</td>
                          <td className="px-5 py-4 text-gray-300">
                            {item.timeLimit ? `${item.timeLimit} min` : '—'}
                          </td>
                          <td className="px-5 py-4 text-right">
                            <button
                              type="button"
                              onClick={() => openEditQuiz(item)}
                              className="mr-2 text-xs text-brand-gold"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteQuiz(item)}
                              className="text-xs text-red-300"
                            >
                              Delete
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </section>
          ) : null}
        </>
      )}

      {outcomeModalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="glass-panel w-full max-w-lg rounded-2xl p-6">
            <h2 className="font-display text-xl font-bold text-white">
              {editingOutcome ? 'Edit learning outcome' : 'New learning outcome'}
            </h2>
            <form onSubmit={saveOutcome} className="mt-5 space-y-4">
              <div>
                <label className="mb-1.5 block text-sm text-gray-300">Name</label>
                <input
                  required
                  value={outcomeForm.name}
                  onChange={(event) => setOutcomeForm({ ...outcomeForm, name: event.target.value })}
                  className={inputClassName}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm text-gray-300">Description</label>
                <textarea
                  value={outcomeForm.description}
                  onChange={(event) =>
                    setOutcomeForm({ ...outcomeForm, description: event.target.value })
                  }
                  rows={3}
                  className={inputClassName}
                />
              </div>
              <div className="flex gap-3">
                <button type="submit" disabled={savingOutcome} className="btn-primary px-5 py-2.5 text-sm disabled:opacity-60">
                  {savingOutcome ? 'Saving…' : 'Save'}
                </button>
                <button
                  type="button"
                  onClick={() => setOutcomeModalOpen(false)}
                  className="btn-secondary px-5 py-2.5 text-sm"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {questionModalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="glass-panel max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl p-6">
            <h2 className="font-display text-xl font-bold text-white">
              {editingQuestion ? 'Edit question' : 'New question'}
            </h2>
            <form onSubmit={saveQuestion} className="mt-5 space-y-4">
              <div>
                <label className="mb-1.5 block text-sm text-gray-300">Question text</label>
                <textarea
                  required
                  value={questionForm.questionText}
                  onChange={(event) =>
                    setQuestionForm({ ...questionForm, questionText: event.target.value })
                  }
                  rows={3}
                  className={inputClassName}
                />
              </div>
              <div className="grid gap-4 md:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-sm text-gray-300">Type</label>
                  <select
                    value={questionForm.questionType}
                    onChange={(event) =>
                      setQuestionForm({ ...questionForm, questionType: event.target.value })
                    }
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
                    value={questionForm.points}
                    onChange={(event) =>
                      setQuestionForm({ ...questionForm, points: event.target.value })
                    }
                    className={inputClassName}
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm text-gray-300">Learning outcome</label>
                  <select
                    value={questionForm.learningOutcomeId}
                    onChange={(event) =>
                      setQuestionForm({ ...questionForm, learningOutcomeId: event.target.value })
                    }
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
                  {!questionForm.learningOutcomeId ? (
                    <p className="mt-1 text-xs text-gray-500">
                      Optional — untagged questions only give students a “General” review, not
                      topic-specific feedback.
                    </p>
                  ) : null}
                </div>
              </div>

              {questionForm.questionType === 'MCQ' ? (
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <label className="text-sm text-gray-300">Options</label>
                    <button type="button" onClick={addQuestionOption} className="text-xs text-brand-gold">
                      + Add option
                    </button>
                  </div>
                  <div className="space-y-2">
                    {questionForm.options.map((option, index) => (
                      <div key={index} className="flex items-center gap-2">
                        <input
                          type="radio"
                          name="correctAnswer"
                          checked={Number(questionForm.correctAnswer) === index}
                          onChange={() => setQuestionForm({ ...questionForm, correctAnswer: index })}
                          className="accent-[#FFD700]"
                        />
                        <input
                          required
                          value={option}
                          onChange={(event) => updateQuestionOption(index, event.target.value)}
                          placeholder={`Option ${index + 1}`}
                          className={inputClassName}
                        />
                        {questionForm.options.length > 2 ? (
                          <button
                            type="button"
                            onClick={() => removeQuestionOption(index)}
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
                  <label className="mb-1.5 block text-sm text-gray-300">Grading rubric &amp; reference answer (guides essay grading)</label>
                  <textarea
                    required
                    value={questionForm.gradingRubric}
                    onChange={(event) =>
                      setQuestionForm({ ...questionForm, gradingRubric: event.target.value })
                    }
                    rows={5}
                    placeholder="Describe how essays should be evaluated…"
                    className={inputClassName}
                  />
                </div>
              )}

              <div className="flex gap-3">
                <button type="submit" disabled={savingQuestion} className="btn-primary px-5 py-2.5 text-sm disabled:opacity-60">
                  {savingQuestion ? 'Saving…' : 'Save'}
                </button>
                <button
                  type="button"
                  onClick={() => setQuestionModalOpen(false)}
                  className="btn-secondary px-5 py-2.5 text-sm"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {quizModalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="glass-panel max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl p-6">
            <h2 className="font-display text-xl font-bold text-white">
              {editingQuiz ? 'Edit quiz' : 'Create quiz'}
            </h2>
            <form onSubmit={saveQuiz} className="mt-5 space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm text-gray-300">Quiz name</label>
                  <input
                    required
                    value={quizForm.name}
                    onChange={(event) => setQuizForm({ ...quizForm, name: event.target.value })}
                    className={inputClassName}
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm text-gray-300">Time limit (minutes)</label>
                  <input
                    type="number"
                    min={1}
                    value={quizForm.timeLimit}
                    onChange={(event) => setQuizForm({ ...quizForm, timeLimit: event.target.value })}
                    placeholder="Optional"
                    className={inputClassName}
                  />
                </div>
              </div>

              {editingQuiz && quizUsage.length > 0 ? (
                <p
                  className={`rounded-lg border px-4 py-3 text-sm ${
                    quizUsage.length > 1
                      ? 'border-amber-500/30 bg-amber-500/10 text-amber-200'
                      : 'border-brand-blue-lighter/60 bg-brand-blue/40 text-gray-300'
                  }`}
                >
                  Used in {quizUsage.length} course section
                  {quizUsage.length === 1 ? '' : 's'}
                  {quizUsage.length > 1 ? ' — edits affect every course it appears in.' : '.'}
                </p>
              ) : null}

              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm text-gray-300">Pass mark (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={quizForm.passPercentage}
                    onChange={(event) =>
                      setQuizForm({ ...quizForm, passPercentage: event.target.value })
                    }
                    className={inputClassName}
                  />
                  <p className="mt-1 text-xs text-gray-500">
                    Default 50% if left blank. Sections gated by this quiz unlock at or above the mark.
                  </p>
                </div>
                <div>
                  <label className="mb-1.5 block text-sm text-gray-300">Scoring</label>
                  <select
                    value={quizForm.scoringMode}
                    onChange={(event) => setQuizForm({ ...quizForm, scoringMode: event.target.value })}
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
                      disabled={quizForm.unlimitedAttempts}
                      value={quizForm.unlimitedAttempts ? '' : quizForm.maxAttempts}
                      onChange={(event) =>
                        setQuizForm({ ...quizForm, maxAttempts: event.target.value })
                      }
                      className={`${inputClassName} disabled:opacity-50`}
                    />
                    <label className="flex shrink-0 items-center gap-1.5 text-xs text-gray-300">
                      <input
                        type="checkbox"
                        checked={quizForm.unlimitedAttempts}
                        onChange={(event) =>
                          setQuizForm({ ...quizForm, unlimitedAttempts: event.target.checked })
                        }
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
                    value={quizForm.cooldownMinutes}
                    onChange={(event) =>
                      setQuizForm({ ...quizForm, cooldownMinutes: event.target.value })
                    }
                    className={inputClassName}
                  />
                  <p className="mt-1 text-xs text-gray-500">Wait time between attempts. 0 = no wait.</p>
                </div>
              </div>

              <div>
                <label className="mb-2 block text-sm text-gray-300">Select questions from bank</label>
                {questions.length === 0 ? (
                  <p className="text-sm text-gray-500">Add questions in the Question bank tab first.</p>
                ) : (
                  <div className="max-h-64 space-y-2 overflow-y-auto rounded-lg border border-brand-blue-lighter/60 p-3">
                    {questions.map((item) => {
                      const checked = quizForm.questionIds.includes(String(item.id));

                      return (
                        <label
                          key={item.id}
                          className={`flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 transition ${
                            checked
                              ? 'border-brand-gold/50 bg-brand-gold/10'
                              : 'border-brand-blue-lighter/70 bg-brand-blue/40'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleQuizQuestion(item.id)}
                            className="mt-1 accent-[#FFD700]"
                          />
                          <span className="text-sm text-white">
                            {item.questionText}
                            <span className="ml-2 text-xs text-gray-400">
                              ({item.questionType}, {item.points} pts)
                            </span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}
                <p className="mt-1 text-xs text-gray-500">
                  Total points will be calculated automatically from selected questions.
                </p>
              </div>

              {selectedQuizDetail?.questions?.length ? (
                <div className="rounded-lg border border-brand-blue-lighter/60 p-3">
                  <p className="mb-2 text-sm font-medium text-gray-300">Current quiz questions</p>
                  <ul className="space-y-1 text-sm text-gray-400">
                    {selectedQuizDetail.questions.map((question) => (
                      <li key={question.id} className="flex items-center justify-between gap-2">
                        <span className="truncate">{question.questionText}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveQuestionFromQuiz(selectedQuizDetail.id, question.id)}
                          className="shrink-0 text-xs text-red-300"
                        >
                          Remove
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              <div className="flex gap-3">
                <button type="submit" disabled={savingQuiz} className="btn-primary px-5 py-2.5 text-sm disabled:opacity-60">
                  {savingQuiz ? 'Saving…' : 'Save quiz'}
                </button>
                <button
                  type="button"
                  onClick={() => setQuizModalOpen(false)}
                  className="btn-secondary px-5 py-2.5 text-sm"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </>
  );
}
