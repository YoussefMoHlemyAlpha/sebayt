'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { assetUrl } from '@/lib/theme';

/**
 * Shared quiz-taking + result UI, used both inside the course player
 * (course-linked quizzes) and on the standalone quiz page. The host wires the
 * data layer via handlers so this component stays transport-agnostic:
 *   - startAttempt()            → attempt payload (questions without answers)
 *   - submitAttempt(payload)    → result payload
 *   - loadResult(submissionId)  → result payload (for view mode), optional
 * `meta` carries the idle-screen + attempt info (counts, attempts, scores, timer).
 */
export default function QuizRunner({
  meta = {},
  startAttempt,
  submitAttempt,
  loadResult,
  onCompleted,
  initialMode = 'idle',
  autoStart = false,
  latestSubmissionId = null
}) {
  const [phase, setPhase] = useState('idle'); // idle | answering | result
  const [attempt, setAttempt] = useState(null);
  const [answers, setAnswers] = useState({});
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [currentTime, setCurrentTime] = useState(() => Date.now());
  const [startedAt, setStartedAt] = useState(null);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const autoSubmitRef = useRef(false);
  const autoStartedRef = useRef(false);

  useEffect(() => {
    const interval = window.setInterval(() => setCurrentTime(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, []);

  const begin = async () => {
    setBusy(true);
    setError('');
    try {
      const data = await startAttempt();
      setAttempt(data);
      setAnswers({});
      // Use the server's Start-time so the timer is stable across refresh/resume.
      setStartedAt(data.startedAt ? new Date(data.startedAt).getTime() : Date.now());
      autoSubmitRef.current = false;
      setConfirmSubmit(false);
      setPhase('answering');
    } catch (e) {
      setError(e.message || 'Could not start the quiz');
    } finally {
      setBusy(false);
    }
  };

  const submit = useCallback(
    async (confirmed = false) => {
      const unanswered = (attempt?.questions || []).filter((question) => {
        const answer = answers[question.id];
        return answer === undefined || answer === null || String(answer).trim() === '';
      });
      if (unanswered.length > 0 && !confirmed) {
        setConfirmSubmit(true);
        return;
      }

      setBusy(true);
      setError('');
      setConfirmSubmit(false);
      try {
        const payload = {
          submissionId: attempt.submissionId,
          answers: Object.entries(answers).map(([question_id, answer]) => ({ question_id, answer }))
        };
        const data = await submitAttempt(payload);
        setResult(data);
        setPhase('result');
        if (onCompleted) onCompleted();
      } catch (e) {
        setError(e.message || 'Could not submit the quiz');
      } finally {
        setBusy(false);
      }
    },
    [attempt, answers, submitAttempt, onCompleted]
  );

  // Auto-start once when deep-linked with &start=1 (e.g. from the Quizzes page).
  useEffect(() => {
    if (autoStart && !autoStartedRef.current && phase === 'idle' && !busy && initialMode !== 'view') {
      autoStartedRef.current = true;
      begin();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStart, phase, busy, initialMode]);

  // View mode — load the latest submission's result on mount.
  useEffect(() => {
    if (initialMode !== 'view' || !latestSubmissionId || !loadResult) return;
    let active = true;
    loadResult(latestSubmissionId)
      .then((data) => {
        if (active) {
          setResult(data);
          setPhase('result');
        }
      })
      .catch((e) => active && setError(e.message || 'Could not load your submission'));
    return () => {
      active = false;
    };
  }, [initialMode, latestSubmissionId, loadResult]);

  const res = meta || {};
  const attemptsRemaining = res.attemptsRemaining; // null = unlimited
  const noAttemptsLeft =
    attemptsRemaining !== null && attemptsRemaining !== undefined && attemptsRemaining <= 0;
  const cooldownUntil = res.cooldownUntil ? new Date(res.cooldownUntil) : null;
  const cooldownActive = cooldownUntil && cooldownUntil.getTime() > currentTime;
  const canAttempt = !noAttemptsLeft && !cooldownActive;
  const elapsedSeconds = startedAt ? Math.max(0, Math.floor((currentTime - startedAt) / 1000)) : 0;
  const limitSeconds = attempt?.timeLimit ? attempt.timeLimit * 60 : null;
  const remainingSeconds = limitSeconds === null ? null : Math.max(0, limitSeconds - elapsedSeconds);
  const formatTime = (seconds) =>
    `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;

  // Auto-submit once the time limit is reached (primary enforcement path).
  useEffect(() => {
    if (phase === 'answering' && remainingSeconds === 0 && !autoSubmitRef.current && !busy) {
      autoSubmitRef.current = true;
      submit(true);
    }
  }, [phase, remainingSeconds, busy, submit]);

  const attemptsLine = () => {
    const parts = [];
    if (res.maxAttempts === null || res.maxAttempts === undefined) {
      parts.push('Unlimited attempts');
    } else {
      parts.push(`${attemptsRemaining ?? res.maxAttempts} of ${res.maxAttempts} attempts left`);
    }
    if (res.scoringMode) {
      parts.push(res.scoringMode === 'last' ? 'last attempt counts' : 'best score counts');
    }
    return parts.join(' · ');
  };

  if (phase === 'result' && result) {
    return (
      <div>
        <div className="site-quiz-result">
          <div className="site-quiz-score">{result.scorePercent}%</div>
          <p className="site-progress-label">
            {result.gradingPending
              ? 'Submitted — essay answers are awaiting grading.'
              : result.passed
                ? '✓ Passed'
                : 'Not passed yet — you can review and retry.'}
          </p>
          {result.lateSubmission ? (
            <p className="site-progress-label">Submitted after the time limit.</p>
          ) : null}
          {res.bestScore !== null && res.bestScore !== undefined ? (
            <p className="site-progress-label">
              Best {res.bestScore}% · last {res.lastScore}% (
              {res.scoringMode === 'last' ? 'last counts' : 'best counts'})
            </p>
          ) : null}
        </div>

        <h3>Performance by learning outcome</h3>
        {(result.outcomeBreakdown || []).map((row) => (
          <div key={row.learningOutcome} className="site-outcome-row" data-review={row.needsReview}>
            <span>{row.learningOutcome}</span>
            <strong>
              {row.earned}/{row.possible}
              {row.needsReview ? ' · review' : ''}
            </strong>
          </div>
        ))}

        {(result.essays || []).length ? (
          <>
            <h3>Essay feedback</h3>
            {result.essays.map((essay) => (
              <div key={essay.questionId} className="site-essay-feedback">
                {essay.pending ? (
                  <span className="site-badge-pill">Awaiting grading</span>
                ) : (
                  <>
                    <strong>{essay.score}% awarded</strong>
                    {essay.feedback ? <p className="site-progress-label">{essay.feedback}</p> : null}
                  </>
                )}
              </div>
            ))}
            <p className="site-help">Scores may be reviewed by an instructor.</p>
          </>
        ) : null}

        <div className="site-player-actions">
          {canAttempt ? (
            <button type="button" className="site-button site-button-primary" onClick={begin} disabled={busy}>
              {result.passed ? 'Retake quiz' : 'Try again'}
            </button>
          ) : null}
          {!result.passed && noAttemptsLeft ? (
            <p className="site-progress-label">No attempts remaining.</p>
          ) : null}
          {!result.passed && cooldownActive ? (
            <p className="site-progress-label">You can retry after {cooldownUntil.toLocaleString()}.</p>
          ) : null}
        </div>
      </div>
    );
  }

  if (phase === 'answering' && attempt) {
    const answeredCount = attempt.questions.filter((question) => {
      const answer = answers[question.id];
      return answer !== undefined && answer !== null && String(answer).trim() !== '';
    }).length;
    const unansweredCount = attempt.questions.length - answeredCount;

    return (
      <div>
        <div className="site-quiz-attempt-head">
          <div>
            <strong>{attempt.name || 'Quiz attempt'}</strong>
            <span>
              {answeredCount} of {attempt.questions.length} answered
            </span>
          </div>
          {remainingSeconds !== null ? (
            <div className="site-quiz-timer" role="timer" aria-live="polite">
              <span>Time remaining</span>
              <strong>{formatTime(remainingSeconds)}</strong>
            </div>
          ) : null}
        </div>
        {error ? <p className="site-form-error" role="alert">{error}</p> : null}
        {attempt.questions.map((q, i) => (
          <fieldset key={q.id} className="site-quiz-q">
            <legend>
              {i + 1}. {q.questionText} <span className="site-badge-pill">{q.points} pts</span>
            </legend>
            {q.questionImage ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img className="site-quiz-image" src={assetUrl(q.questionImage)} alt="" />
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
                  aria-label={`Answer for question ${i + 1}`}
                  value={answers[q.id] || ''}
                  onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                />
                <p className="site-help">Essay answers are reviewed by your instructor.</p>
              </>
            )}
          </fieldset>
        ))}
        {confirmSubmit ? (
          <div className="site-confirm-panel" role="alert">
            <strong>
              {unansweredCount} unanswered question{unansweredCount === 1 ? '' : 's'}
            </strong>
            <p>You can return to the quiz, or submit now with those answers left blank.</p>
            <div className="site-player-actions">
              <button
                type="button"
                className="site-button site-button-secondary"
                onClick={() => setConfirmSubmit(false)}
              >
                Review answers
              </button>
              <button
                type="button"
                className="site-button site-button-primary"
                onClick={() => submit(true)}
                disabled={busy}
              >
                Submit anyway
              </button>
            </div>
          </div>
        ) : null}
        <div className="site-player-actions">
          <button
            type="button"
            className="site-button site-button-primary"
            onClick={() => submit(false)}
            disabled={busy}
          >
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
        {res.questionCount ? `${res.questionCount} question(s)` : 'Quiz'}
        {res.passPercentage ? ` · pass mark ${res.passPercentage}%` : ''}
        {res.timeLimit ? ` · ${res.timeLimit} min` : ' · no time limit'}
      </p>
      <p className="site-progress-label">{attemptsLine()}</p>
      {res.bestScore !== null && res.bestScore !== undefined ? (
        <p className="site-progress-label">
          Best {res.bestScore}% · last {res.lastScore}%
        </p>
      ) : null}
      {cooldownActive ? (
        <p className="site-progress-label">
          Cooling down — you can retry after {cooldownUntil.toLocaleString()}.
        </p>
      ) : null}
      <div className="site-player-actions">
        <button
          type="button"
          className="site-button site-button-primary"
          onClick={begin}
          disabled={busy || !canAttempt}
        >
          {res.completed ? 'Retake quiz' : 'Start quiz'}
        </button>
        {latestSubmissionId && loadResult ? (
          <button
            type="button"
            className="site-button site-button-secondary"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setError('');
              try {
                const data = await loadResult(latestSubmissionId);
                setResult(data);
                setPhase('result');
              } catch (e) {
                setError(e.message || 'Could not load your submission');
              } finally {
                setBusy(false);
              }
            }}
          >
            View last submission
          </button>
        ) : null}
        {noAttemptsLeft ? <p className="site-progress-label">No attempts remaining.</p> : null}
      </div>
    </div>
  );
}
