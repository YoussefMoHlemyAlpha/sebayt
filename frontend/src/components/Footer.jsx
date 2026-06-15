import Link from 'next/link';

export default function Footer() {
  return (
    <footer className="bg-brand-blue-lighter border-t border-brand-blue-light/50 pt-16 pb-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-12 mb-12">
          <div className="md:col-span-1">
            <Link href="/" className="text-2xl font-display font-bold flex items-center gap-2 mb-4">
              <div className="w-6 h-6 rounded-md bg-gradient-to-br from-brand-gold to-brand-gold-dark flex items-center justify-center text-brand-blue">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" /></svg>
              </div>
              <span className="text-white tracking-tight">SEBAYT <span className="text-brand-gold font-medium text-lg">LMS</span></span>
            </Link>
            <p className="text-gray-400 text-sm leading-relaxed mb-6">
              The Shopify for learning platforms — build, brand, and monetize your own AI-powered academy, no code required.
            </p>
            <div className="flex space-x-4">
              {/* Social Icons */}
              {['Twitter', 'LinkedIn', 'YouTube'].map((social) => (
                <a key={social} href="#" className="w-8 h-8 rounded-full bg-brand-blue flex items-center justify-center text-gray-400 hover:text-brand-gold hover:bg-brand-blue-light transition-colors">
                  <span className="sr-only">{social}</span>
                  <div className="w-4 h-4 bg-current" style={{ clipPath: 'polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)' }}></div>
                </a>
              ))}
            </div>
          </div>
          
          <div>
            <h4 className="text-white font-semibold mb-4">Product</h4>
            <ul className="space-y-2 text-sm text-gray-400">
              <li><Link href="#" className="hover:text-brand-gold transition-colors">Features</Link></li>
              <li><Link href="#" className="hover:text-brand-gold transition-colors">Pricing</Link></li>
              <li><Link href="#" className="hover:text-brand-gold transition-colors">Integrations</Link></li>
              <li><Link href="#" className="hover:text-brand-gold transition-colors">Changelog</Link></li>
            </ul>
          </div>
          
          <div>
            <h4 className="text-white font-semibold mb-4">Resources</h4>
            <ul className="space-y-2 text-sm text-gray-400">
              <li><Link href="#" className="hover:text-brand-gold transition-colors">Blog</Link></li>
              <li><Link href="#" className="hover:text-brand-gold transition-colors">Help Center</Link></li>
              <li><Link href="#" className="hover:text-brand-gold transition-colors">Community</Link></li>
              <li><Link href="#" className="hover:text-brand-gold transition-colors">Creator Academy</Link></li>
            </ul>
          </div>
          
          <div>
            <h4 className="text-white font-semibold mb-4">Legal</h4>
            <ul className="space-y-2 text-sm text-gray-400">
              <li><Link href="#" className="hover:text-brand-gold transition-colors">Privacy Policy</Link></li>
              <li><Link href="#" className="hover:text-brand-gold transition-colors">Terms of Service</Link></li>
              <li><Link href="#" className="hover:text-brand-gold transition-colors">Cookie Policy</Link></li>
            </ul>
          </div>
        </div>
        
        
        <div className="border-t border-brand-blue pt-8 flex flex-col md:flex-row justify-between items-center">
          <p className="text-gray-500 text-sm mb-4 md:mb-0">
            &copy; {new Date().getFullYear()} SEBAYT LMS Builder. All rights reserved.
          </p>
          <div className="flex items-center space-x-2 text-sm text-gray-500">
            <span>Made with</span>
            <svg className="w-4 h-4 text-brand-gold" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M3.172 5.172a4 4 0 015.656 0L10 6.343l1.172-1.171a4 4 0 115.656 5.656L10 17.657l-6.828-6.829a4 4 0 010-5.656z" clipRule="evenodd" />
            </svg>
            <span>for creators.</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
