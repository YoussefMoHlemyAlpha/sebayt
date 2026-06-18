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
    benefitsTitle: 'Everything you need to keep growing',
    testimonialsTitle: 'Loved by ambitious learners',
    ctaTitle: 'Ready to start learning?',
    ctaDescription: 'Join our learning community and take the next step today.'
  },
  sections: WEBSITE_SECTION_IDS.map((id) => ({ id, enabled: true }))
});

module.exports = {
  WEBSITE_SECTION_IDS,
  getDefaultWebsiteConfiguration
};
