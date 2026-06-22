'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import StudentShell from '@/components/StudentShell';
import { getMyQuizzes } from '@/lib/api';

const STATUS_LABEL = {
  not_started: 'Not started',
  in_progress: 'In progress',
  awaiting_grading: 'Awaiting grading',
  passed: 'Passed',
  failed: 'Not passed'
};

// Course-linked quizzes deep-link into the player; standalone open the runner page.
const startHref = (quiz) =>
  quiz.kind === 'course'
    ? `/learn/${quiz.courseId}?section=${quiz.sectionId}&start=1`
    : `/quizzes/${quiz.quizId}?start=1`;

const viewHref = (quiz) =>
  quiz.kind === 'course'
    ? `/learn/${quiz.courseId}?section=${quiz.sectionId}&view=1`
    : `/quizzes/${quiz.quizId}?view=1`;

function DurationPill({ timeLimit }) {
  return (
    <span className="site-quiz-card-pill">
      {timeLimit ? `⏱ ${timeLimit} min` : '∞ No time limit'}
    </span>
  );
}

function QuizCard({ quiz }) {
  const [now] = useState(() => Date.now());
  const cooldownActive = quiz.cooldownUntil && new Date(quiz.cooldownUntil).getTime() > now;
  const canRetake =
    !cooldownActive && quiz.attemptsRemaining !== 0 && quiz.status !== 'awaiting_grading';
  const submitted = quiz.status === 'passed' || quiz.status === 'failed' || quiz.status === 'awaiting_grading';

  const primary =
    quiz.status === 'in_progress'
      ? { label: 'Resume quiz', href: startHref(quiz) }
      : submitted
        ? { label: 'View quiz submission', href: viewHref(quiz) }
        : { label: 'Start quiz', href: startHref(quiz) };

  return (
    <article className="site-quiz-card" data-status={quiz.status}>
      <div className="site-quiz-card-top">
        <span className={`site-quiz-status-badge is-${quiz.status}`}>{STATUS_LABEL[quiz.status]}</span>
        <DurationPill timeLimit={quiz.timeLimit} />
      </div>

      <h3 className="site-quiz-card-title">{quiz.name}</h3>
      <p className="site-quiz-card-context">
        {quiz.kind === 'course' ? (
          <>
            <span aria-hidden="true">📘</span> {quiz.courseTitle}
          </>
        ) : (
          <>
            <span aria-hidden="true">✦</span> Standalone quiz
          </>
        )}
      </p>

      <div className="site-quiz-card-meta">
        <span>{quiz.questionCount} question{quiz.questionCount === 1 ? '' : 's'}</span>
        <span>Pass {quiz.passPercentage}%</span>
        {quiz.bestScore !== null && quiz.bestScore !== undefined ? (
          <span>Best {quiz.bestScore}%</span>
        ) : null}
      </div>

      {quiz.locked ? (
        <div className="site-quiz-card-actions">
          <button type="button" className="site-button site-button-secondary" disabled>
            🔒 Locked
          </button>
          {quiz.lockReason ? <span className="site-help">{quiz.lockReason}</span> : null}
        </div>
      ) : (
        <div className="site-quiz-card-actions">
          <Link href={primary.href} className="site-button site-button-primary">
            {primary.label}
          </Link>
          {submitted && canRetake ? (
            <Link href={startHref(quiz)} className="site-button site-button-secondary">
              Retake
            </Link>
          ) : null}
          {submitted && cooldownActive ? (
            <span className="site-help">
              Retry after {new Date(quiz.cooldownUntil).toLocaleString()}
            </span>
          ) : null}
        </div>
      )}
    </article>
  );
}

function QuizGroup({ title, items }) {
  if (items.length === 0) return null;
  return (
    <section className="site-quiz-group">
      <h2 className="site-quiz-group-title">
        {title} <span>{items.length}</span>
      </h2>
      <div className="site-quizzes-grid">
        {items.map((quiz) => (
          <QuizCard key={`${quiz.quizId}-${quiz.sectionId || 'standalone'}`} quiz={quiz} />
        ))}
      </div>
    </section>
  );
}

function MyQuizzes({ tenant, token }) {
  const [quizzes, setQuizzes] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    getMyQuizzes(tenant, token)
      .then((data) => active && setQuizzes(data))
      .catch((e) => active && setError(e.message));
    return () => {
      active = false;
    };
  }, [tenant, token]);

  if (error) return <main className="site-learn"><p className="site-buybox-error">{error}</p></main>;
  if (!quizzes) return <main className="site-learn"><div className="site-skeleton" /></main>;

  const toDo = quizzes.filter((q) => q.status === 'not_started' || q.status === 'in_progress');
  const awaiting = quizzes.filter((q) => q.status === 'awaiting_grading');
  const done = quizzes.filter((q) => q.status === 'passed' || q.status === 'failed');

  return (
    <main className="site-learn">
      <div className="site-learn-head">
        <h1>My quizzes</h1>
        <p className="site-progress-label">
          Quizzes from your courses and standalone practice quizzes.
        </p>
      </div>

      {quizzes.length === 0 ? (
        <div className="site-cart-empty">
          <h3>No quizzes yet</h3>
          <p>Quizzes from your enrolled courses and available practice quizzes will appear here.</p>
          <Link href="/courses" className="site-button site-button-primary">Browse courses</Link>
        </div>
      ) : (
        <>
          <QuizGroup title="To do" items={toDo} />
          <QuizGroup title="Awaiting grading" items={awaiting} />
          <QuizGroup title="Completed" items={done} />
        </>
      )}
    </main>
  );
}

export default function QuizzesPage() {
  return <StudentShell>{(ctx) => <MyQuizzes {...ctx} />}</StudentShell>;
}
