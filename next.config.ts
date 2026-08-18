import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  typedRoutes: true,
  // Next 16 removed the `eslint` config key; linting is a separate step
  // (`npm run lint`) and is not run as part of `next build`.
  typescript: { ignoreBuildErrors: false },
};

export default nextConfig;
