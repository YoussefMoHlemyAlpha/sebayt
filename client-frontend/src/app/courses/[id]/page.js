'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import SiteShell from '@/components/SiteShell';
import BuyBox from '@/components/BuyBox';
import CoursePlayer from '@/components/CoursePlayer';
import { getCourseDetail, requestExtension } from '@/lib/api';
import { assetUrl } from '@/lib/theme';
import { formatDuration, formatPublishedDate, truncate } from '@/lib/courseFormat';
import './course-reference.css';

const Icon = ({ name, size = 18 }) => {
  const paths = {
    arrow: <><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></>,
    book: <><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/><line x1="8" y1="7" x2="16" y2="7"/></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2"/><line x1="16" y1="3" x2="16" y2="7"/><line x1="8" y1="3" x2="8" y2="7"/><line x1="3" y1="11" x2="21" y2="11"/></>,
    certificate: <><circle cx="12" cy="8" r="5"/><path d="M8.5 12 7 22l5-3 5 3-1.5-10"/></>,
    check: <><circle cx="12" cy="12" r="9"/><polyline points="8 12 11 15 16 9"/></>,
    chevron: <polyline points="6 9 12 15 18 9"/>,
    clock: <><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 16 14"/></>,
    content: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="16" y2="17"/></>,
    download: <><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></>,
    lock: <><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></>,
    play: <polygon points="7 4 20 12 7 20 7 4"/>,
    quiz: <><circle cx="12" cy="12" r="9"/><polyline points="8 12 11 15 16 9"/></>,
    video: <><rect x="3" y="5" width="14" height="14" rx="2"/><path d="m17 10 4-2v8l-4-2z"/></>
  };

  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths[name]}
    </svg>
  );
};

const sectionIcon = (type) => (type === 'Video' ? 'video' : type === 'Quiz' ? 'quiz' : 'content');

const sectionMeta = (section) =>
  section.type === 'Video'
    ? formatDuration(section.durationSeconds, 'Video lesson')
    : section.type === 'Quiz'
      ? 'Assessment'
      : 'Reading material';

const accessLabel = (via) => {
  if (!via) return 'your enrollment';
  if (via === 'Platform') return 'Platform plan';
  if (via === 'Category') return 'Category plan';
  if (via === 'Bundle') return 'Bundle plan';
  return 'Course plan';
};

const formatAccessDate = (value) =>
  value
    ? new Date(value).toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
      })
    : '';

/* ------------------------------------------------------------------ *
 * Shared pieces
 * ------------------------------------------------------------------ */

function CourseFacts({ course }) {
  const typeCounts = course.sections.reduce((counts, section) => {
    counts[section.type] = (counts[section.type] || 0) + 1;
    return counts;
  }, {});

  return (
    <div className="site-cp-facts">
      <span><Icon name="book" size={16} /><strong>{course.sections.length}</strong> sections</span>
      {course.totalVideoDurationSeconds > 0 ? (
        <span><Icon name="clock" size={16} />{formatDuration(course.totalVideoDurationSeconds)}</span>
      ) : null}
      {Object.entries(typeCounts).map(([type, count]) => (
        <span key={type}><Icon name={sectionIcon(type)} size={16} />{count} {type.toLowerCase()}</span>
      ))}
      {course.hasCertificate ? <span><Icon name="certificate" size={16} />Certificate</span> : null}
    </div>
  );
}

function InstructorCard({ instructor }) {
  if (!instructor) return null;

  return (
    <section className="site-cp-card site-cp-instructor">
      <div className="site-cp-instructor-photo">
        {instructor.photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={assetUrl(instructor.photo)} alt={instructor.name} />
        ) : instructor.name.slice(0, 1)}
      </div>
      <div>
        <p className="site-eyebrow">Your instructor</p>
        <h3>{instructor.name}</h3>
        <p className="site-cp-instructor-bio">
          {truncate(instructor.description || 'View the instructor profile to learn more about their background and the courses they teach.', 320)}
        </p>
        <Link href={`/instructors/${instructor.id}`} className="site-cp-inline-link">
          View full profile <Icon name="arrow" size={16} />
        </Link>
      </div>
    </section>
  );
}

