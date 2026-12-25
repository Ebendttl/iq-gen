import type { NextConfig } from 'next';

const config: NextConfig = {
  reactStrictMode: true,
  devIndicators: false,
  agentRules: false,
  // Links to the sample run shared before there were results.
  redirects: async () => [{ source: '/runs/sample-customer-success-manager', destination: '/runs/customer-success-manager', permanent: false }],
};
export default config;
