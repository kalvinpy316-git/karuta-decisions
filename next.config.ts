import path from "node:path";
import type { NextConfig } from "next";

// `npm run release` builds a slim, self-contained copy for sharing (see scripts/pack-release.mjs).
const release = !!process.env.KARUTA_RELEASE;

const nextConfig: NextConfig = {
  // Native SQLite driver: load it from node_modules at runtime instead of bundling it.
  serverExternalPackages: ["@libsql/client", "libsql"],
  // The desktop app keeps its own production build so it never clashes with `npm run dev`; the release build has its own too.
  distDir: release ? ".next-release" : process.env.KARUTA_DESKTOP ? ".next-desktop" : ".next",
  // Release: copy only the server files and the node_modules they actually use.
  ...(release
    ? {
        output: "standalone" as const,
        outputFileTracingRoot: path.resolve("."),
        // Leave out build-only tools (no next/image, so no sharp). Your data and card art are removed by the pack script.
        outputFileTracingExcludes: {
          "*": ["node_modules/typescript/**", "node_modules/sharp/**", "node_modules/@img/**"],
        },
        // libsql loads its Windows binary (and detect-libc) at runtime, so tracing misses them.
        outputFileTracingIncludes: { "*": ["node_modules/@libsql/win32-x64-msvc/**", "node_modules/detect-libc/**"] },
      }
    : {}),
  devIndicators: false,
  // The Shop tab became Tools â†’ Shop.
  async redirects() {
    return [{ source: "/shop", destination: "/tools", permanent: false }];
  },
};

export default nextConfig;
