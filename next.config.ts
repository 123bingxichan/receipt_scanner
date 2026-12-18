import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Carries its own WebAssembly decoder; load it as is instead of bundling it.
  serverExternalPackages: ["heic-decode"],
  eslint: {
    // CI runs lint via `npm run lint`; skip duplicate build-time lint step.
    ignoreDuringBuilds: true
  }
};

export default nextConfig;
