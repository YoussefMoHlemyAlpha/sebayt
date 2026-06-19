'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  getCourseForLearning,
  updateSectionProgress,
  startQuiz,
  submitQuiz
} from '@/lib/api';
import { assetUrl } from '@/lib/theme';
import { renewHref } from '@/lib/format';
import ExtensionRequest from '@/components/ExtensionRequest';

function QuizRunner({ tenant, token, courseId, section, onCompleted }) {
  const [phase, setPhase] = useState('idle'); // idle | answering | result
  const [attempt, setAttempt] = useState(null);
  const [answers, setAnswers] = useState({});
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const begin = async () => {
    setBusy(true);
    setError('');
    try {
      const data = await startQuiz(tenant, token, courseId, section.id);
      setAttempt(data);
      setAnswers({});
      setPhase('answering');
    } catch (e) {
      setError(e.message || 'Could not start the quiz');
    } finally {
      setBusy(false);
    }
  };

  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      const payload = {
        submissionId: attempt.submissionId,
        answers: Object.entries(answers).map(([question_id, answer]) => ({ question_id, answer }))
      };
      const data = await submitQuiz(tenant, token, courseId, section.id, payload);
      setResult(data);
      setPhase('result');
      onCompleted();
    } catch (e) {
      setError(e.message || 'Could not submit the quiz');
    } finally {
      setBusy(false);
    }
  };

  if (phase === 'result' && result) {
    return (
      <div>
        <div className="site-quiz-result">
          <div className="site-quiz-score">{result.scorePercent}%</div>
          <p className="site-progress-label">
            {result.passed ? '✓ Passed' : 'Not passed yet — you can review and retry.'}
            {result.pendingManualGrading ? ' · Essay answers await grading.' : ''}
          </p>
        </div>
        <h3>Performance by learning outcome</h3>
        {(result.outcomeBreakdown || []).map((row) => (
          <div key={row.learningOutcome} className="site-outcome-row" data-review={row.needsReview}>
            <span>{row.learningOutcome}</span>
            <strong>
              {row.earned}/{row.possible}{row.needsReview ? ' · review' : ''}
            </strong>
          </div>
        ))}
        <div className="site-player-actions">
          {!result.passed ? (
            <button type="button" className="site-button site-button-primary" onClick={begin} disabled={busy}>
              Try again
            </button>
          ) : null}
        </div>
      </div>
    );
  }

  if (phase === 'answering' && attempt) {
    return (
      <div>
        {error ? <p className="site-form-error">{error}</p> : null}
        {attempt.questions.map((q, i) => (
          <div key={q.id} className="site-quiz-q">
            <h3>{i + 1}. {q.questionText} <span className="site-badge-pill">{q.points} pts</span></h3>
            {q.questionImage ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={assetUrl(q.questionImage)} alt="" style={{ maxWidth: '100%', borderRadius: '0.5rem', marginBottom: '0.7rem' }} />
            ) : null}
            {q.questionType === 'MCQ' ? (
              (q.options || []).map((opt, idx) => (
                <label key={idx} className="site-quiz-option">
                  <input
                    type="radio"
                    name={q.id}
                    checked={answers[q.id] === idx}
                    onChange={() => setAnswers((prev) => ({ ...prev, [q.id]: idx }))}
                  />
                  {opt}
                </label>
              ))
            ) : (
              <>
                <textarea
                  className="site-textarea"
                  placeholder="Type your answer…"
                  value={answers[q.id] || ''}
                  onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                />
                <p className="site-help">Essay answers are reviewed by your instructor.</p>
              </>
            )}
          </div>
        ))}
        <div className="site-player-actions">
          <button type="button" className="site-button site-button-primary" onClick={submit} disabled={busy}>
            {busy ? 'Submitting…' : 'Submit quiz'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div>
      {error ? <p className="site-form-error">{error}</p> : null}
      <p className="site-progress-label">
        {section.resource ? `${section.resource.questionCount} question(s)` : 'Quiz'}
        {section.resource && section.resource.passPercentage
          ? ` · pass mark ${section.resource.passPercentage}%`
          : ''}
      </p>
      <div className="site-player-actions">
        <button type="button" className="site-button site-button-primary" onClick={begin} disabled={busy}>
          {section.status === 'completed' ? 'Retake quiz' : 'Start quiz'}
        </button>
      </div>
    </div>
  );
}

function SectionContent({ tenant, token, courseId, section, reload }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const markComplete = async (percent = 100) => {
    setBusy(true);
    setError('');
    try {
      await updateSectionProgress(tenant, token, courseId, section.id, { percent });
      await reload();
    } catch (e) {
      setError(e.message || 'Could not save progress');
    } finally {
      setBusy(false);
    }
  };

  if (!section.resource) {
    return <p className="site-progress-label">This section has no content yet.</p>;
  }

  if (section.type === 'Video') {
    return (
      <div>
        {error ? <p className="site-form-error">{error}</p> : null}
        <video className="site-video" controls src={assetUrl(section.resource.url)} onEnded={() => markComplete(100)} />
        <div className="site-player-actions">
          <button
            type="button"
            className="site-button site-button-primary"
            onClick={() => markComplete(100)}
            disabled={busy || section.status === 'completed'}
          >
            {section.status === 'completed' ? '✓ Completed' : busy ? 'Saving…' : 'Mark as complete'}
          </button>
        </div>
      </div>
    );
  }

  if (section.type === 'Content') {
    return (
      <div>
        {error ? <p className="site-form-error">{error}</p> : null}
        <iframe className="site-doc-frame" src={assetUrl(section.resource.url)} title={section.title} />
        <div className="site-player-actions">
          <a className="site-button site-button-secondary" href={assetUrl(section.resource.url)} target="_blank" rel="noreferrer">
            Open in new tab
          </a>
          <button
            type="button"
            className="site-button site-button-primary"
            onClick={() => markComplete(100)}
            disabled={busy || section.status === 'completed'}
          >
            {section.status === 'completed' ? '✓ Completed' : busy ? 'Saving…' : 'Mark as complete'}
          </button>
        </div>
      </div>
    );
  }

  if (section.type === 'Quiz') {
    return (
      <QuizRunner
        tenant={tenant}
        token={token}
        courseId={courseId}
        section={section}
        onCompleted={reload}
      />
    );
  }

  return null;
}

