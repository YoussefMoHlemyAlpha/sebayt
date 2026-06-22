'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useDashboard } from '../../../DashboardContext';
import QuizEditor from '@/components/dashboard/QuizEditor';
import { canManagePermission } from '@/components/dashboard/formStyles';
import { getLearningOutcomes, getQuestions, getQuiz, getQuizUsage, updateQuiz } from '@/lib/api';

export default function EditQuizPage() {
  const router = useRouter();
  const params = useParams();
  const quizId = params.id;
  const { currentLms } = useDashboard();
  const lmsId = currentLms ? currentLms.id : null;
  const canManage = canManagePermission(currentLms, 'manage_assessments');

  const [quiz, setQuiz] = useState(null);
  const [bankQuestions, setBankQuestions] = useState([]);
  const [outcomes, setOutcomes] = useState([]);
  const [usage, setUsage] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    if (!lmsId || !quizId) {
      return;
    }
    setLoading(true);
    try {
      const [quizData, questions, outcomesData, usageData] = await Promise.all([
        getQuiz(lmsId, quizId),
        getQuestions(lmsId),
        getLearningOutcomes(),
        getQuizUsage(lmsId, quizId)
      ]);
      setQuiz(quizData);
      setBankQuestions(questions);
      setOutcomes(outcomesData);
      setUsage(usageData || []);
      setError('');
    } catch (loadError) {
      setError(loadError.message || 'Failed to load quiz');
    } finally {
      setLoading(false);
    }
  }, [lmsId, quizId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleUpdate = async (payload) => {
    await updateQuiz(quizId, { lmsId, ...payload });
    router.push('/dashboard/quizzes');
  };

  if (!currentLms) {
    return <p className="text-gray-400">Select an LMS to edit this quiz.</p>;
  }

  if (!canManage) {
    return (
      <div className="glass-panel rounded-2xl p-8 text-center">
        <h2 className="font-display text-2xl font-bold text-white">Edit quiz</h2>
        <p className="mt-2 text-gray-400">
          You need the <span className="text-brand-gold">Manage assessments</span> permission.
        </p>
      </div>
    );
  }

  return (
    <>
      <header className="border-b border-brand-blue-lighter/60 pb-6">
        <h1 className="font-display text-3xl font-extrabold text-white md:text-4xl">Edit quiz</h1>
        <p className="mt-2 text-gray-400">{quiz ? quiz.name : 'Update quiz settings and questions.'}</p>
      </header>

      {error ? (
        <p className="mt-6 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {error}
        </p>
      ) : null}

      {loading || !quiz ? (
        <p className="mt-8 text-sm text-gray-400">Loading quiz…</p>
      ) : (
        <QuizEditor
          lmsId={lmsId}
          initialQuiz={quiz}
          bankQuestions={bankQuestions}
          outcomes={outcomes}
          usage={usage}
          onSubmit={handleUpdate}
          cancelHref="/dashboard/quizzes"
        />
      )}
    </>
  );
}
