import Link from 'next/link';
import Navbar from '@/components/Navbar';
import Hero from '@/components/Hero';
import Marquee from '@/components/Marquee';
import Features from '@/components/Features';
import HowItWorks from '@/components/HowItWorks';
import Stats from '@/components/Stats';
import Pricing from '@/components/Pricing';
import FAQ from '@/components/FAQ';
import Footer from '@/components/Footer';

export default function Home() {
  return (
    <>
      <Navbar />
      <main className="flex-1 bg-brand-blue">
        <Hero />
        <Marquee />
        <Features />
        <HowItWorks />
        <Stats />

        {/* CTA Banner */}
        <section className="py-24 relative overflow-hidden bg-brand-blue border-y border-brand-blue-lighter">
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[50rem] h-[30rem] bg-brand-gold/10 rounded-full blur-[120px] pointer-events-none"></div>
          <div className="absolute inset-0 bg-[linear-gradient(to_right,#ffffff05_1px,transparent_1px),linear-gradient(to_bottom,#ffffff05_1px,transparent_1px)] bg-[size:3rem_3rem] [mask-image:radial-gradient(ellipse_50%_60%_at_50%_50%,#000_40%,transparent_100%)] pointer-events-none"></div>
          <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 text-center">
            <h3 className="text-4xl md:text-6xl font-display font-bold text-white mb-6 leading-tight">
              Launch your <span className="text-gradient-gold">AI-powered academy</span> today
            </h3>
            <p className="text-xl text-gray-300 max-w-2xl mx-auto mb-10">
              Join the educators building smarter learning platforms on SEBAYT — fully branded,
              fully owned, and supercharged with AI.
            </p>
            <div className="flex flex-col sm:flex-row justify-center items-center gap-4">
              <Link href="/signup" className="btn-primary text-lg px-10 py-4 w-full sm:w-auto text-center glow-hover">
                Sign Up Free
              </Link>
              <Link href="/login" className="btn-secondary text-lg px-10 py-4 w-full sm:w-auto text-center">
                Sign In
              </Link>
            </div>
          </div>
        </section>

        <Pricing />
        <FAQ />
      </main>
      <Footer />
    </>
  );
}
