const { PHASE_DEVELOPMENT_SERVER } = require('next/constants');

module.exports = (phase) => {
  const isDev = phase === PHASE_DEVELOPMENT_SERVER;
  const withPWA = require('next-pwa')({
    dest: 'public',
    register: true,
    skipWaiting: true,
    disable: isDev,
  });

  /** @type {import('next').NextConfig} */
  const nextConfig = {
    // Keep dev and build artifacts separate so concurrent next dev / next build never corrupt .next
    distDir: isDev ? '.next-dev' : '.next',
    output: 'standalone',
    typescript: {
      ignoreBuildErrors: true,
    },
    eslint: {
      ignoreDuringBuilds: true,
    },
    images: {
      unoptimized: true,
    },
  };

  return withPWA(nextConfig);
};
