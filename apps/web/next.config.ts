import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Paquetes del monorepo escritos en TypeScript
  transpilePackages: ["@kaibil/domain", "@kaibil/contracts"],
  // La API vive en /api, igual que en producción detrás de Caddy: mismas cookies y mismo origen
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${process.env.API_URL ?? "http://localhost:4000"}/:path*` }]
  },
  // Encabezados de seguridad para todas las páginas. HSTS lo pone Caddy, que es quien sirve HTTPS.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // La cámara se usa para la foto del registro; nada más
          { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=()" },
        ],
      },
    ]
  },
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
