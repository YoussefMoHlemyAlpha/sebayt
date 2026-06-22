'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  getCourseForLearning,
  getSectionContentUrl,
  updateSectionProgress,
  startQuiz,
  submitQuiz,
  getQuizResult
} from '@/lib/api';
import { assetUrl } from '@/lib/theme';
import { renewHref } from '@/lib/format';
import ExtensionRequest from '@/components/ExtensionRequest';
import QuizRunner from '@/components/QuizRunner';

function SectionContent({ tenant, token, courseId, section, reload, quizMode }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const lastSavedPercent = useRef(section.percent || 0);
  // Decision 44 — the resource URL is a short-lived signed link. Keep it in
  // state so we can transparently refetch a fresh one if it expires mid-session.
  // This component is remounted per section (key={section.id}), so the initial
  // value stays in sync with the active section without a reset effect.
  const [srcUrl, setSrcUrl] = useState(section.resource ? section.resource.url : '');

  // Refetch a fresh signed URL when the media element fails to load (expired link).
  const refreshUrl = useCallback(async () => {
    try {
      const data = await getSectionContentUrl(tenant, token, courseId, section.id);
      setSrcUrl(data.url);
    } catch {
      setError('Your session expired — please reload the page.');
    }
  }, [tenant, token, courseId, section.id]);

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

  const saveVideoProgress = async (video, force = false) => {
    if (!video.duration || !Number.isFinite(video.duration)) return;
    const percent = Math.min(100, Math.round((video.currentTime / video.duration) * 100));
    if (!force && percent < lastSavedPercent.current + 10) return;
    lastSavedPercent.current = Math.max(lastSavedPercent.current, percent);
    try {
      await updateSectionProgress(tenant, token, courseId, section.id, { percent });
    } catch {
      setError('Your latest watch progress could not be saved. Check your connection.');
    }
  };

  if (!section.resource) {
    return <p className="site-progress-label">This section has no content yet.</p>;
  }

  if (section.type === 'Video') {
    return (
      <div>
        {error ? <p className="site-form-error">{error}</p> : null}
        <video
          key={srcUrl}
          className="site-video"
          controls
          src={assetUrl(srcUrl)}
          onError={refreshUrl}
          onTimeUpdate={(event) => saveVideoProgress(event.currentTarget)}
          onPause={(event) => saveVideoProgress(event.currentTarget, true)}
          onEnded={() => markComplete(100)}
        />
        <p className="site-help">
          Progress saves as you watch. The lesson completes when the video reaches the end.
        </p>
        {busy ? <p className="site-progress-label" role="status">Saving completion…</p> : null}
      </div>
    );
  }

  if (section.type === 'Content') {
    return (
      <div>
        {error ? <p className="site-form-error">{error}</p> : null}
        <iframe
          key={srcUrl}
          className="site-doc-frame"
          src={assetUrl(srcUrl)}
          title={section.title}
          onError={refreshUrl}
        />
        <div className="site-player-actions">
          <a className="site-button site-button-secondary" href={assetUrl(srcUrl)} target="_blank" rel="noreferrer">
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
    const res = section.resource || {};
    return (
      <QuizRunner
        meta={{
          questionCount: res.questionCount,
          passPercentage: res.passPercentage,
          timeLimit: res.timeLimit,
          maxAttempts: res.maxAttempts,
          scoringMode: res.scoringMode,
          attemptsRemaining: res.attemptsRemaining,
          cooldownUntil: res.cooldownUntil,
          bestScore: res.bestScore,
          lastScore: res.lastScore,
          completed: section.status === 'completed'
        }}
        startAttempt={() => startQuiz(tenant, token, courseId, section.id)}
        submitAttempt={(payload) => submitQuiz(tenant, token, courseId, section.id, payload)}
        loadResult={(submissionId) => getQuizResult(tenant, token, submissionId)}
        onCompleted={reload}
        initialMode={quizMode === 'view' ? 'view' : 'idle'}
        autoStart={quizMode === 'start'}
        latestSubmissionId={res.latestSubmissionId || null}
      />
    );
  }

  return null;
}

export default function CoursePlayer({ tenant, token, courseId, embedded = false, onCourseLoaded }) {
  const [course, setCourse] = useState(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [error, setError] = useState('');
  const [curriculumOpen, setCurriculumOpen] = useState(false);

  // Deep-link support (e.g. from the Quizzes page): ?section=<id>&start=1|&view=1
  const searchParams = useSearchParams();
  const deepLinkSectionId = searchParams.get('section');
  const deepLinkStart = searchParams.get('start') === '1';
  const deepLinkView = searchParams.get('view') === '1';
  const deepLinkAppliedRef = useRef(false);

  // When the player is embedded in the course page (CourseLearnView), the page
  // supplies the page landmark + hero, so we render a <div> without the internal
  // head/back-link and let the hero stay the single source of progress/title.
  const Tag = embedded ? 'div' : 'main';
  const wrapClass = embedded ? 'site-learn site-learn-embed' : 'site-learn';

  const reload = useCallback(async () => {
    try {
      const data = await getCourseForLearning(tenant, token, courseId);
      setCourse(data);
      if (onCourseLoaded) onCourseLoaded(data);
      setActiveIndex((current) => {
        // Honor a deep-linked section once (Quizzes page → a specific quiz).
        if (!deepLinkAppliedRef.current && deepLinkSectionId) {
          const target = data.sections.find((s) => s.id === deepLinkSectionId && !s.locked);
          if (target) {
            deepLinkAppliedRef.current = true;
            return target.index;
          }
        }
        const saved = Number(window.localStorage.getItem(`sebayt_last_section_${courseId}`));
        if (
          Number.isInteger(saved) &&
          data.sections[saved] &&
          !data.sections[saved].locked
        ) {
          return saved;
        }
        if (data.sections[current] && !data.sections[current].locked) {
          return current;
        }
        const next = data.sections.find((section) => !section.locked && section.status !== 'completed');
        return next ? next.index : 0;
      });
    } catch (e) {
      setError(e.message || 'Failed to load course');
    }
  }, [tenant, token, courseId, onCourseLoaded, deepLinkSectionId]);

  useEffect(() => {
    const timer = window.setTimeout(reload, 0);
    return () => window.clearTimeout(timer);
  }, [reload]);

  if (error) {
    return (
      <Tag className={wrapClass}>
        <p className="site-form-error">{error}</p>
        <Link className="site-button site-button-secondary" href="/learn">← Back to my learning</Link>
      </Tag>
    );
  }

  if (!course) {
    return <Tag className={wrapClass}><p className="site-progress-label">Loading…</p></Tag>;
  }

  // Decision 20 — the whole course is gated until its prerequisites are completed.
  const prereqLock = course.prerequisiteLock;
  if (prereqLock && prereqLock.locked) {
    return (
      <Tag className={wrapClass}>
        {!embedded ? (
          <div className="site-learn-head">
            <Link href="/learn" className="site-auth-back">← My learning</Link>
            <h1>{course.title}</h1>
          </div>
        ) : null}
        <div className="site-diff-block" role="status">
          <strong>🔒 Complete the prerequisite course{prereqLock.lockedBy.length > 1 ? 's' : ''} to unlock this course.</strong>
          <p className="site-progress-label">
            You already have access — finish the course{prereqLock.lockedBy.length > 1 ? 's' : ''} below first.
          </p>
          <div className="site-buybox-actions">
            {prereqLock.lockedBy.map((req) => (
              <Link
                key={req.courseId}
                href={`/courses/${encodeURIComponent(req.courseId)}`}
                className="site-button site-button-primary"
              >
                Go to “{req.title}”
              </Link>
            ))}
          </div>
        </div>
      </Tag>
    );
  }

  const active = course.sections[activeIndex];
  const expired = course.accessState === 'expired';
  const previousSection = [...course.sections]
    .slice(0, activeIndex)
    .reverse()
    .find((section) => !section.locked);
  const nextSection = course.sections
    .slice(activeIndex + 1)
    .find((section) => !section.locked);
  const selectSection = (index) => {
    setActiveIndex(index);
    window.localStorage.setItem(`sebayt_last_section_${courseId}`, String(index));
  };

  return (
    <Tag className={wrapClass}>
      {!embedded ? (
        <div className="site-learn-head">
          <Link href="/learn" className="site-auth-back">← My learning</Link>
          <h1>{course.title}</h1>
          <div
            className="site-progress"
            style={{ maxWidth: '22rem' }}
            role="progressbar"
            aria-label={`${course.title} progress`}
            aria-valuemin="0"
            aria-valuemax="100"
            aria-valuenow={course.percentComplete}
          >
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
      ) : null}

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
        <button
          type="button"
          className="site-curriculum-toggle site-button site-button-secondary"
          aria-expanded={curriculumOpen}
          aria-controls="course-curriculum"
          onClick={() => setCurriculumOpen((value) => !value)}
        >
          {curriculumOpen ? 'Hide course content' : 'Show course content'}
        </button>
        <aside
          id="course-curriculum"
          className={curriculumOpen ? 'site-player-aside is-open' : 'site-player-aside'}
        >
          <div className="site-player-aside-head">
            <h2>Course content</h2>
            <button
              type="button"
              className="site-curriculum-close"
              aria-label="Close course content"
              onClick={() => setCurriculumOpen(false)}
            >
              ×
            </button>
          </div>
          {course.sections.map((section) => (
            <button
              key={section.id}
              type="button"
              className="site-section-item"
              aria-current={section.index === activeIndex}
              disabled={section.locked}
              onClick={() => {
                selectSection(section.index);
                setCurriculumOpen(false);
              }}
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
                <p className="site-player-position">
                  Lesson {activeIndex + 1} of {course.sections.length}
                </p>
                <h1>{active.title}</h1>
                <SectionContent
                  key={active.id}
                  tenant={tenant}
                  token={token}
                  courseId={courseId}
                  section={active}
                  reload={reload}
                  quizMode={
                    active.id === deepLinkSectionId
                      ? deepLinkView
                        ? 'view'
                        : deepLinkStart
                          ? 'start'
                          : undefined
                      : undefined
                  }
                />
                <nav className="site-lesson-navigation" aria-label="Lesson navigation">
                  <button
                    type="button"
                    className="site-button site-button-secondary"
                    disabled={!previousSection}
                    onClick={() => previousSection && selectSection(previousSection.index)}
                  >
                    Previous lesson
                  </button>
                  <button
                    type="button"
                    className="site-button site-button-primary"
                    disabled={!nextSection}
                    onClick={() => nextSection && selectSection(nextSection.index)}
                  >
                    {nextSection ? 'Next lesson' : 'End of course'}
                  </button>
                </nav>
              </>
            )
          ) : (
            <p className="site-progress-label">This course has no sections yet.</p>
          )}
        </section>
      </div>
    </Tag>
  );
}
