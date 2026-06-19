'use client';

import { useCallback, useEffect, useState } from 'react';
import { useDashboard } from '../DashboardContext';
import { canManagePermission } from '@/components/dashboard/formStyles';
import {
  getQuizSubmissions,
  getQuizSubmission,
  overrideEssayGrade
} from '@/lib/api';

const formatDate = (value) => {
  if (!value) return '—';
  return new Date(value).toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
};

export default function GradingPage() {
  const { currentLms } = useDashboard();
  const lmsId = currentLms ? currentLms.id : null;
  const canManage = canManagePermission(currentLms, 'manage_assessments');

  const [submissions, setSubmissions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [pendingOnly, setPendingOnly] = useState(true);

  const [detail, setDetail] = useState(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [scoreDraft, setScoreDraft] = useState({});
  const [reasonDraft, setReasonDraft] = useState({});
  const [savingId, setSavingId] = useState(null);

  const loadSubmissions = useCallback(async () => {
    if (!lmsId) return;
    setLoading(true);
    setError('');
    try {
      const data = await getQuizSubmissions(lmsId, { pendingOnly });
      setSubmissions(data);
    } catch (loadError) {
      setError(loadError.message || 'Failed to load submissions');
    } finally {
      setLoading(false);
    }
  }, [lmsId, pendingOnly]);

  useEffect(() => {
    loadSubmissions();
  }, [loadSubmissions]);

  const openDetail = async (summary) => {
    setDetailOpen(true);
    setDetail(null);
    setScoreDraft({});
    setReasonDraft({});
    setError('');
    try {
      const data = await getQuizSubmission(lmsId, summary.id);
      setDetail(data);
    } catch (loadError) {
      setError(loadError.message || 'Failed to load submission');
    }
  };

  const submitGrade = async (questionId) => {
    if (!detail) return;
    setSavingId(questionId);
    setError('');
    try {
      const updated = await overrideEssayGrade(lmsId, detail.id, questionId, {
        score: Number(scoreDraft[questionId]),
        reason: reasonDraft[questionId] || ''
      });
      setDetail(updated);
      await loadSubmissions();
    } catch (saveError) {
      setError(saveError.message || 'Failed to save grade');
    } finally {
      setSavingId(null);
    }
  };

  if (!currentLms) {
    return <p className="text-gray-400">Select an LMS to review submissions.</p>;
  }

  if (!canManage) {
    return (
      <div className="glass-panel rounded-2xl p-8 text-center">
        <h2 className="font-display text-2xl font-bold text-white">Grading</h2>
        <p className="mt-2 text-gray-400">
          You need the <span className="text-brand-gold">Manage assessments</span> permission.
        </p>
      </div>
    );
  }

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-brand-blue-lighter/60 pb-6">
        <div>
          <h1 className="font-display text-3xl font-extrabold text-white md:text-4xl">Grading</h1>
          <p className="mt-2 text-gray-400">Review quiz submissions and grade essay answers for {currentLms.name}.</p>
        </div>
        <label className="flex items-center gap-2 text-sm text-gray-300">
          <input
            type="checkbox"
            checked={pendingOnly}
            onChange={(event) => setPendingOnly(event.target.checked)}
            className="accent-[#FFD700]"
          />
          Awaiting grading only
        </label>
      </header>

      {error ? (
        <p className="mt-6 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {error}
        </p>
      ) : null}

      <div className="mt-8 glass-panel overflow-hidden rounded-2xl">
        {loading ? (
          <p className="p-8 text-sm text-gray-400">Loading…</p>
        ) : submissions.length === 0 ? (
          <p className="p-8 text-sm text-gray-400">
            {pendingOnly ? 'No submissions are awaiting grading.' : 'No submissions yet.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-brand-blue-lighter/60 bg-brand-blue/40 text-gray-400">
                <tr>
                  <th className="px-5 py-3 font-medium">Submitted</th>
                  <th className="px-5 py-3 font-medium">Attempt</th>
                  <th className="px-5 py-3 font-medium">Score</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {submissions.map((item) => (
                  <tr key={item.id} className="border-b border-brand-blue-lighter/40 last:border-b-0 hover:bg-brand-blue/30">
                    <td className="px-5 py-4 text-gray-300">{formatDate(item.submittedAt)}</td>
                    <td className="px-5 py-4 text-gray-300">#{item.attemptNumber}</td>
                    <td className="px-5 py-4 text-gray-300">{item.scorePercent}%</td>
                    <td className="px-5 py-4">
                      <span
                        className={
                          item.gradingPending
                            ? 'rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-300'
                            : 'rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-300'
                        }
                      >
                        {item.gradingPending ? 'Awaiting grading' : 'Graded'}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-right">
                      <button
                        type="button"
                        onClick={() => openDetail(item)}
                        className="rounded-lg border border-brand-blue-lighter px-3 py-1.5 text-xs font-medium text-gray-200 transition hover:border-brand-gold/50 hover:text-white"
                      >
                        Review
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {detailOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="glass-panel max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl p-6">
            {!detail ? (
              <p className="text-sm text-gray-400">Loading submission…</p>
            ) : (
              <>
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h2 className="font-display text-xl font-bold text-white">{detail.quizName || 'Quiz submission'}</h2>
                    <p className="mt-1 text-sm text-gray-400">
                      {detail.studentName || 'Student'} · attempt #{detail.attemptNumber} · {detail.scorePercent}%
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDetailOpen(false)}
                    className="btn-secondary px-4 py-2 text-sm"
                  >
                    Close
                  </button>
                </div>

                <div className="mt-5 space-y-4">
                  {detail.answers.map((answer) => (
                    <div key={answer.questionId} className="rounded-xl border border-brand-blue-lighter/70 bg-brand-blue/35 p-4">
                      <p className="text-sm font-medium text-white">{answer.questionText}</p>
                      <p className="mt-1 text-xs text-gray-400">
                        {answer.questionType} · {answer.points} pts
                      </p>

                      {answer.questionType === 'Essay' ? (
                        <>
                          <p className="mt-3 text-xs uppercase tracking-wide text-gray-500">Student answer</p>
                          <p className="mt-1 whitespace-pre-wrap rounded-lg bg-brand-blue/50 p-3 text-sm text-gray-200">
                            {answer.studentAnswer || '(no answer)'}
                          </p>
                          {answer.gradingRubric ? (
                            <p className="mt-2 text-xs text-gray-500">Rubric: {answer.gradingRubric}</p>
                          ) : null}
                          {answer.aiFeedback ? (
                            <p className="mt-2 whitespace-pre-wrap text-xs text-gray-400">{answer.aiFeedback}</p>
                          ) : null}

                          <div className="mt-3 flex flex-wrap items-end gap-2">
                            <div className="w-28">
                              <label className="mb-1 block text-xs text-gray-400">Score (0–{answer.points})</label>
                              <input
                                type="number"
                                min={0}
                                max={answer.points}
                                value={scoreDraft[answer.questionId] ?? (answer.finalScore || 0)}
                                onChange={(event) =>
                                  setScoreDraft({ ...scoreDraft, [answer.questionId]: event.target.value })
                                }
                                className="w-full rounded-lg border border-brand-blue-lighter bg-brand-blue/60 px-3 py-2 text-sm text-white outline-none focus:border-brand-gold/60"
                              />
                            </div>
                            <div className="min-w-[12rem] flex-1">
                              <label className="mb-1 block text-xs text-gray-400">Reason (optional)</label>
                              <input
                                value={reasonDraft[answer.questionId] || ''}
                                onChange={(event) =>
                                  setReasonDraft({ ...reasonDraft, [answer.questionId]: event.target.value })
                                }
                                placeholder="Shared with the student"
                                className="w-full rounded-lg border border-brand-blue-lighter bg-brand-blue/60 px-3 py-2 text-sm text-white outline-none focus:border-brand-gold/60"
                              />
                            </div>
                            <button
                              type="button"
                              disabled={savingId === answer.questionId}
                              onClick={() => submitGrade(answer.questionId)}
                              className="btn-primary px-4 py-2 text-xs disabled:opacity-60"
                            >
                              {savingId === answer.questionId ? 'Saving…' : 'Save grade'}
                            </button>
                          </div>
                          <p className="mt-2 text-xs">
                            {answer.pending ? (
                              <span className="text-amber-300">Awaiting grading</span>
                            ) : (
                              <span className="text-emerald-300">
                                Graded {answer.gradedBy ? `by ${answer.gradedBy}` : ''} · {answer.finalScore}/{answer.points}
                              </span>
                            )}
                          </p>
                        </>
                      ) : (
                        <p className="mt-2 text-sm text-gray-300">
                          {answer.isCorrect ? '✓ Correct' : '✗ Incorrect'} · {answer.finalScore}/{answer.points}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      ) : null}
    </>
  );
}
