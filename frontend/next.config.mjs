/** @type {import('next').NextConfig} */
const nextConfig = {
  // Keep production builds away from Turbopack's live development cache.
  // Running `next build` while `next dev` is active can otherwise replace
  // HMR chunks underneath the browser and cause ChunkLoadError failures.
  distDir: process.env.NODE_ENV === 'production' ? '.next-build' : '.next',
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
