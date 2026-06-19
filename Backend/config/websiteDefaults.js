const WEBSITE_SECTION_IDS = [
  'stats',
  'categories',
  'courses',
  'benefits',
  'instructors',
  'testimonials',
  'cta'
];

const getDefaultWebsiteConfiguration = (lmsName = 'Your academy') => ({
  version: 1,
  layout: 'modern-academy',
  theme: {
    primaryColor: '#4F46E5',
    accentColor: '#F59E0B',
    backgroundMode: 'light',
    headingFont: 'outfit',
    bodyFont: 'inter',
    buttonStyle: 'rounded',
    cardStyle: 'soft'
  },
  content: {
    announcement: 'New courses are available now',
    heroEyebrow: 'Learn. Grow. Achieve.',
    heroTitle: `Build your future with ${lmsName}`,
    heroDescription:
      'Practical courses, expert instructors, and a learning community designed to help you move forward.',
    primaryCtaLabel: 'Explore courses',
    secondaryCtaLabel: 'Meet our instructors',
    heroImage: '',
    favicon: '',
    categoriesEyebrow: 'Explore your path',
    categoriesTitle: 'Learn what moves you forward',
    coursesEyebrow: 'Featured learning',
    coursesTitle: 'Courses designed for momentum',
    benefitsEyebrow: 'Built around your growth',
    benefitsTitle: 'Everything you need to keep growing',
    benefitsDescription:
      'Learn at your pace with a clear path, practical content, and support that keeps you moving.',
    benefits: [
      {
        title: 'Learn by doing',
        description: 'Move beyond theory with practical lessons and focused activities.'
      },
      {
        title: 'Expert guidance',
        description: 'Learn from instructors who know how to make complex ideas useful.'
      },
      {
        title: 'Flexible access',
        description: 'Keep progressing wherever you are, on the schedule that fits you.'
      },
      {
        title: 'Visible progress',
        description: 'Follow a structured path and see how far your skills have come.'
      }
    ],
    instructorsEyebrow: 'Learn from experience',
    instructorsTitle: 'Meet your instructors',
    testimonialsEyebrow: 'Learner stories',
    testimonialsTitle: 'Loved by ambitious learners',
    // Intentionally empty — testimonials are real social proof and must be
    // entered by the admin; the storefront hides the section when none exist.
    testimonials: [],
    ctaEyebrow: 'Your next chapter',
    ctaTitle: 'Ready to start learning?',
    ctaDescription: 'Join our learning community and take the next step today.',
    footerTagline: 'Learning that feels clear, useful, and built around your progress.'
  },
  sections: WEBSITE_SECTION_IDS.map((id) => ({ id, enabled: true }))
});

module.exports = {
  WEBSITE_SECTION_IDS,
  getDefaultWebsiteConfiguration
};
