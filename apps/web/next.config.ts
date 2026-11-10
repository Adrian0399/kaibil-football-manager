import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Paquetes del monorepo escritos en TypeScript
  transpilePackages: ["@kaibil/domain"],
  cacheComponents: true,
  partialPrefetching: true,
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
