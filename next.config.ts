import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The demo store reads data/demo/<slug>/dataset.json at runtime (paths are dynamic, so not traced).
  outputFileTracingIncludes: {
    "/c/[slug]": ["./data/demo/**/dataset.json"],
    "/admin/**": ["./data/demo/**/dataset.json"],
    "/api/**": ["./data/demo/**/dataset.json"],
  },
  experimental: {
    turbopackFileSystemCacheForDev: true,
  },
};

export default nextConfig;
