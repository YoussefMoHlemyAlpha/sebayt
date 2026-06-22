import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import Link from 'next/link';
import { parseTenant, buildCanonicalHost } from '@/lib/tenant';
import { getLmsProfile } from '@/lib/api';
import { assetUrl, getThemeStyle } from '@/lib/theme';
import StudentNavbar from '@/components/StudentNavbar';
import StorefrontFooter from '@/components/StorefrontFooter';
import CartDrawer from '@/components/CartDrawer';
import CourseCard from '@/components/CourseCard';
import CategoryCard from '@/components/CategoryCard';
import BundleCard from '@/components/BundleCard';
import { formatPrice } from '@/lib/format';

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

const CategoriesSection = ({ catalog, content, commerceEnabled, currency }) => {
  if (catalog.categories.length === 0) {
    return null;
  }

  return (
    <section id="categories" className="site-section">
      <SectionHeading eyebrow={content.categoriesEyebrow} title={content.categoriesTitle} />
      <div className="site-category-grid">
        {catalog.categories.map((category, index) => (
          <CategoryCard
            key={category.id}
            category={category}
            index={index}
            commerceEnabled={commerceEnabled}
            currency={currency}
          />
        ))}
      </div>
    </section>
  );
};

const CoursesSection = ({ catalog, content, commerceEnabled, currency }) => {
  if (catalog.courses.length === 0) {
    return null;
  }

  return (
    <section id="courses" className="site-section">
      <SectionHeading
        eyebrow={content.coursesEyebrow}
        title={content.coursesTitle}
        action="View all courses"
        actionHref="/courses"
      />
      <div className="site-course-grid site-course-grid-v2">
        {catalog.courses.map((course) => (
          <CourseCard
            key={course.id}
            course={course}
            commerceEnabled={commerceEnabled}
            currency={currency}
          />
        ))}
      </div>
    </section>
  );
};

// Admin-controlled commerce sliders. Each shows a subset of items horizontally
// and reveals a "View all" link only when more exist than are rendered.
const PlatformPlansSection = ({ catalog, content, commerceEnabled, currency }) => {
  const plans = catalog.platformPlans || [];

  if (!commerceEnabled || plans.length === 0) {
    return null;
  }

  const total = catalog.platformPlansTotal ?? plans.length;

  return (
    <section id="platform-plans" className="site-section">
      <SectionHeading
        eyebrow={content.platformPlansEyebrow}
        title={content.platformPlansTitle}
        action={total > plans.length ? 'View all plans' : null}
        actionHref="/pricing#platform"
      />
      <div className="site-slider">
        {plans.map((plan) => (
          <Link key={plan.id} href="/pricing#platform" className="site-plan-mini-card">
            <span className="site-plan-mini-tag">All-access</span>
            <h3>{plan.name}</h3>
            <strong>{plan.isFree ? 'Free' : formatPrice(plan.price, currency)}</strong>
            <span className="site-plan-mini-cta">
              View plan <span aria-hidden="true">→</span>
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
};

const CategoryPlansSection = ({ catalog, content, commerceEnabled, currency }) => {
  const priceable = (catalog.categories || []).filter(
    (category) => category.fromPrice !== null && category.fromPrice !== undefined
  );

  if (!commerceEnabled || priceable.length === 0) {
    return null;
  }

  const total = catalog.categoriesTotal ?? priceable.length;

  return (
    <section id="category-plans" className="site-section">
      <SectionHeading
        eyebrow={content.categoryPlansEyebrow}
        title={content.categoryPlansTitle}
        action={total > priceable.length ? 'View all categories' : null}
        actionHref="/categories"
      />
      <div className="site-slider">
        {priceable.map((category, index) => (
          <CategoryCard
            key={category.id}
            category={category}
            index={index}
            commerceEnabled={commerceEnabled}
            currency={currency}
          />
        ))}
      </div>
    </section>
  );
};

const BundlesSection = ({ catalog, content, commerceEnabled, currency }) => {
  const bundles = catalog.bundles || [];

  if (bundles.length === 0) {
    return null;
  }

  const total = catalog.bundlesTotal ?? bundles.length;

  return (
    <section id="bundles" className="site-section">
      <SectionHeading
        eyebrow={content.bundlesEyebrow}
        title={content.bundlesTitle}
        action={total > bundles.length ? 'View all bundles' : null}
        actionHref="/bundles"
      />
      <div className="site-slider">
        {bundles.map((bundle) => (
          <BundleCard
            key={bundle.id}
            bundle={bundle}
            commerceEnabled={commerceEnabled}
            currency={currency}
          />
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
          <Link
            key={instructor.id}
            href={`/instructors/${instructor.id}`}
            className="site-instructor-card"
            aria-label={`View ${instructor.name}'s instructor profile`}
          >
            <div className="site-instructor-photo">
              {instructor.photo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={assetUrl(instructor.photo)} alt={instructor.name} />
              ) : (
                <EmptyImage label={(instructor.name || `${index + 1}`).slice(0, 1)} />
              )}
            </div>
            <div className="site-instructor-card-copy">
              <h3>{instructor.name}</h3>
              {instructor.description ? <p>{instructor.description}</p> : null}
              <span>
                View profile
                <span aria-hidden="true">→</span>
              </span>
            </div>
          </Link>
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
    <Link href="/courses" className="site-button site-button-accent">
      {content.primaryCtaLabel}
    </Link>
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
  'platform-plans': PlatformPlansSection,
  'category-plans': CategoryPlansSection,
  bundles: BundlesSection,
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
  const enabledSectionIds = new Set(
    sections.filter((section) => section.enabled).map((section) => section.id)
  );
  const hasCourses = enabledSectionIds.has('courses') && catalog.courses.length > 0;
  const hasInstructors = enabledSectionIds.has('instructors') && catalog.instructors.length > 0;
  const primaryHref = hasCourses ? '#courses' : '/courses';
  const secondaryHref = hasInstructors ? '#instructors' : '/courses';

  return (
    <main
      className="website-shell"
      data-mode={mode}
      data-layout={layout}
      data-card-style={theme.cardStyle}
      style={getThemeStyle(theme)}
    >
      <a className="site-skip-link" href="#main-content">Skip to main content</a>
      {content.announcement ? (
        <div className="site-announcement">
          <span>{content.announcement}</span>
          <Link href={primaryHref}>Explore now →</Link>
        </div>
      ) : null}

      <StudentNavbar lms={lms} commerceEnabled={commerceEnabled} />
      {commerceEnabled ? <CartDrawer /> : null}

      <div id="main-content" className="site-content" tabIndex={-1}>
        <section className="site-hero">
          <div className="site-hero-copy">
            <p className="site-eyebrow">{content.heroEyebrow}</p>
            <h1>{content.heroTitle}</h1>
            <p className="site-hero-description">{content.heroDescription}</p>
            <div className="site-hero-actions">
              <Link className="site-button site-button-primary" href={primaryHref}>
                {content.primaryCtaLabel}
              </Link>
              <Link className="site-button site-button-secondary" href={secondaryHref}>
                {content.secondaryCtaLabel}
              </Link>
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
      </div>

      <StorefrontFooter lms={lms} commerceEnabled={commerceEnabled} />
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
