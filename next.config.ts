import { readdirSync } from "node:fs";
import { join } from "node:path";
import type { NextConfig } from "next";

/**
 * First path segments of the app's own pages (route groups opened): the panel,
 * sign-in, legal pages... Never inside another site's frame. What is left is
 * a business's booking pages and the client's appointment page (`reserva`),
 * which businesses may embed in their own website (/panel/compartir).
 */
function ownRoutes(dir = join(process.cwd(), "src/app")): string[] {
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .flatMap((entry) =>
      entry.name.startsWith("(")
        ? ownRoutes(join(dir, entry.name))
        : entry.name.startsWith("[") ||
            entry.name.startsWith("_") ||
            entry.name === "reserva"
          ? []
          : [entry.name],
    );
}

const own = ownRoutes().join("|");
const noFraming = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
];

const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), payment=()",
          },
        ],
      },
      { source: "/", headers: noFraming },
      { source: `/:first(${own})/:rest*`, headers: noFraming },
      {
        // Business and appointment pages: any https website may frame them.
        source: `/:first((?!(?:${own})(?:/|$))[^/.]+)/:rest*`,
        headers: [
          {
            key: "Content-Security-Policy",
            value: "frame-ancestors https: http://localhost:*",
          },
        ],
      },
    ];
  },
  // Read at run time by src/lib/legal-docs.ts.
  outputFileTracingIncludes: { "/**": ["./src/legal/*.md"] },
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
