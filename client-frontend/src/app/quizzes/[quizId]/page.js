'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import StudentShell from '@/components/StudentShell';
import QuizRunner from '@/components/QuizRunner';
import {
  getMyQuizzes,
  startStandaloneQuiz,
  submitStandaloneQuiz,
  getQuizResult
} from '@/lib/api';

function StandaloneQuiz({ tenant, token }) {
  const { quizId } = useParams();
  const searchParams = useSearchParams();
  const autoStart = searchParams.get('start') === '1';
  const viewMode = searchParams.get('view') === '1';

  const [quiz, setQuiz] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    getMyQuizzes(tenant, token)
      .then((list) => {
        if (!active) return;
        const match = list.find((q) => q.quizId === quizId && q.kind === 'standalone');
        if (!match) {
          setError('This quiz is not available.');
          return;
        }
        setQuiz(match);
      })
      .catch((e) => active && setError(e.message));
    return () => {
      active = false;
    };
  }, [tenant, token, quizId]);

  if (error) {
    return (
      <main className="site-learn">
        <p className="site-buybox-error">{error}</p>
        <Link className="site-button site-button-secondary" href="/quizzes">← Back to my quizzes</Link>
      </main>
    );
  }
  if (!quiz) return <main className="site-learn"><div className="site-skeleton" /></main>;

  return (
    <main className="site-learn">
      <div className="site-learn-head">
        <Link href="/quizzes" className="site-auth-back">← My quizzes</Link>
        <h1>{quiz.name}</h1>
        <p className="site-progress-label">
          Standalone quiz · {quiz.timeLimit ? `${quiz.timeLimit} min` : 'no time limit'}
        </p>
      </div>

      <section className="site-player-main">
        <QuizRunner
          meta={{
            questionCount: quiz.questionCount,
            passPercentage: quiz.passPercentage,
            timeLimit: quiz.timeLimit,
            maxAttempts: quiz.attemptsRemaining === null ? null : undefined,
            scoringMode: quiz.scoringMode,
            attemptsRemaining: quiz.attemptsRemaining,
            cooldownUntil: quiz.cooldownUntil,
            bestScore: quiz.bestScore,
            lastScore: quiz.lastScore,
            completed: quiz.status === 'passed' || quiz.status === 'failed'
          }}
          startAttempt={() => startStandaloneQuiz(tenant, token, quizId)}
          submitAttempt={(payload) => submitStandaloneQuiz(tenant, token, quizId, payload)}
          loadResult={(submissionId) => getQuizResult(tenant, token, submissionId)}
          initialMode={viewMode ? 'view' : 'idle'}
          autoStart={autoStart}
          latestSubmissionId={quiz.latestSubmissionId || null}
        />
      </section>
    </main>
  );
}

export default function StandaloneQuizPage() {
  return <StudentShell>{(ctx) => <StandaloneQuiz {...ctx} />}</StudentShell>;
}
