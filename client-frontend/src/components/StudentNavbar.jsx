'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { assetUrl } from '@/lib/theme';
import { useCart } from '@/components/CartProvider';
import MiniCart from '@/components/MiniCart';
import StudentHeaderActions from '@/components/StudentHeaderActions';

const isActive = (pathname, href) =>
  pathname === href || pathname.startsWith(`${href}/`);

export default function StudentNavbar({ lms, commerceEnabled = true }) {
  const pathname = usePathname();
  const headerRef = useRef(null);
  const [open, setOpen] = useState(false);
  const { authed: signedIn } = useCart();
  const catalog = lms.catalog || {};
  // Show "Plans" when ANY purchasable plan exists (platform, category, or bundle).
  const hasAnyPlans =
    commerceEnabled &&
    ((catalog.platformFromPrice !== null && catalog.platformFromPrice !== undefined) ||
      catalog.hasCategoryPlans ||
      catalog.hasBundlePlans);
  const hasInstructors = (catalog.instructorsTotal || catalog.instructors?.length || 0) > 0;
  const links = [
    { href: '/courses', label: 'Explore courses' },
    ...(hasAnyPlans ? [{ href: '/pricing', label: 'Plans' }] : []),
    ...(hasInstructors ? [{ href: '/instructors', label: 'Instructors' }] : []),
    ...(signedIn
      ? [
          { href: '/learn', label: 'My learning' },
          { href: '/quizzes', label: 'Quizzes' },
          { href: '/certificates', label: 'Certificates' }
        ]
      : [])
  ];

  useEffect(() => {
    if (!open) return undefined;
    const closeOnOutsideClick = (event) => {
      if (headerRef.current && !headerRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('mousedown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  useEffect(() => {
    const timer = window.setTimeout(() => setOpen(false), 0);
    return () => window.clearTimeout(timer);
  }, [pathname]);

  return (
    <header ref={headerRef} className={open ? 'site-header site-navbar is-open' : 'site-header site-navbar'}>
      <Link href="/" className="site-logo" onClick={() => setOpen(false)}>
        {lms.logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={assetUrl(lms.logo)} alt={`${lms.name} logo`} />
        ) : (
          <span>{(lms.name || '?').slice(0, 1).toUpperCase()}</span>
        )}
        <strong className="site-logo-name">{lms.name}</strong>
      </Link>

      <nav
        id="student-navigation"
        className={open ? 'site-navbar-links is-open' : 'site-navbar-links'}
        aria-label="Student navigation"
      >
        {links.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            aria-current={isActive(pathname, link.href) ? 'page' : undefined}
            onClick={() => setOpen(false)}
          >
            {link.label}
          </Link>
        ))}
      </nav>

      <div className="site-navbar-tools">
        <MiniCart commerceEnabled={commerceEnabled} />
        <StudentHeaderActions />
        <button
          type="button"
          className={open ? 'site-navbar-toggle is-open' : 'site-navbar-toggle'}
          aria-label={open ? 'Close navigation' : 'Open navigation'}
          aria-expanded={open}
          aria-controls="student-navigation"
          onClick={() => setOpen((value) => !value)}
        >
          <span />
          <span />
          <span />
        </button>
      </div>
    </header>
  );
}
