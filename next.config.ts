import type { NextConfig } from "next";

const securityHeaders = [
  // Browsers must use https for this address from now on. Covers this subdomain only.
  { key: "Strict-Transport-Security", value: "max-age=31536000" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "same-origin" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: "X-Robots-Tag", value: "noindex, nofollow" }
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Naming any address makes the development server refuse its live-reload channel to every site that isn't listed.
  // "localhost" is always allowed.
  allowedDevOrigins: ["127.0.0.1"],
  // Carries its own WebAssembly decoder; load it as is instead of bundling it.
  serverExternalPackages: ["libheif-js"],
  // Files each server function takes along. Never this computer's settings or photos, even if someone
  // deploys from a folder that has them; always the photo library's Linux files, which Vercel needs.
  outputFileTracingExcludes: { "/**": ["./.env*", "./.uploads/**", "./receipts/**", "./tests/**"] },
  outputFileTracingIncludes: {
    "/api/receipts": ["./node_modules/@img/sharp-linux-x64/**", "./node_modules/@img/sharp-libvips-linux-x64/**"],
    "/api/ocr": ["./node_modules/@img/sharp-linux-x64/**", "./node_modules/@img/sharp-libvips-linux-x64/**"]
  },
  // The app serves no resized images, and the image optimizer is a large thing to leave open to everyone.
  images: { unoptimized: true },
  eslint: {
    // CI runs lint via `npm run lint`; skip duplicate build-time lint step.
    ignoreDuringBuilds: true
  },
  headers: async () => [{ source: "/:path*", headers: securityHeaders }]
};

export default nextConfig;
