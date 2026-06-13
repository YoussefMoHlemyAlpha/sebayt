const bloomPills = ['Remember', 'Understand', 'Apply', 'Analyze', 'Evaluate', 'Create'];

const dbFeatures = [
  {
    title: 'Visual Certificate Designer',
    description:
      'A full certificate engine with custom layouts, dimensions, fonts, and absolute X/Y placement — auto-render branded credentials the moment a student qualifies.',
    icon: (
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
    ),
  },
  {
    title: 'Adaptive Learning Paths',
    description:
      'Enforce section- and course-level prerequisites. Require, say, 80% completion of one module before the next unlocks — building structured, guided journeys.',
    icon: (
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
    ),
  },
  {
    title: 'Your Own Payment Gateways',
    description:
      'Connect your preferred providers directly. Localized billing, currency definitions, and full transaction tracking — with 0% platform fees on every sale.',
    icon: (
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
    ),
  },
  {
    title: 'Dynamic Form & Validation Builder',
    description:
      'Design custom registration workflows with strict rules — character limits, regex matches, checkbox thresholds, and file-upload type validation, all configurable.',
    icon: (
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
    ),
  },
  {
    title: 'Monetization & Coupons',
    description:
      'Build subscription tiers, coupon policies, duration-limited access, fixed-end enrollments, and student-requested extensions — flexible pricing for any model.',
    icon: (
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 7h.01M7 3h5a1.99 1.99 0 011.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.99 1.99 0 013 12V7a4 4 0 014-4z" />
    ),
  },
  {
    title: 'Catalog, Bundles & Roles',
    description:
      'Organize courses into categories and multi-course bundles, map instructors and learning outcomes, and assign granular role-based permissions to your team.',
    icon: (
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
    ),
  },
];

function GoldIcon({ children }) {
  return (
    <div className="w-12 h-12 rounded-xl bg-brand-blue-light border border-brand-blue-lighter group-hover:border-brand-gold/50 flex items-center justify-center mb-5 shadow-[0_0_20px_rgba(255,215,0,0.08)] transition-colors">
      <svg className="w-6 h-6 text-brand-gold" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        {children}
      </svg>
    </div>
  );
}

