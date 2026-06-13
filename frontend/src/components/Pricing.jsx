import Link from 'next/link';

export default function Pricing() {
  return (
    <section id="pricing" className="py-24 bg-brand-blue-light relative overflow-hidden">
      {/* Background flare */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[40rem] h-[40rem] bg-brand-gold/5 rounded-full blur-[100px] pointer-events-none"></div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        <div className="text-center max-w-3xl mx-auto mb-16">
          <h2 className="text-brand-gold font-semibold tracking-wide uppercase text-sm mb-3 font-display">Simple Pricing</h2>
          <h3 className="text-3xl md:text-4xl font-display font-bold text-white mb-6">Invest in your academy&apos;s growth</h3>
          <p className="text-xl text-gray-300">
            No hidden transaction fees. Complete pricing tiers tailored to your organization size.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-8 max-w-6xl mx-auto">
          {/* Starter Plan */}
          <div className="glass-panel p-8 rounded-3xl border border-brand-blue-lighter flex flex-col mt-4">
            <div className="mb-8">
              <h4 className="text-2xl font-display font-bold text-white mb-2">Starter</h4>
              <p className="text-gray-400 h-12">Perfect for launching your first course.</p>
              <div className="mt-4 flex items-baseline text-5xl font-extrabold text-white">
                $29<span className="text-xl font-medium text-gray-500 ml-1">/mo</span>
              </div>
            </div>
            <ul className="space-y-4 mb-8 flex-1 text-gray-300">
              {['1 Course Academy', 'Unlimited Students', 'Standard AI Question Bank', 'Basic Custom Forms', '0% Transaction Fee'].map((feature, i) => (
                <li key={i} className="flex items-center gap-3">
                  <svg className="w-5 h-5 text-brand-gold shrink-0" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                  </svg>
                  {feature}
                </li>
              ))}
            </ul>
            <Link href="/signup?plan=starter" className="btn-secondary w-full text-center py-3 block">
              Get Started
            </Link>
          </div>

          {/* Pro Plan - Highlighted */}
          <div className="glass-panel p-8 rounded-3xl border-2 border-brand-gold relative flex flex-col transform md:-translate-y-4 bg-brand-blue-lighter/40 shadow-[0_0_30px_rgba(255,215,0,0.15)]">
            <div className="absolute top-0 inset-x-0 transform -translate-y-1/2 flex justify-center">
              <span className="bg-gradient-to-r from-brand-gold to-brand-gold-dark text-brand-blue font-bold tracking-wider uppercase text-xs px-4 py-1 rounded-full">
                Most Popular
              </span>
            </div>
            <div className="mb-8 mt-2">
              <h4 className="text-2xl font-display font-bold text-white mb-2">Professional</h4>
              <p className="text-gray-400 h-12">For growing institutions that need full AI integration.</p>
              <div className="mt-4 flex items-baseline text-5xl font-extrabold text-white">
                $79<span className="text-xl font-medium text-gray-500 ml-1">/mo</span>
              </div>
            </div>
            <ul className="space-y-4 mb-8 flex-1 text-gray-300">
              {['Unlimited Courses & Bundles', 'Custom Domains & Gateway Routing', 'Bloom\'s Taxonomy AI Generator', 'Contextual Video Chat Assistants', 'Adaptive Prerequisites Engine', '0% Transaction Fee'].map((feature, i) => (
                <li key={i} className="flex items-center gap-3">
                  <svg className="w-5 h-5 text-brand-gold shrink-0" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                  </svg>
                  <span className={i > 3 ? "text-brand-gold font-medium" : ""}>{feature}</span>
                </li>
              ))}
            </ul>
            <Link href="/signup?plan=pro" className="btn-primary w-full text-center py-3 block text-lg glow-hover">
              Get Started
            </Link>
          </div>

          {/* Agency Plan */}
          <div className="glass-panel p-8 rounded-3xl border border-brand-blue-lighter flex flex-col mt-4">
            <div className="mb-8">
              <h4 className="text-2xl font-display font-bold text-white mb-2">Enterprise</h4>
              <p className="text-gray-400 h-12">Run multiple separate sub-academies seamlessly.</p>
              <div className="mt-4 flex items-baseline text-5xl font-extrabold text-white">
                $249<span className="text-xl font-medium text-gray-500 ml-1">/mo</span>
              </div>
            </div>
            <ul className="space-y-4 mb-8 flex-1 text-gray-300">
              {['5 Managed Sub-Academies', 'Dedicated AI Training Pipeline', 'Custom Form Validation Architect', 'API Custom Gateway Hookups', '0% Transaction Fee'].map((feature, i) => (
                <li key={i} className="flex items-center gap-3">
                  <svg className="w-5 h-5 text-brand-gold shrink-0" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                  </svg>
                  {feature}
                </li>
              ))}
            </ul>
            <Link href="/signup?plan=agency" className="btn-secondary w-full text-center py-3 block">
              Contact Sales
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