function ExtensionRequestPanel({ extension, tenant, token, onSubmitted }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submittedRequest, setSubmittedRequest] = useState(null);

  if (!extension?.enabled) return null;

  const pendingRequest = submittedRequest || extension.pendingRequest;
  const latestRequest = extension.latestRequest;
  const submit = async (event) => {
    event.preventDefault();
    const message = reason.trim();
    if (!message) {
      setError('Please explain why you need more time.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const request = await requestExtension(
        tenant,
        token,
        extension.enrollmentId,
        message
      );
      setSubmittedRequest(request);
      setOpen(false);
      setReason('');
      onSubmitted?.();
    } catch (submitError) {
      setError(submitError.message || 'Could not send your extension request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="site-cp-extension">
      <div className="site-cp-extension-head">
        <span className="site-cp-extension-icon"><Icon name="clock" size={18} /></span>
        <div>
          <strong>Need more time?</strong>
          <span>Access {extension.expired ? 'ended' : 'ends'} {formatAccessDate(extension.expiresAt)}</span>
        </div>
      </div>

      {pendingRequest ? (
        <div className="site-cp-extension-status">
          <strong>Request sent</strong>
          <span>Your LMS admin will approve or decline it. You’ll be notified when they respond.</span>
        </div>
      ) : (
        <>
          {latestRequest?.status === 'DISAPPROVED' ? (
            <div className="site-cp-extension-response">
              <strong>Previous request declined</strong>
              {latestRequest.adminResponseNote ? <span>{latestRequest.adminResponseNote}</span> : null}
            </div>
          ) : null}

          {extension.canRequest && !open ? (
            <button
              type="button"
              className="site-button site-button-secondary"
              onClick={() => setOpen(true)}
            >
              Request an extension
            </button>
          ) : null}

          {extension.canRequest && open ? (
            <form className="site-cp-extension-form" onSubmit={submit}>
              <label className="site-field">
                <span className="site-label">Why do you need more time?</span>
                <textarea
                  className="site-textarea"
                  value={reason}
                  maxLength={1000}
                  onChange={(event) => setReason(event.target.value)}
                  placeholder="Explain your reason for requesting an extension"
                  aria-invalid={Boolean(error)}
                  autoFocus
                />
              </label>
              {error ? <p className="site-form-error">{error}</p> : null}
              <div className="site-cp-extension-actions">
                <button
                  type="submit"
                  className="site-button site-button-primary"
                  disabled={submitting}
                >
                  {submitting ? 'Sending…' : 'Send request'}
                </button>
                <button
                  type="button"
                  className="site-button site-button-secondary"
                  onClick={() => {
                    setOpen(false);
                    setError('');
                  }}
                  disabled={submitting}
                >
                  Cancel
                </button>
              </div>
            </form>
          ) : null}
        </>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ *
 * Before purchase — sales / landing view
 * ------------------------------------------------------------------ */

function CurriculumAccordion({ sections }) {
  const [open, setOpen] = useState(() => new Set(sections.length ? [0] : []));

  const toggle = (index) =>
    setOpen((previous) => {
      const next = new Set(previous);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });

  if (!sections.length) {
    return <p className="site-cp-empty">No sections have been added yet.</p>;
  }

  return (
    <div className="site-cp-accordion">
      {sections.map((section, index) => {
        const isOpen = open.has(index);
        const prereqs = section.prerequisites || [];
        return (
          <div key={section.id || index} className={`site-cp-acc-item ${isOpen ? 'is-open' : ''}`}>
            <button
              type="button"
              className="site-cp-acc-head"
              aria-expanded={isOpen}
              onClick={() => toggle(index)}
            >
              <span className="site-cp-acc-icon"><Icon name={sectionIcon(section.type)} size={18} /></span>
              <span className="site-cp-acc-headtext">
                <strong>{section.title}</strong>
                <small>
                  {prereqs.length
                    ? `Requires ${prereqs.map((item) => `${item.title} (${item.percentageOfCompletion}%)`).join(', ')}`
                    : `Section ${String(index + 1).padStart(2, '0')}`}
                </small>
              </span>
              <span className="site-cp-acc-meta">{sectionMeta(section)}</span>
              <span className="site-cp-acc-chevron"><Icon name="chevron" size={18} /></span>
            </button>
            <div className="site-cp-acc-body">
              <div className="site-cp-acc-body-inner">
                <ul>
                  <li>
                    <span><Icon name={sectionIcon(section.type)} size={14} />{section.type}</span>
                    <span>{sectionMeta(section)}</span>
                  </li>
                  {prereqs.length ? (
                    prereqs.map((item, prereqIndex) => (
                      <li key={prereqIndex}>
                        <span><Icon name="lock" size={14} />Prerequisite: {item.title}</span>
                        <span>{item.percentageOfCompletion}% complete</span>
                      </li>
                    ))
                  ) : (
                    <li><span><Icon name="check" size={14} />No prerequisite — available once enrolled.</span></li>
                  )}
                </ul>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function CourseUpsellSection({ upsellOptions, commerceEnabled, currency }) {
  if (!upsellOptions || upsellOptions.length === 0) return null;

  return (
    <section className="site-cp-card site-cp-upsell">
      <div className="site-cp-upsell-header">
        <h2 className="site-cp-card-title">Unlock more value</h2>
        <p>Get access to this course and much more by upgrading your enrollment.</p>
      </div>
      <div className="site-cp-upsell-cards">
        {upsellOptions.map((option, idx) => (
          <div key={`${option.type}-${option.id || idx}`} className="site-cp-upsell-card">
            <div className="site-cp-upsell-card-info">
              <span className="site-cp-upsell-badge">{option.type}</span>
              <h3>{option.name}</h3>
              <p>{option.description}</p>
            </div>
            <div className="site-cp-upsell-card-action">
              <BuyBox
                commerceEnabled={commerceEnabled}
                currency={currency}
                plans={option.plans}
                accessOptions={[option]}
                assetType={option.type}
              />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function CourseSalesView({
  data,
  commerceEnabled,
  accessOptions,
  upsellOptions,
  tenant,
  token,
  refreshDetail
}) {
  const { course } = data;

  return (
    <main className="site-cp">
      <section className="site-cp-hero">
        <nav className="site-cp-breadcrumb" aria-label="Breadcrumb">
          <Link href="/courses">Courses</Link>
          <Icon name="chevron" size={14} />
          <span>{course.category || 'Course'}</span>
        </nav>

        <div className="site-cp-meta-row">
          {course.categoryId ? (
            <Link href={`/categories/${course.categoryId}`} className="site-cp-cat">{course.category}</Link>
          ) : course.category ? (
            <span className="site-cp-cat">{course.category}</span>
          ) : null}
          {course.publishedAt ? (
            <span className="site-cp-published">
              <Icon name="calendar" size={15} /> Published {formatPublishedDate(course.publishedAt)}
            </span>
          ) : null}
        </div>

        <h1>{course.title}</h1>
        <p className="site-cp-lead">
          {course.description || 'Explore the course curriculum and available enrollment options.'}
        </p>
        <CourseFacts course={course} />
      </section>

      <div className="site-cp-grid">
        <div className="site-cp-main">
          <section className="site-cp-preview">
            {course.thumbnail ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={assetUrl(course.thumbnail)} alt="" />
            ) : (
              <div className="site-image-placeholder"><span>{course.title.slice(0, 1)}</span></div>
            )}
            <span className="site-cp-preview-play"><Icon name="play" size={26} /></span>
            <span className="site-cp-preview-label"><Icon name="lock" size={14} /> Preview — enroll to unlock every lesson</span>
          </section>

          <section className="site-cp-card site-cp-overview">
            <h2 className="site-cp-card-title">Course overview</h2>
            <p>{course.description || 'Course information will be added soon.'}</p>
          </section>

          <section className="site-cp-card">
            <div className="site-cp-card-title site-cp-card-title-row">
              <h2>Curriculum</h2>
              <span>{course.sections.length} section{course.sections.length === 1 ? '' : 's'}</span>
            </div>
            <CurriculumAccordion sections={course.sections} />
          </section>

          {course.prerequisites?.length ? (
            <section className="site-cp-card">
              <h2 className="site-cp-card-title">Recommended first</h2>
              <div className="site-cp-prereqs">
                {course.prerequisites.map((item) => (
                  <Link key={item.id} href={`/courses/${item.id}`}>
                    <span>Required course</span>
                    <strong>{item.title}</strong>
                    <Icon name="arrow" size={17} />
                  </Link>
                ))}
              </div>
            </section>
          ) : null}

          <CourseUpsellSection
            upsellOptions={upsellOptions}
            commerceEnabled={commerceEnabled && data.commerceEnabled}
            currency={data.currency}
          />

          <InstructorCard instructor={course.instructor} />
        </div>

        <aside className="site-cp-aside">
          <div className="site-cp-buy">
            <ExtensionRequestPanel
              extension={data.extension}
              tenant={tenant}
              token={token}
              onSubmitted={refreshDetail}
            />
            <p className="site-eyebrow">Enrollment options</p>
            <h2>Choose your access</h2>
            <BuyBox
              commerceEnabled={commerceEnabled && data.commerceEnabled}
              currency={data.currency}
              plans={data.plans}
              accessOptions={accessOptions}
              eligibility={data.eligibility}
              assetType="Course"
              courseId={course.id}
            />
            <ul className="site-cp-buy-list">
              <li><Icon name="check" size={15} />{course.sections.length} course sections</li>
              <li><Icon name="check" size={15} />{formatDuration(course.totalVideoDurationSeconds, 'Self-paced learning')}</li>
              {course.hasCertificate ? <li><Icon name="certificate" size={15} />Certificate on completion</li> : null}
              <li><Icon name="check" size={15} />Lifetime progress tracking</li>
            </ul>
          </div>
        </aside>
      </div>
    </main>
  );
}

/* ------------------------------------------------------------------ *
 * After purchase — single-step learning view
 * ------------------------------------------------------------------ */

function CertificateAchievement({ certificate, course }) {
  return (
    <section className="site-cp-cert">
      <div className="site-cp-cert-visual" aria-hidden="true">
        <span className="site-cp-cert-mark"><Icon name="certificate" size={26} /></span>
        <small>Certificate of completion</small>
        <strong>{course.title}</strong>
      </div>
      <div className="site-cp-cert-copy">
        <p className="site-eyebrow">Achievement unlocked</p>
        <h2>Congratulations on completing the course!</h2>
        <p>
          {certificate
            ? `Your official certificate${certificate.serial ? ` (${certificate.serial})` : ''} is ready to view, download, and share.`
            : 'Your certificate is being prepared and will appear in your certificates shortly.'}
        </p>
        <div className="site-cp-cert-actions">
          {certificate ? (
            <>
              <a href={assetUrl(certificate.fileUrl)} target="_blank" rel="noreferrer" className="site-button site-button-primary">
                <Icon name="download" size={17} /> View certificate
              </a>
              {certificate.serial ? (
                <Link href={`/verify/${encodeURIComponent(certificate.serial)}`} className="site-button site-button-secondary">
                  Verify
                </Link>
              ) : null}
            </>
          ) : (
            <Link href="/certificates" className="site-button site-button-secondary">Go to my certificates</Link>
          )}
        </div>
      </div>
    </section>
  );
}

function CourseLearnView({ tenant, token, courseId, data, refreshDetail }) {
  const { course } = data;
  const [live, setLive] = useState({
    percentComplete: data.learning?.percentComplete || 0,
    completed: Boolean(data.learning?.completed)
  });
  const wasCompleted = useRef(live.completed);

  const onCourseLoaded = useCallback((loaded) => {
    setLive({ percentComplete: loaded.percentComplete || 0, completed: Boolean(loaded.completed) });
    // First time the course flips to complete, refetch detail to pick up the
    // freshly issued certificate (it isn't in the initial payload).
    if (loaded.completed && !wasCompleted.current && !data.certificate) {
      refreshDetail();
    }
    wasCompleted.current = Boolean(loaded.completed);
  }, [data.certificate, refreshDetail]);

  const percent = live.percentComplete;
  const completed = live.completed;
  const certificate = data.certificate;

  return (
    <main className="site-cp">
      <section className="site-cp-learn-hero">
        <div className="site-cp-learn-hero-copy">
          <nav className="site-cp-breadcrumb" aria-label="Breadcrumb">
            <Link href="/learn">My learning</Link>
            <Icon name="chevron" size={14} />
            <span>{course.title}</span>
          </nav>
          <h1>{course.title}</h1>
          <p className="site-cp-access-via">
            <Icon name="certificate" size={16} /> Access via <strong>{accessLabel(data.learning?.accessVia)}</strong>
          </p>
          <p className="site-cp-lead">
            {course.description || 'Pick up where you left off — your progress saves automatically.'}
          </p>
          <div className="site-cp-instructor-mini">
            {course.instructor ? (
              <>
                <span className="site-cp-instructor-mini-avatar">
                  {course.instructor.photo ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={assetUrl(course.instructor.photo)} alt="" />
                  ) : course.instructor.name.slice(0, 1)}
                </span>
                <Link href={`/instructors/${course.instructor.id}`}>{course.instructor.name}</Link>
              </>
            ) : null}
            <span className={`site-cp-status-badge ${completed ? 'is-done' : ''}`}>
              {completed ? 'Completed' : `${percent}% complete`}
            </span>
          </div>
        </div>

        <aside className="site-cp-progress-card">
          <div className="site-cp-progress-head">
            <strong>{percent}%</strong>
            {completed ? (
              <span className="site-cp-certified"><Icon name="check" size={15} /> Certified</span>
            ) : (
              <span>complete</span>
            )}
          </div>
          <div className="site-cp-progress-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow={percent}>
            <i style={{ width: `${percent}%` }} />
          </div>
          <p>
            {completed
              ? 'You’ve completed every section of this course.'
              : 'Continue any lesson below — your place is saved as you go.'}
          </p>
          {completed && certificate ? (
            <a href={assetUrl(certificate.fileUrl)} target="_blank" rel="noreferrer" className="site-button site-button-primary">
              <Icon name="certificate" size={17} /> View certificate
            </a>
          ) : null}
          <ExtensionRequestPanel
            extension={data.extension}
            tenant={tenant}
            token={token}
            onSubmitted={refreshDetail}
          />
        </aside>
      </section>

      <CoursePlayer
        tenant={tenant}
        token={token}
        courseId={courseId}
        embedded
        onCourseLoaded={onCourseLoaded}
      />

      {completed && course.hasCertificate ? (
        <CertificateAchievement certificate={certificate} course={course} />
      ) : null}
    </main>
  );
}

/* ------------------------------------------------------------------ *
 * Page shell — fetch + route to the correct view (no flash)
 * ------------------------------------------------------------------ */

function CourseDetail({ tenant, token, commerceEnabled }) {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [resolvedRequest, setResolvedRequest] = useState('');
  const [error, setError] = useState(null);
  const requestKey = `${tenant}:${id}:${token || 'guest'}`;

  useEffect(() => {
    let active = true;
    getCourseDetail(tenant, id, token)
      .then((result) => {
        if (!active) return;
        setData(result);
        setError(null);
        setResolvedRequest(requestKey);
      })
      .catch((loadError) => {
        if (!active) return;
        setData(null);
        setError({ requestKey, message: loadError.message });
        setResolvedRequest(requestKey);
      });
    return () => { active = false; };
  }, [tenant, id, token, requestKey]);

  const refreshDetail = useCallback(() => {
    getCourseDetail(tenant, id, token)
      .then((result) => setData(result))
      .catch(() => {});
  }, [tenant, id, token]);

  const { directOptions, upsellOptions } = useMemo(() => {
    if (!data) return { directOptions: [], upsellOptions: [] };
    const direct = data.plans?.length ? [{
      type: 'Course',
      id: data.course.id,
      name: 'This course only',
      description: 'Direct access to this course.',
      plans: data.plans
    }] : [];
    const broader = (data.upsells || []).map((option) => ({
      ...option,
      description: option.type === 'Platform'
        ? 'Includes the complete academy catalog.'
        : option.type === 'Category'
          ? `Includes every course in ${option.name}.`
          : `Includes this course and ${Math.max(0, option.courseCount - 1)} more.`
    }));
    const order = { Category: 1, Bundle: 2, Platform: 3 };
    broader.sort((left, right) => order[left.type] - order[right.type]);
    return { directOptions: direct, upsellOptions: broader };
  }, [data]);

  // Gate every render on the resolved request so neither view ever flashes
  // before access is known.
  if (resolvedRequest !== requestKey) {
    return <main className="site-cp"><div className="site-cp-loading"><div className="site-skeleton" /></div></main>;
  }
  if (error?.requestKey === requestKey) {
    return <main className="site-cp"><p className="site-buybox-error">{error.message}</p></main>;
  }
  if (!data) {
    return <main className="site-cp"><div className="site-cp-loading"><div className="site-skeleton" /></div></main>;
  }

  const state = data.eligibility?.state || 'none';
  const hasAccess = state === 'active' || state === 'covered';

  return hasAccess ? (
    <CourseLearnView
      tenant={tenant}
      token={token}
      courseId={data.course.id}
      data={data}
      refreshDetail={refreshDetail}
    />
  ) : (
    <CourseSalesView
      data={data}
      commerceEnabled={commerceEnabled}
      accessOptions={directOptions}
      upsellOptions={upsellOptions}
      tenant={tenant}
      token={token}
      refreshDetail={refreshDetail}
    />
  );
}

export default function CourseDetailPage() {
  return <SiteShell>{(context) => <CourseDetail {...context} />}</SiteShell>;
}