export default function Features() {
  return (
    <section id="ai-features" className="py-24 bg-brand-blue relative">
      <div className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-brand-gold/30 to-transparent"></div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* ---- AI capabilities ---- */}
        <div className="text-center max-w-3xl mx-auto mb-16">
          <h2 className="text-brand-gold font-semibold tracking-wide uppercase text-sm mb-3 font-display">Intelligence Core</h2>
          <h3 className="text-4xl md:text-5xl font-display font-bold text-white mb-6">AI that teaches alongside you</h3>
          <p className="text-xl text-gray-300">
            Stop spending nights writing and grading tests. SEBAYT&apos;s AI works directly with your
            course content — generating assessments, grading submissions, and answering students in real time.
          </p>
        </div>

        {/* Bento grid */}
        <div className="grid lg:grid-cols-3 gap-6 mb-28">
          {/* Big: Automated Question Generation */}
          <div className="lg:col-span-2 glass-panel card-sheen rounded-2xl border border-brand-blue-lighter/80 hover:border-brand-gold/40 transition-all duration-300 group p-8 relative overflow-hidden">
            <div className="absolute -right-12 -top-12 w-40 h-40 bg-brand-gold/10 rounded-full blur-2xl group-hover:bg-brand-gold/20 transition-all"></div>
            <div className="relative">
              <GoldIcon>
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 4a2 2 0 114 0v1a1 1 0 001 1h3a1 1 0 011 1v3a1 1 0 01-1 1h-1a2 2 0 100 4h1a1 1 0 011 1v3a1 1 0 01-1 1h-3a1 1 0 01-1-1v-1a2 2 0 10-4 0v1a1 1 0 01-1 1H7a1 1 0 01-1-1v-3a1 1 0 00-1-1H4a2 2 0 110-4h1a1 1 0 001-1V7a1 1 0 011-1h3a1 1 0 001-1V4z" />
              </GoldIcon>
              <h4 className="text-2xl font-display font-semibold text-white mb-3">Automated Question Generation</h4>
              <p className="text-gray-300 leading-relaxed max-w-xl mb-6">
                Turn any video or learning resource into a complete assessment in seconds. The AI drafts
                questions, assigns points and rubrics, and lets instructors approve everything before it
                reaches students — saving hundreds of hours of manual prep.
              </p>
              <div className="bg-brand-blue/60 border border-brand-blue-lighter/60 rounded-xl p-4 font-mono text-xs text-gray-300 max-w-xl">
                <span className="text-brand-gold">{'// from “Indexing in MongoDB.mp4”'}</span>
                <br />
                “Explain how a compound index changes the query plan for a range filter.”
                <div className="mt-3 flex flex-wrap gap-2 font-sans">
                  <span className="bg-brand-gold/15 text-brand-gold px-2 py-0.5 rounded border border-brand-gold/20">10 pts</span>
                  <span className="bg-brand-blue-lighter/60 text-gray-300 px-2 py-0.5 rounded">Short answer</span>
                  <span className="bg-brand-blue-lighter/60 text-gray-300 px-2 py-0.5 rounded">Rubric attached</span>
                </div>
              </div>
            </div>
          </div>

          {/* Instant grading */}
          <div className="glass-panel card-sheen rounded-2xl border border-brand-blue-lighter/80 hover:border-brand-gold/40 transition-all duration-300 group p-8 relative overflow-hidden">
            <div className="absolute -right-10 -top-10 w-28 h-28 bg-brand-gold/10 rounded-full blur-xl group-hover:bg-brand-gold/20 transition-all"></div>
            <div className="relative">
              <GoldIcon>
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </GoldIcon>
              <h4 className="text-2xl font-display font-semibold text-white mb-3">Instant AI Grading</h4>
              <p className="text-gray-300 leading-relaxed">
                Submissions are checked against each question&apos;s rubric with a transparent score and
                confidence — instant feedback for students, full override control for instructors.
              </p>
            </div>
          </div>

          {/* Video assistant */}
          <div className="glass-panel card-sheen rounded-2xl border border-brand-blue-lighter/80 hover:border-brand-gold/40 transition-all duration-300 group p-8 relative overflow-hidden">
            <div className="absolute -right-10 -top-10 w-28 h-28 bg-brand-gold/10 rounded-full blur-xl group-hover:bg-brand-gold/20 transition-all"></div>
            <div className="relative">
              <GoldIcon>
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
              </GoldIcon>
              <h4 className="text-2xl font-display font-semibold text-white mb-3">Contextual Video Assistant</h4>
              <p className="text-gray-300 leading-relaxed">
                Students chat with an AI tutor beside any lecture. It answers from that video&apos;s
                transcript and course material — and points to the exact timestamp a concept appears.
              </p>
            </div>
          </div>

          {/* Big: Bloom's taxonomy */}
          <div className="lg:col-span-2 glass-panel card-sheen rounded-2xl border border-brand-blue-lighter/80 hover:border-brand-gold/40 transition-all duration-300 group p-8 relative overflow-hidden">
            <div className="absolute -right-12 -bottom-12 w-40 h-40 bg-brand-gold/10 rounded-full blur-2xl group-hover:bg-brand-gold/20 transition-all"></div>
            <div className="relative flex flex-col md:flex-row md:items-center gap-6">
              <div className="flex-1">
                <GoldIcon>
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
                </GoldIcon>
                <h4 className="text-2xl font-display font-semibold text-white mb-3">Bloom&apos;s Taxonomy Generation &amp; Classification</h4>
                <p className="text-gray-300 leading-relaxed">
                  Generate questions calibrated to every cognitive tier — and let the AI automatically
                  classify each one, from basic recall to higher-order evaluation and creation. Build
                  balanced assessments that genuinely measure understanding.
                </p>
              </div>
              <div className="md:w-44 shrink-0 flex flex-col gap-2">
                {bloomPills.map((pill, i) => (
                  <div
                    key={pill}
                    className="text-center text-xs font-medium text-brand-blue rounded-md py-2"
                    style={{
                      width: `${60 + i * 8}%`,
                      marginLeft: 'auto',
                      background: `linear-gradient(90deg, rgba(255,215,0,${0.55 + i * 0.08}), rgba(204,168,0,${0.5 + i * 0.08}))`,
                    }}
                  >
                    {pill}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* ---- Platform features ---- */}
        <div id="core-features" className="text-center max-w-3xl mx-auto mb-16 scroll-mt-24">
          <h2 className="text-brand-gold font-semibold tracking-wide uppercase text-sm mb-3 font-display">The complete platform</h2>
          <h3 className="text-4xl md:text-5xl font-display font-bold text-white mb-6">Everything an academy needs — built in</h3>
          <p className="text-xl text-gray-300">
            Beyond the AI, SEBAYT ships the full toolkit to run a serious learning business: branding,
            payments, certificates, access control, and more.
          </p>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {dbFeatures.map((feature, index) => (
            <div
              key={index}
              className="group p-8 rounded-2xl bg-brand-blue-light/50 border border-brand-blue-lighter hover:bg-brand-blue-light hover:-translate-y-1 transition-all duration-300"
            >
              <GoldIcon>{feature.icon}</GoldIcon>
              <h4 className="text-xl font-display font-bold text-white mb-3">{feature.title}</h4>
              <p className="text-gray-400 leading-relaxed">{feature.description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
