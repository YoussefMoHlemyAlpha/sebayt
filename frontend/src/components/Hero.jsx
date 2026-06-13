import Link from 'next/link';

const bloomLevels = [
  { label: 'Create', w: 'w-[44%]' },
  { label: 'Evaluate', w: 'w-[56%]' },
  { label: 'Analyze', w: 'w-[68%]' },
  { label: 'Apply', w: 'w-[80%]' },
  { label: 'Understand', w: 'w-[92%]' },
  { label: 'Remember', w: 'w-full' },
];

export default function Hero() {
  return (
    <section className="relative pt-36 pb-24 lg:pt-44 lg:pb-32 overflow-hidden bg-brand-blue">
      {/* Aurora background glows */}
      <div className="absolute -top-32 left-1/4 w-[40rem] h-[40rem] bg-brand-gold/12 rounded-full blur-[150px] mix-blend-screen pointer-events-none animate-aurora"></div>
      <div className="absolute top-1/3 -right-20 w-[45rem] h-[45rem] bg-blue-500/15 rounded-full blur-[150px] mix-blend-screen pointer-events-none animate-aurora"></div>
      <div className="absolute bottom-0 left-0 w-[35rem] h-[35rem] bg-brand-blue-lighter/40 rounded-full blur-[130px] pointer-events-none"></div>

      {/* Grid overlay */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#ffffff06_1px,transparent_1px),linear-gradient(to_bottom,#ffffff06_1px,transparent_1px)] bg-[size:4rem_4rem] [mask-image:radial-gradient(ellipse_70%_60%_at_50%_0%,#000_60%,transparent_100%)] pointer-events-none"></div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        <div className="grid lg:grid-cols-2 gap-16 lg:gap-10 items-center">
          {/* Left: copy */}
          <div className="text-center lg:text-left animate-fade-up">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full glass-panel mb-7">
              <span className="flex h-2 w-2 rounded-full bg-brand-gold animate-pulse"></span>
              <span className="text-sm font-medium text-brand-gold font-display">The Shopify for Learning Platforms</span>
            </div>

            <h1 className="text-5xl md:text-6xl xl:text-7xl font-display font-extrabold tracking-tight mb-6 leading-[1.05]">
              Build &amp; Launch Your Own
              <br />
              <span className="text-gradient-gold">AI-Powered Academy</span>
            </h1>

            <p className="max-w-xl mx-auto lg:mx-0 text-lg md:text-xl text-gray-300 mb-9 leading-relaxed">
              SEBAYT lets you design, brand, and monetize a complete learning
              management system — no code required. Sell courses, issue certificates,
              and let built-in AI generate &amp; grade assessments, answer students inside
              every video, and align it all to Bloom&apos;s Taxonomy.
            </p>

            <div className="flex flex-col sm:flex-row justify-center lg:justify-start items-center gap-4">
              <Link href="/signup" className="btn-primary text-lg px-9 py-4 w-full sm:w-auto text-center glow-hover shadow-lg">
                Sign Up Free
              </Link>
              <Link href="/login" className="btn-secondary text-lg px-9 py-4 w-full sm:w-auto text-center">
                Sign In
              </Link>
            </div>

            <div className="mt-8 flex flex-wrap justify-center lg:justify-start items-center gap-x-7 gap-y-3 text-sm text-gray-400">
              {['No credit card required', '0% transaction fees', 'Launch in minutes'].map((t) => (
                <span key={t} className="inline-flex items-center gap-2">
                  <svg className="w-4 h-4 text-brand-gold" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                  </svg>
                  {t}
                </span>
              ))}
            </div>
          </div>

          {/* Right: innovative AI showcase composition */}
          <div className="relative h-[30rem] sm:h-[34rem] lg:h-[38rem] hidden sm:block">
            {/* Halo */}
            <div className="absolute inset-8 bg-brand-gold/10 rounded-full blur-[80px] pointer-events-none"></div>

            {/* Center card: Bloom's Taxonomy engine */}
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[19rem] lg:w-[21rem] glass-panel gold-ring rounded-2xl p-6 shadow-2xl animate-float-slow">
              <div className="flex items-center justify-between mb-5">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-lg bg-brand-gold/15 flex items-center justify-center">
                    <svg className="w-5 h-5 text-brand-gold" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
                    </svg>
                  </div>
                  <div>
                    <p className="text-white font-display font-semibold text-sm leading-tight">Bloom&apos;s Taxonomy</p>
                    <p className="text-[11px] text-gray-400 leading-tight">Cognitive classification</p>
                  </div>
                </div>
                <span className="text-[10px] font-mono text-brand-gold bg-brand-gold/10 px-2 py-0.5 rounded-full border border-brand-gold/20">AI</span>
              </div>

              {/* Pyramid */}
              <div className="flex flex-col items-center gap-1.5">
                {bloomLevels.map((lvl, i) => (
                  <div
                    key={lvl.label}
                    className={`${lvl.w} h-8 rounded-md flex items-center justify-center text-[11px] font-medium text-brand-blue`}
                    style={{
                      background: `linear-gradient(90deg, rgba(255,215,0,${0.95 - i * 0.11}), rgba(204,168,0,${0.9 - i * 0.11}))`,
                    }}
                  >
                    {lvl.label}
                  </div>
                ))}
              </div>
            </div>

            {/* Floating card top-left: Video assistant */}
            <div className="absolute top-2 left-0 lg:-left-6 w-60 glass-panel rounded-xl p-4 shadow-xl animate-float-delayed">
              <div className="relative rounded-lg overflow-hidden bg-brand-blue-light h-20 mb-3 border border-brand-blue-lighter/50">
                <div className="absolute inset-0 bg-gradient-to-br from-brand-blue-lighter/60 to-brand-blue"></div>
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="w-9 h-9 rounded-full bg-brand-gold/90 flex items-center justify-center">
                    <svg className="w-4 h-4 text-brand-blue ml-0.5" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z" /></svg>
                  </div>
                </div>
                <span className="absolute bottom-1.5 right-2 text-[9px] font-mono text-gray-300 bg-black/40 px-1.5 rounded">12:04</span>
              </div>
              <div className="flex gap-2 mb-2">
                <div className="shrink-0 w-6 h-6 rounded-full bg-brand-blue-lighter flex items-center justify-center text-[10px] text-gray-300">S</div>
                <div className="bg-brand-blue-light/80 rounded-lg rounded-tl-none px-2.5 py-1.5 text-[11px] text-gray-300">What does indexing do here?</div>
              </div>
              <div className="flex gap-2 flex-row-reverse">
                <div className="shrink-0 w-6 h-6 rounded-full bg-brand-gold flex items-center justify-center text-[10px] text-brand-blue font-bold">AI</div>
                <div className="bg-brand-gold/15 border border-brand-gold/20 rounded-lg rounded-tr-none px-2.5 py-1.5 text-[11px] text-gray-200">
                  At 12:04 the instructor adds an index to speed lookups
                  <span className="inline-block w-1.5 h-3 bg-brand-gold/70 ml-0.5 align-middle animate-blink"></span>
                </div>
              </div>
            </div>

            {/* Floating card bottom-right: Auto-generated + graded question */}
            <div className="absolute bottom-2 right-0 lg:-right-4 w-64 glass-panel rounded-xl p-4 shadow-xl animate-float">
              <div className="flex items-center justify-between mb-3">
                <span className="text-[10px] uppercase tracking-wider text-gray-400 font-display">Auto-generated</span>
                <span className="text-[10px] font-medium text-brand-gold bg-brand-gold/10 px-2 py-0.5 rounded-full border border-brand-gold/20">Evaluate · L5</span>
              </div>
              <p className="text-xs text-gray-200 leading-relaxed mb-3">
                Evaluate when a reference outperforms an embedded document for read-heavy workloads.
              </p>
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-[11px] text-green-400 bg-green-500/10 border border-green-500/20 rounded px-2 py-1.5">
                  <svg className="w-3.5 h-3.5 shrink-0" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" /></svg>
                  Auto-graded · 9.5 / 10
                </div>
                <div className="flex items-center justify-between text-[10px] text-gray-400 px-0.5">
                  <span>Rubric matched</span>
                  <span className="text-brand-gold">98% confidence</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
