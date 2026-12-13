import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  output: 'export',
  images: { unoptimized: true },
  allowedDevOrigins: ['127.0.0.1'],
  experimental: {
    // Keep Next's build output writes in one worker in the Windows workspace.
    cpus: 1,
    staticGenerationMaxConcurrency: 1,
  },
};

export default nextConfig;
