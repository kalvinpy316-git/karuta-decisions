import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Native SQLite driver: load it from node_modules at runtime instead of bundling it.
  serverExternalPackages: ["@libsql/client", "libsql"],
  // The desktop app keeps its own production build so it never clashes with `npm run dev`.
  distDir: process.env.KARUTA_DESKTOP ? ".next-desktop" : ".next",
  devIndicators: false,
  // The Shop tab became Tools → Shop.
  async redirects() {
    return [{ source: "/shop", destination: "/tools", permanent: false }];
  },
};

export default nextConfig;
