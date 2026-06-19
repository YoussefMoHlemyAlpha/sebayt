import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import Link from 'next/link';
import { parseTenant, buildCanonicalHost } from '@/lib/tenant';
import { getLmsProfile } from '@/lib/api';
import { assetUrl, getThemeStyle } from '@/lib/theme';
import { formatPrice } from '@/lib/format';
import StudentHeaderActions from '@/components/StudentHeaderActions';
import MiniCart from '@/components/MiniCart';

const loadStorefront = cache(async () => {
  const headerList = await headers();
  const host = headerList.get('host') || '';
  const { tenant, type, rootDomain } = parseTenant(host);

  if (!tenant) {
    return { state: 'root', host, rootDomain };
  }

  try {
    const lms = await getLmsProfile(tenant);
    return { state: 'ok', tenant, type, host, lms };
  } catch (error) {
    return {
      state: error.status === 404 ? 'not-found' : 'error',
      tenant,
      host,
      message: error.message
    };
  }
});

export async function generateMetadata() {
  const result = await loadStorefront();

  if (result.state !== 'ok') {
    return { title: 'Learning Platform' };
  }

  const website = result.lms.metaData?.website;

  return {
    title: `${result.lms.name} — Learn without limits`,
    description: website?.content?.heroDescription || `Learn with ${result.lms.name}.`,
    icons: website?.content?.favicon ? { icon: website.content.favicon } : undefined
  };
}

const Logo = ({ lms, compact = false }) => (
  <div className="site-logo">
    {lms.logo ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={assetUrl(lms.logo)} alt={`${lms.name} logo`} />
    ) : (
      <span>{(lms.name || '?').slice(0, 1).toUpperCase()}</span>
    )}
    <strong className={compact ? 'site-logo-name compact' : 'site-logo-name'}>{lms.name}</strong>
  </div>
);

const EmptyImage = ({ label }) => (
  <div className="site-image-placeholder" aria-hidden="true">
    <span>{label}</span>
  </div>
);

const StatsSection = ({ catalog }) => (
  <section className="site-section site-stats" aria-label="Academy statistics">
    {[
      [catalog.courses.length || '12+', 'Practical courses'],
      [catalog.instructors.length || '6+', 'Expert instructors'],
      ['4.9/5', 'Learner rating'],
      ['24/7', 'Learning access']
    ].map(([value, label]) => (
      <div key={label}>
        <strong>{value}</strong>
        <span>{label}</span>
      </div>
    ))}
  </section>
);

const CategoriesSection = ({ catalog }) => {
  const realCategories = catalog.categories.length > 0;
  const categories = realCategories
    ? catalog.categories
    : [
        { id: 'business', name: 'Business & Leadership' },
        { id: 'technology', name: 'Technology' },
        { id: 'creative', name: 'Creative Skills' }
      ];

  return (
    <section id="categories" className="site-section">
      <SectionHeading eyebrow="Explore your path" title="Learn what moves you forward" />
      <div className="site-category-grid">
        {categories.map((category, index) => {
          const href = realCategories ? `/categories/${category.id}` : '/courses';
          return (
            <Link className="site-category-card" key={category.id} href={href}>
              {category.photo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={assetUrl(category.photo)} alt="" />
              ) : (
                <span className="site-category-icon">{['✦', '⌁', '◇', '↗'][index % 4]}</span>
              )}
              <div>
                <h3>{category.name}</h3>
                <p>Explore courses</p>
              </div>
              <span aria-hidden="true">→</span>
            </Link>
          );
        })}
      </div>
    </section>
  );
};

