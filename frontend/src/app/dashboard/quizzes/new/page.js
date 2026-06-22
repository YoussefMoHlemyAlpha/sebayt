'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useDashboard } from '../../DashboardContext';
import QuizEditor from '@/components/dashboard/QuizEditor';
import { canManagePermission } from '@/components/dashboard/formStyles';
import { createQuiz, getLearningOutcomes, getQuestions } from '@/lib/api';

export default function NewQuizPage() {
  const router = useRouter();
  const { currentLms } = useDashboard();
  const lmsId = currentLms ? currentLms.id : null;
  const canManage = canManagePermission(currentLms, 'manage_assessments');

  const [bankQuestions, setBankQuestions] = useState([]);
  const [outcomes, setOutcomes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    if (!lmsId) {
      return;
    }
    setLoading(true);
    try {
      const [questions, outcomesData] = await Promise.all([
        getQuestions(lmsId),
        getLearningOutcomes()
      ]);
      setBankQuestions(questions);
      setOutcomes(outcomesData);
      setError('');
    } catch (loadError) {
      setError(loadError.message || 'Failed to load assessment data');
    } finally {
      setLoading(false);
    }
  }, [lmsId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreate = async (payload) => {
    await createQuiz({ lmsId, ...payload });
    router.push('/dashboard/quizzes');
  };

  if (!currentLms) {
    return <p className="text-gray-400">Select an LMS to create a quiz.</p>;
  }

  if (!canManage) {
    return (
      <div className="glass-panel rounded-2xl p-8 text-center">
        <h2 className="font-display text-2xl font-bold text-white">Create quiz</h2>
        <p className="mt-2 text-gray-400">
          You need the <span className="text-brand-gold">Manage assessments</span> permission.
        </p>
      </div>
    );
  }

  return (
    <>
      <header className="border-b border-brand-blue-lighter/60 pb-6">
        <h1 className="font-display text-3xl font-extrabold text-white md:text-4xl">Create quiz</h1>
        <p className="mt-2 text-gray-400">
          Assemble a quiz for {currentLms.name} — add new questions or import from the bank.
        </p>
      </header>

      {error ? (
        <p className="mt-6 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {error}
        </p>
      ) : null}

      {loading ? (
        <p className="mt-8 text-sm text-gray-400">Loading…</p>
      ) : (
        <QuizEditor
          lmsId={lmsId}
          bankQuestions={bankQuestions}
          outcomes={outcomes}
          onSubmit={handleCreate}
          cancelHref="/dashboard/quizzes"
        />
      )}
    </>
  );
}
