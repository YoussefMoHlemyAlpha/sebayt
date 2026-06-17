/** @type {import('next').NextConfig} */
const nextConfig = {
  async redirects() {
    return [
      { source: '/admin', destination: '/dashboard', permanent: false },
      { source: '/admin/categories', destination: '/dashboard/categories', permanent: false },
      { source: '/admin/instructors', destination: '/dashboard/instructors', permanent: false },
      { source: '/admin/resources', destination: '/dashboard/resources', permanent: false },
      { source: '/admin/certificates', destination: '/dashboard/certificates', permanent: false },
      { source: '/admin/certificates/new', destination: '/dashboard/certificates/new', permanent: false },
      { source: '/admin/certificates/:id/edit', destination: '/dashboard/certificates/:id/edit', permanent: false }
    ];
  }
};

export default nextConfig;