const CoursesSection = ({ catalog, commerceEnabled, currency }) => {
  const realCourses = catalog.courses.length > 0;
  const courses = realCourses
    ? catalog.courses
    : [
          {
            id: 'course-1',
            title: 'Foundations for meaningful progress',
            description: 'A practical learning journey built for real-world growth.',
            category: 'Featured',
            instructor: 'Academy team',
            lessons: 8
          },
          {
            id: 'course-2',
            title: 'Turn knowledge into confident action',
            description: 'Learn through clear lessons, guided practice, and useful feedback.',
            category: 'Popular',
            instructor: 'Academy team',
            lessons: 12
          },
          {
            id: 'course-3',
            title: 'Build skills that keep compounding',
            description: 'A focused path from first principles to practical capability.',
            category: 'New',
            instructor: 'Academy team',
            lessons: 10
          }
        ];

  const priceLabel = (course) => {
    if (!commerceEnabled) return 'Start learning →';
    if (course.fromPrice === null || course.fromPrice === undefined) return 'Start learning →';
    if (course.fromPrice <= 0) return 'Free';
    return `from ${formatPrice(course.fromPrice, currency)}`;
  };

  return (
    <section id="courses" className="site-section">
      <SectionHeading
        eyebrow="Featured learning"
        title="Courses designed for momentum"
        action="View all courses"
        actionHref="/courses"
      />
      <div className="site-course-grid">
        {courses.map((course, index) => {
          const href = realCourses ? `/courses/${course.id}` : '/courses';
          return (
            <Link className="site-course-card" key={course.id} href={href}>
              <div className="site-course-image">
                {course.thumbnail ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={assetUrl(course.thumbnail)} alt="" />
                ) : (
                  <EmptyImage label={`0${index + 1}`} />
                )}
                <span className="site-course-badge">{course.category || 'Course'}</span>
              </div>
              <div className="site-course-content">
                <p>{course.instructor || 'Academy instructor'}</p>
                <h3>{course.title}</h3>
                <span>{course.description}</span>
                <div className="site-course-meta">
                  <span>{course.lessons || 0} lessons</span>
                  <strong>{priceLabel(course)}</strong>
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
};

const BenefitsSection = ({ content }) => (
  <section className="site-section site-benefits">
    <div className="site-benefit-intro">
      <p className="site-eyebrow">Built around your growth</p>
      <h2>{content.benefitsTitle}</h2>
      <p>
        Learn at your pace with a clear path, practical content, and support that keeps you
        moving.
      </p>
    </div>
    <div className="site-benefit-grid">
      {[
        ['01', 'Learn by doing', 'Move beyond theory with practical lessons and focused activities.'],
        ['02', 'Expert guidance', 'Learn from instructors who know how to make complex ideas useful.'],
        ['03', 'Flexible access', 'Keep progressing wherever you are, on the schedule that fits you.'],
        ['04', 'Visible progress', 'Follow a structured path and see how far your skills have come.']
      ].map(([number, title, description]) => (
        <article key={number}>
          <span>{number}</span>
          <h3>{title}</h3>
          <p>{description}</p>
        </article>
      ))}
    </div>
  </section>
);

const InstructorsSection = ({ catalog }) => {
  const instructors =
    catalog.instructors.length > 0
      ? catalog.instructors
      : [
          { id: 'teacher-1', name: 'Maya Hassan', description: 'Learning strategist' },
          { id: 'teacher-2', name: 'Omar Khalil', description: 'Industry practitioner' },
          { id: 'teacher-3', name: 'Nour Adel', description: 'Course instructor' }
        ];

  return (
    <section id="instructors" className="site-section">
      <SectionHeading eyebrow="Learn from experience" title="Meet your instructors" />
      <div className="site-instructor-grid">
        {instructors.map((instructor, index) => (
          <article key={instructor.id}>
            <div className="site-instructor-photo">
              {instructor.photo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={assetUrl(instructor.photo)} alt={instructor.name} />
              ) : (
                <EmptyImage label={(instructor.name || `${index + 1}`).slice(0, 1)} />
              )}
            </div>
            <h3>{instructor.name}</h3>
            <p>{instructor.description || 'Expert instructor and learning guide.'}</p>
          </article>
        ))}
      </div>
    </section>
  );
};

const TestimonialsSection = ({ content }) => (
  <section className="site-section">
    <SectionHeading eyebrow="Learner stories" title={content.testimonialsTitle} />
    <div className="site-testimonial-grid">
      {[
        ['“The lessons were clear, practical, and immediately useful.”', 'Salma A.', 'Learner'],
        ['“I finally found a learning rhythm that worked with my schedule.”', 'Karim M.', 'Learner'],
        ['“A thoughtful experience from the first lesson to the last.”', 'Dina R.', 'Learner']
      ].map(([quote, name, role]) => (
        <figure key={name}>
          <div className="site-stars">★★★★★</div>
          <blockquote>{quote}</blockquote>
          <figcaption>
            <strong>{name}</strong>
            <span>{role}</span>
          </figcaption>
        </figure>
      ))}
    </div>
  </section>
);

const CtaSection = ({ content }) => (
  <section className="site-section site-final-cta">
    <div>
      <p className="site-eyebrow">Your next chapter</p>
      <h2>{content.ctaTitle}</h2>
      <p>{content.ctaDescription}</p>
    </div>
    <a href="#courses" className="site-button site-button-accent">
      {content.primaryCtaLabel}
    </a>
  </section>
);

const SectionHeading = ({ eyebrow, title, action, actionHref }) => (
  <div className="site-section-heading">
    <div>
      <p className="site-eyebrow">{eyebrow}</p>
      <h2>{title}</h2>
    </div>
    {action ? <Link href={actionHref || '#courses'}>{action} →</Link> : null}
  </div>
);

const sectionComponents = {
  stats: StatsSection,
  categories: CategoriesSection,
  courses: CoursesSection,
  benefits: BenefitsSection,
  instructors: InstructorsSection,
  testimonials: TestimonialsSection,
  cta: CtaSection
};

const Storefront = ({ lms }) => {
  const website = lms.metaData.website;
  const { theme, content, sections, layout } = website;
  const catalog = lms.catalog || { categories: [], courses: [], instructors: [] };
  const mode = theme.backgroundMode === 'auto' ? 'auto' : theme.backgroundMode;
  const commerceEnabled = lms.commerceEnabled !== false;
  const currency = lms.currency || 'USD';

  return (
    <main
      className="website-shell"
      data-mode={mode}
      data-layout={layout}
      data-card-style={theme.cardStyle}
      style={getThemeStyle(theme)}
    >
      {content.announcement ? (
        <div className="site-announcement">
          <span>{content.announcement}</span>
          <a href="#courses">Explore now →</a>
        </div>
      ) : null}

      <header className="site-header">
        <Logo lms={lms} />
        <nav aria-label="Main navigation">
          <Link href="/courses">Courses</Link>
          <a href="#categories">Categories</a>
          {commerceEnabled ? <Link href="/pricing">Pricing</Link> : null}
        </nav>
        <div className="site-header-actions">
          <MiniCart commerceEnabled={commerceEnabled} />
          <StudentHeaderActions />
        </div>
      </header>

      <section className="site-hero">
        <div className="site-hero-copy">
          <p className="site-eyebrow">{content.heroEyebrow}</p>
          <h1>{content.heroTitle}</h1>
          <p className="site-hero-description">{content.heroDescription}</p>
          <div className="site-hero-actions">
            <a className="site-button site-button-primary" href="#courses">
              {content.primaryCtaLabel}
            </a>
            <a className="site-button site-button-secondary" href="#instructors">
              {content.secondaryCtaLabel}
            </a>
          </div>
          <div className="site-hero-proof">
            <span className="site-avatar-stack">
              <i>SA</i><i>KM</i><i>NR</i>
            </span>
            <span><strong>4.9/5</strong> from our learning community</span>
          </div>
        </div>
        <div className="site-hero-visual">
          <div className="site-hero-orbit site-orbit-one" />
          <div className="site-hero-orbit site-orbit-two" />
          <div className="site-hero-image">
            {content.heroImage ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={assetUrl(content.heroImage)} alt="Learning at this academy" />
            ) : (
              <div className="site-hero-placeholder">
                <span>LEARN</span>
                <strong>Skills that move with you.</strong>
              </div>
            )}
          </div>
          <div className="site-floating-card site-progress-card">
            <span>Weekly progress</span>
            <strong>82%</strong>
            <i><b /></i>
          </div>
          <div className="site-floating-card site-student-card">
            <span>Active learners</span>
            <strong>1,240+</strong>
          </div>
        </div>
      </section>

      {sections
        .filter((section) => section.enabled && sectionComponents[section.id])
        .map((section) => {
          const Component = sectionComponents[section.id];
          return (
            <Component
              key={section.id}
              catalog={catalog}
              content={content}
              commerceEnabled={commerceEnabled}
              currency={currency}
            />
          );
        })}

      <footer className="site-footer">
        <div>
          <Logo lms={lms} compact />
          <p>Learning that feels clear, useful, and built around your progress.</p>
        </div>
        <div>
          <strong>Explore</strong>
          <a href="#courses">Courses</a>
          <a href="#categories">Categories</a>
          <a href="#instructors">Instructors</a>
        </div>
        <div>
          <strong>Account</strong>
          <Link href="/profile">My profile</Link>
          <Link href="/login">Sign in</Link>
          <a href="#courses">Start learning</a>
        </div>
        <p className="site-powered">Powered by SEBAYT</p>
      </footer>
    </main>
  );
};

const StatusPage = ({ eyebrow, title, children }) => (
  <main className="status-page">
    <div>
      <p>{eyebrow}</p>
      <h1>{title}</h1>
      <div>{children}</div>
    </div>
  </main>
);

export default async function Home() {
  const result = await loadStorefront();

  // Decision 48 — an old (in-grace) subdomain resolved this tenant; send the
  // visitor to the canonical subdomain so links/SEO converge on the live URL.
  if (
    result.state === 'ok' &&
    result.type === 'subdomain' &&
    result.lms?.resolvedVia === 'previous' &&
    result.lms?.canonicalSubdomain
  ) {
    const target = buildCanonicalHost(result.host, result.lms.canonicalSubdomain);
    if (target !== result.host) {
      redirect(`http://${target}/`);
    }
  }

  if (result.state === 'root') {
    return (
      <StatusPage eyebrow="SEBAYT storefront" title="No LMS selected">
        Visit an LMS subdomain, such as <code>myschool.{result.rootDomain}:3002</code>.
      </StatusPage>
    );
  }

  if (result.state === 'not-found') {
    return (
      <StatusPage eyebrow={`Tenant: ${result.tenant}`} title="LMS not found">
        No LMS is registered for <code>{result.host}</code>.
      </StatusPage>
    );
  }

  if (result.state === 'error') {
    return (
      <StatusPage eyebrow={`Tenant: ${result.tenant}`} title="Couldn’t load this LMS">
        {result.message}
      </StatusPage>
    );
  }

  return <Storefront lms={result.lms} />;
}
