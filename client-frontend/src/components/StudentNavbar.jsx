'use client';

import { useState } from 'react';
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
  const [open, setOpen] = useState(false);
  const { authed: signedIn } = useCart();
  const links = [
    { href: '/courses', label: 'Courses' },
    ...(commerceEnabled ? [{ href: '/pricing', label: 'Pricing' }] : []),
    ...(signedIn
      ? [
          { href: '/learn', label: 'My learning' },
          { href: '/certificates', label: 'Certificates' }
        ]
      : [])
  ];

  return (
    <header className="site-header site-navbar">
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
          className="site-navbar-toggle"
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
