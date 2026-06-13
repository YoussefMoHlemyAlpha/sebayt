const steps = [
  {
    num: '01',
    title: 'Brand your platform',
    description:
      'Set your logo, domain, currency, and a custom registration flow. Define exactly which fields students fill in — with validation rules built right in.',
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21a4 4 0 01-4-4V5a2 2 0 012-2h4a2 2 0 012 2v12a4 4 0 01-4 4zm0 0h12a2 2 0 002-2v-4a2 2 0 00-2-2h-2.343M11 7.343l1.657-1.657a2 2 0 012.828 0l2.829 2.829a2 2 0 010 2.828l-8.486 8.485M7 17h.01" />
      </svg>
    ),
  },
  {
    num: '02',
    title: 'Build courses with AI',
    description:
      'Upload videos and resources, then let AI generate assessments, classify them by Bloom’s Taxonomy, and attach a contextual chat assistant to every lecture.',
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
      </svg>
    ),
  },
  {
    num: '03',
    title: 'Monetize & scale',
    description:
      'Connect your own payment gateways, design subscription tiers and coupons, issue branded certificates, and grow — with zero platform transaction fees.',
    icon: (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 7h6m0 10v-3m-3 3h.01M9 17h.01M9 14h.01M12 14h.01M15 11h.01M12 11h.01M9 11h.01M7 21h10a2 2 0 002-2V5a2 2 0 00-2-2H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
      </svg>
    ),
  },
];

export default function HowItWorks() {
  return (
    <section id="how-it-works" className="py-24 bg-brand-blue-light relative overflow-hidden">
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[50rem] h-[20rem] bg-brand-gold/5 rounded-full blur-[120px] pointer-events-none"></div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        <div className="text-center max-w-3xl mx-auto mb-16">
          <h2 className="text-brand-gold font-semibold tracking-wide uppercase text-sm mb-3 font-display">From idea to launch</h2>
          <h3 className="text-4xl md:text-5xl font-display font-bold text-white mb-6">Your academy, live in three steps</h3>
          <p className="text-xl text-gray-300">
            No engineers, no servers, no plugins to wrangle. SEBAYT handles the infrastructure so you can focus on teaching.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-8 relative">
          {/* Connecting line */}
          <div className="hidden md:block absolute top-12 left-[16%] right-[16%] h-px bg-gradient-to-r from-transparent via-brand-gold/30 to-transparent"></div>

          {steps.map((step) => (
            <div key={step.num} className="relative text-center md:text-left">
              <div className="flex justify-center md:justify-start mb-6">
                <div className="relative w-16 h-16 rounded-2xl glass-panel gold-ring flex items-center justify-center text-brand-gold">
                  {step.icon}
                  <span className="absolute -top-3 -right-3 w-8 h-8 rounded-full bg-gradient-to-br from-brand-gold to-brand-gold-dark text-brand-blue text-xs font-bold font-display flex items-center justify-center shadow-lg">
                    {step.num}
                  </span>
                </div>
              </div>
              <h4 className="text-2xl font-display font-bold text-white mb-3">{step.title}</h4>
              <p className="text-gray-400 leading-relaxed">{step.description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
