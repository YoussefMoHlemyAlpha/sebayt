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

// Real, admin-sourced metrics only — no fabricated ratings/uptime. Hidden when
// the academy has nothing to count yet.
const StatsSection = ({ catalog }) => {
  const stats = [
    [catalog.courses.length, 'Courses'],
    [catalog.instructors.length, 'Instructors'],
    [catalog.categories.length, 'Categories'],
    [(catalog.bundles || []).length, 'Bundles']
  ].filter(([value]) => value > 0);

  if (stats.length === 0) {
    return null;
  }

  return (
    <section className="site-section site-stats" aria-label="Academy statistics">
      {stats.map(([value, label]) => (
        <div key={label}>
          <strong>{value}</strong>
          <span>{label}</span>
        </div>
      ))}
    </section>
  );
};

const CategoriesSection = ({ catalog, content }) => {
  if (catalog.categories.length === 0) {
    return null;
  }

  return (
    <section id="categories" className="site-section">
      <SectionHeading eyebrow={content.categoriesEyebrow} title={content.categoriesTitle} />
      <div className="site-category-grid">
        {catalog.categories.map((category, index) => (
          <Link className="site-category-card" key={category.id} href={`/categories/${category.id}`}>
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
        ))}
      </div>
    </section>
  );
};

const CoursesSection = ({ catalog, content, commerceEnabled, currency }) => {
  if (catalog.courses.length === 0) {
    return null;
  }

  const priceLabel = (course) => {
    if (!commerceEnabled) return 'Start learning →';
    if (course.fromPrice === null || course.fromPrice === undefined) return 'Start learning →';
    if (course.fromPrice <= 0) return 'Free';
    return `from ${formatPrice(course.fromPrice, currency)}`;
  };

  return (
    <section id="courses" className="site-section">
      <SectionHeading
        eyebrow={content.coursesEyebrow}
        title={content.coursesTitle}
        action="View all courses"
        actionHref="/courses"
      />
      <div className="site-course-grid">
        {catalog.courses.map((course, index) => (
          <Link className="site-course-card" key={course.id} href={`/courses/${course.id}`}>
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
              {course.instructor ? <p>{course.instructor}</p> : null}
              <h3>{course.title}</h3>
              <span>{course.description}</span>
              <div className="site-course-meta">
                <span>{course.lessons || 0} lessons</span>
                <strong>{priceLabel(course)}</strong>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
};

const BenefitsSection = ({ content }) => {
  const benefits = content.benefits || [];

  if (benefits.length === 0) {
    return null;
  }

  return (
    <section className="site-section site-benefits">
      <div className="site-benefit-intro">
        {content.benefitsEyebrow ? <p className="site-eyebrow">{content.benefitsEyebrow}</p> : null}
        <h2>{content.benefitsTitle}</h2>
        {content.benefitsDescription ? <p>{content.benefitsDescription}</p> : null}
      </div>
      <div className="site-benefit-grid">
        {benefits.map((benefit, index) => (
          <article key={`${benefit.title}-${index}`}>
            <span>{String(index + 1).padStart(2, '0')}</span>
            <h3>{benefit.title}</h3>
            {benefit.description ? <p>{benefit.description}</p> : null}
          </article>
        ))}
      </div>
    </section>
  );
};

const InstructorsSection = ({ catalog, content }) => {
  if (catalog.instructors.length === 0) {
    return null;
  }

  return (
    <section id="instructors" className="site-section">
      <SectionHeading eyebrow={content.instructorsEyebrow} title={content.instructorsTitle} />
      <div className="site-instructor-grid">
        {catalog.instructors.map((instructor, index) => (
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
            {instructor.description ? <p>{instructor.description}</p> : null}
          </article>
        ))}
      </div>
    </section>
  );
};

const TestimonialsSection = ({ content }) => {
  const testimonials = content.testimonials || [];

  if (testimonials.length === 0) {
    return null;
  }

  return (
    <section className="site-section">
      <SectionHeading eyebrow={content.testimonialsEyebrow} title={content.testimonialsTitle} />
      <div className="site-testimonial-grid">
        {testimonials.map((testimonial, index) => (
          <figure key={`${testimonial.author}-${index}`}>
            <div className="site-stars">★★★★★</div>
            <blockquote>{testimonial.quote}</blockquote>
            <figcaption>
              {testimonial.author ? <strong>{testimonial.author}</strong> : null}
              {testimonial.role ? <span>{testimonial.role}</span> : null}
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
};

const CtaSection = ({ content }) => (
  <section className="site-section site-final-cta">
    <div>
      {content.ctaEyebrow ? <p className="site-eyebrow">{content.ctaEyebrow}</p> : null}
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
  const catalog = lms.catalog || { categories: [], courses: [], instructors: [], bundles: [] };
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
        </div>
        <div className="site-hero-visual">
          <div className="site-hero-orbit site-orbit-one" />
          <div className="site-hero-orbit site-orbit-two" />
          <div className="site-hero-image">
            {content.heroImage ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={assetUrl(content.heroImage)} alt={`Learning at ${lms.name}`} />
            ) : (
              <div className="site-hero-placeholder">
                {content.heroEyebrow ? <span>{content.heroEyebrow}</span> : null}
                <strong>{lms.name}</strong>
              </div>
            )}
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
          {content.footerTagline ? <p>{content.footerTagline}</p> : null}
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
