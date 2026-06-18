/** @type {import('next').NextConfig} */
const nextConfig = {
  // The tenant storefront is rendered per-host (subdomain or custom domain),
  // so pages that read the Host header are dynamic by nature.
  // Production and development use separate output folders so a build cannot
  // invalidate Turbopack HMR chunks served by an active dev process.
  distDir: process.env.NODE_ENV === 'production' ? '.next-build' : '.next',
};

export default nextConfig;
