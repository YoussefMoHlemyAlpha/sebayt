'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useDashboard } from '../DashboardContext';
import { canManagePermission } from '@/components/dashboard/formStyles';
import QuestionFields, {
  emptyQuestionForm,
  questionToForm,
  buildQuestionPayload
} from '@/components/dashboard/QuestionFields';
import {
  createQuestion,
  deleteQuestion,
  deleteQuiz,
  getLearningOutcomes,
  getQuestions,
  getQuizzes,
  updateQuestion
} from '@/lib/api';

const TABS = [
  { id: 'questions', label: 'Question bank' },
  { id: 'quizzes', label: 'Quiz assembly' },
  { id: 'outcomes', label: 'Learning outcomes' }
];

export default function QuizzesPage() {
  const { currentLms } = useDashboard();
  const lmsId = currentLms ? currentLms.id : null;
  const canManage = canManagePermission(currentLms, 'manage_assessments');

  const [activeTab, setActiveTab] = useState('questions');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [outcomes, setOutcomes] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [quizzes, setQuizzes] = useState([]);

  const [questionModalOpen, setQuestionModalOpen] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState(null);
  const [questionForm, setQuestionForm] = useState(emptyQuestionForm());
  const [savingQuestion, setSavingQuestion] = useState(false);

  const loadAll = useCallback(async () => {
    if (!lmsId) {
      return;
    }

    setLoading(true);
    setError('');

    try {
      const [outcomesData, questionsData, quizzesData] = await Promise.all([
        getLearningOutcomes(),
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

  const openCreateQuestion = () => {
    setEditingQuestion(null);
    setQuestionForm(emptyQuestionForm());
    setQuestionModalOpen(true);
  };

  const openEditQuestion = (item) => {
    setEditingQuestion(item);
    setQuestionForm(questionToForm(item));
    setQuestionModalOpen(true);
  };

  const saveQuestion = async (event) => {
    event.preventDefault();
    setSavingQuestion(true);
    setError('');

    try {
      const payload = buildQuestionPayload(questionForm, lmsId);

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
          Build the question bank and quizzes for {currentLms.name}. Tag questions with a
          standardized learning outcome (Bloom&apos;s taxonomy) for per-outcome feedback.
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
              <p className="mb-4 rounded-lg border border-brand-blue-lighter/60 bg-brand-blue/40 px-4 py-3 text-sm text-gray-300">
                Learning outcomes are standardized across all LMSs — the six cognitive levels of
                Bloom&apos;s taxonomy. They are managed by the platform and cannot be edited here;
                tag your questions with the level each one assesses.
              </p>
              <div className="glass-panel overflow-hidden rounded-2xl">
                {outcomes.length === 0 ? (
                  <p className="p-8 text-sm text-gray-400">
                    No learning outcomes found — ask the platform admin to run the seeder.
                  </p>
                ) : (
                  <table className="min-w-full text-left text-sm">
                    <thead className="border-b border-brand-blue-lighter/60 bg-brand-blue/40 text-gray-400">
                      <tr>
                        <th className="px-5 py-3 font-medium">Level</th>
                        <th className="px-5 py-3 font-medium">Name</th>
                        <th className="px-5 py-3 font-medium">Description</th>
                      </tr>
                    </thead>
                    <tbody>
                      {outcomes.map((item) => (
                        <tr key={item.id} className="border-b border-brand-blue-lighter/40 last:border-b-0">
                          <td className="px-5 py-4 text-gray-400">{item.level}</td>
                          <td className="px-5 py-4 font-medium text-white">{item.name}</td>
                          <td className="px-5 py-4 text-gray-300">{item.description || '—'}</td>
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
                <Link href="/dashboard/quizzes/new" className="btn-primary px-5 py-2.5 text-sm">
                  Create quiz
                </Link>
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
                          <td className="px-5 py-4 font-medium text-white">
                            <span className="inline-flex flex-wrap items-center gap-2">
                              {item.name}
                              {item.standaloneEnabled ? (
                                <span className="rounded-full border border-brand-gold/40 bg-brand-gold/10 px-2 py-0.5 text-[11px] font-medium text-brand-gold">
                                  Standalone
                                </span>
                              ) : null}
                            </span>
                          </td>
                          <td className="px-5 py-4 text-gray-300">{item.questionCount}</td>
                          <td className="px-5 py-4 text-gray-300">{item.totalPoints}</td>
                          <td className="px-5 py-4 text-gray-300">
                            {item.timeLimit ? `${item.timeLimit} min` : 'No limit'}
                          </td>
                          <td className="px-5 py-4 text-right">
                            <Link
                              href={`/dashboard/quizzes/${item.id}/edit`}
                              className="mr-2 text-xs text-brand-gold"
                            >
                              Edit
                            </Link>
                            {item.usageCount > 0 ? (
                              <span
                                className="cursor-not-allowed text-xs text-gray-600"
                                title={`Used in ${item.usageCount} course section${item.usageCount === 1 ? '' : 's'} — remove it there before deleting`}
                              >
                                Delete
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleDeleteQuiz(item)}
                                className="text-xs text-red-300"
                              >
                                Delete
                              </button>
                            )}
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

      {questionModalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="glass-panel max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl p-6">
            <h2 className="font-display text-xl font-bold text-white">
              {editingQuestion ? 'Edit question' : 'New question'}
            </h2>
            <form onSubmit={saveQuestion} className="mt-5 space-y-4">
              <QuestionFields form={questionForm} setForm={setQuestionForm} outcomes={outcomes} />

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
    </>
  );
}
