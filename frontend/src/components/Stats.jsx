const stats = [
  { value: '0%', label: 'Platform transaction fees' },
  { value: '6', label: "Bloom's cognitive levels generated" },
  { value: '24/7', label: 'AI assistant on every video' },
  { value: '10×', label: 'Faster assessment creation' },
];

export default function Stats() {
  return (
    <section className="py-16 bg-brand-blue relative overflow-hidden">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="glass-panel gold-ring rounded-3xl p-10 grid grid-cols-2 lg:grid-cols-4 gap-8">
          {stats.map((s) => (
            <div key={s.label} className="text-center">
              <div className="text-4xl md:text-5xl font-display font-extrabold text-gradient-gold mb-2">{s.value}</div>
              <div className="text-sm text-gray-400 leading-snug">{s.label}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
