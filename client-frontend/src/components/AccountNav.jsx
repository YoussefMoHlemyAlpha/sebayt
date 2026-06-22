'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const links = [
  { href: '/profile', label: 'Profile' },
  { href: '/certificates', label: 'Certificates' },
  { href: '/orders', label: 'Order history' }
];

export default function AccountNav() {
  const pathname = usePathname();

  return (
    <nav className="site-account-nav" aria-label="Account">
      {links.map((link) => (
        <Link
          key={link.href}
          href={link.href}
          aria-current={pathname === link.href ? 'page' : undefined}
        >
          {link.label}
        </Link>
      ))}
    </nav>
  );
}
