const items = [
  'Universities',
  'Bootcamps',
  'Corporate Training',
  'Online Coaches',
  'K-12 Academies',
  'Certification Bodies',
  'Professional Institutes',
  'Creators',
];

export default function Marquee() {
  return (
    <section className="py-10 bg-brand-blue border-y border-brand-blue-lighter/40 relative overflow-hidden">
      <p className="text-center text-xs uppercase tracking-[0.2em] text-gray-500 font-display mb-6">
        Powering learning platforms for every kind of educator
      </p>
      <div className="relative max-w-full overflow-hidden [mask-image:linear-gradient(to_right,transparent,#000_12%,#000_88%,transparent)]">
        <div className="flex w-max animate-marquee gap-12 pr-12">
          {[...items, ...items].map((item, i) => (
            <span
              key={i}
              className="text-xl md:text-2xl font-display font-semibold text-gray-500/70 whitespace-nowrap flex items-center gap-3"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-brand-gold/50"></span>
              {item}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
