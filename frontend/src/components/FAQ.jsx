'use client';

import { useState } from 'react';

const faqs = [
  {
    q: 'What exactly can I build with SEBAYT?',
    a: 'A complete, fully branded learning management system — your own logo, custom domain, currency, registration flow, course catalog, bundles, certificates, and monetization. Think of it as Shopify, but for online academies instead of stores.',
  },
  {
    q: 'How does the AI question generation work?',
    a: 'Point the engine at a video or learning resource and it drafts assessment questions automatically, assigns point values and rubrics, and classifies each question against Bloom’s Taxonomy — from Remember up to Create. You review and approve before anything goes live.',
  },
  {
    q: 'Can AI really grade student answers?',
    a: 'Yes. Submissions are scored against the rubric attached to each question, with a confidence score and reasoning you can audit. Instructors keep full control to override any grade.',
  },
  {
    q: 'What is the contextual video assistant?',
    a: 'Every lecture video gets an AI assistant that students can chat with in real time. It answers questions using that video’s transcript and the surrounding course material, and can point students to the exact moment a concept is explained.',
  },
  {
    q: 'Do you take a cut of my revenue?',
    a: 'No. SEBAYT charges 0% transaction fees. You connect your own payment gateways, set your own prices, coupons, and access policies, and keep what you earn.',
  },
  {
    q: 'Do I need any technical skills?',
    a: 'None. Everything — branding, course building, certificate design, registration forms, and payments — is configured through a visual interface. No code, no servers to manage.',
  },
];

function Item({ faq, isOpen, onToggle }) {
  return (
    <div className="glass-panel rounded-2xl border border-brand-blue-lighter/60 overflow-hidden transition-colors hover:border-brand-gold/30">
      <button
        onClick={onToggle}
        className="w-full flex items-center justify-between gap-4 text-left px-6 py-5"
        aria-expanded={isOpen}
      >
        <span className="text-lg font-display font-semibold text-white">{faq.q}</span>
        <span
          className={`shrink-0 w-8 h-8 rounded-full border border-brand-gold/40 text-brand-gold flex items-center justify-center transition-transform duration-300 ${
            isOpen ? 'rotate-45 bg-brand-gold/10' : ''
          }`}
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
        </span>
      </button>
      <div
        className={`grid transition-all duration-300 ease-in-out ${
          isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
        }`}
      >
        <div className="overflow-hidden">
          <p className="px-6 pb-6 text-gray-400 leading-relaxed">{faq.a}</p>
        </div>
      </div>
    </div>
  );
}

export default function FAQ() {
  const [open, setOpen] = useState(0);

  return (
    <section className="py-24 bg-brand-blue relative">
      <div className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-brand-gold/20 to-transparent"></div>
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-2xl mx-auto mb-14">
          <h2 className="text-brand-gold font-semibold tracking-wide uppercase text-sm mb-3 font-display">Questions, answered</h2>
          <h3 className="text-4xl md:text-5xl font-display font-bold text-white">Frequently asked questions</h3>
        </div>
        <div className="space-y-4">
          {faqs.map((faq, i) => (
            <Item key={i} faq={faq} isOpen={open === i} onToggle={() => setOpen(open === i ? -1 : i)} />
          ))}
        </div>
      </div>
    </section>
  );
}
