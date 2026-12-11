import type { NextConfig } from "next";

// Every page is per-user and reads live Salesforce data, so pages render on each request (no prerendering).
const nextConfig: NextConfig = {
  poweredByHeader: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