export default function CoursePlayer({ tenant, token, courseId }) {
  const [course, setCourse] = useState(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    try {
      const data = await getCourseForLearning(tenant, token, courseId);
      setCourse(data);
    } catch (e) {
      setError(e.message || 'Failed to load course');
    }
  }, [tenant, token, courseId]);

  useEffect(() => {
    reload();
  }, [reload]);

  if (error) {
    return (
      <main className="site-learn">
        <p className="site-form-error">{error}</p>
        <Link className="site-button site-button-secondary" href="/learn">← Back to my learning</Link>
      </main>
    );
  }

  if (!course) {
    return <main className="site-learn"><p className="site-progress-label">Loading…</p></main>;
  }

  // Decision 20 — the whole course is gated until its prerequisites are completed.
  const prereqLock = course.prerequisiteLock;
  if (prereqLock && prereqLock.locked) {
    return (
      <main className="site-learn">
        <div className="site-learn-head">
          <Link href="/learn" className="site-auth-back">← My learning</Link>
          <h1>{course.title}</h1>
        </div>
        <div className="site-diff-block" role="status">
          <strong>🔒 Complete the prerequisite course{prereqLock.lockedBy.length > 1 ? 's' : ''} to unlock this course.</strong>
          <p className="site-progress-label">
            You already have access — finish the course{prereqLock.lockedBy.length > 1 ? 's' : ''} below first.
          </p>
          <div className="site-buybox-actions">
            {prereqLock.lockedBy.map((req) => (
              <Link
                key={req.courseId}
                href={`/learn/${encodeURIComponent(req.courseId)}`}
                className="site-button site-button-primary"
              >
                Go to “{req.title}”
              </Link>
            ))}
          </div>
        </div>
      </main>
    );
  }

  const active = course.sections[activeIndex];
  const expired = course.accessState === 'expired';

  return (
    <main className="site-learn">
      <div className="site-learn-head">
        <Link href="/learn" className="site-auth-back">← My learning</Link>
        <h1>{course.title}</h1>
        <div className="site-progress" style={{ maxWidth: '22rem' }}>
          <i style={{ width: `${course.percentComplete}%` }} />
        </div>
        <div className="site-progress-label">
          {course.completed ? '✓ Course complete' : `${course.percentComplete}% complete`}
          {course.completed && course.hasCertificate ? (
            <>
              {' · '}
              <Link href="/certificates" style={{ color: 'var(--site-primary)', fontWeight: 700 }}>
                View certificate
              </Link>
            </>
          ) : null}
        </div>
      </div>

      {expired ? (
        <div className="site-diff-block" role="status">
          <strong>Your access has expired — your progress is saved.</strong>
          <p className="site-progress-label">Renew to unlock the content and pick up where you left off.</p>
          <div className="site-buybox-actions">
            <Link
              href={renewHref({ via: course.renew && course.renew.via, courseId, assetId: course.renew && course.renew.assetId })}
              className="site-button site-button-primary"
            >
              Renew to continue
            </Link>
            <ExtensionRequest
              tenant={tenant}
              token={token}
              enrollmentId={course.renew && course.renew.enrollmentId}
            />
          </div>
        </div>
      ) : null}

      <div className="site-player">
        <aside className="site-player-aside">
          <h2>Course content</h2>
          {course.sections.map((section) => (
            <button
              key={section.id}
              type="button"
              className="site-section-item"
              aria-current={section.index === activeIndex}
              disabled={section.locked}
              onClick={() => setActiveIndex(section.index)}
            >
              <span className="site-section-badge" data-state={section.status}>
                {section.status === 'completed' ? '✓' : section.locked ? '🔒' : section.index + 1}
              </span>
              <span>
                {section.title}
                <span className="site-section-meta">
                  {section.type}{section.locked ? ' · locked' : ''}
                </span>
              </span>
            </button>
          ))}
        </aside>

        <section className="site-player-main">
          {active ? (
            active.locked ? (
              <p className="site-progress-label">
                This section is locked. Complete its prerequisites to unlock it.
              </p>
            ) : (
              <>
                <h1>{active.title}</h1>
                <SectionContent
                  tenant={tenant}
                  token={token}
                  courseId={courseId}
                  section={active}
                  reload={reload}
                />
              </>
            )
          ) : (
            <p className="site-progress-label">This course has no sections yet.</p>
          )}
        </section>
      </div>
    </main>
  );
}
