/**
 * @module next-config
 * Configures the Next.js API host and response security headers; consumed by the Next.js runtime/build.
 */
import type { NextConfig } from "next";

const config: NextConfig = {
  poweredByHeader: false,
  /**
   * Applies a restrictive policy suitable for this JSON-only backend.
   * @returns Header rules for every path; Next.js applies them when serving responses.
   */
  async headers() {
    return [{ source: "/:path*", headers: [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "no-referrer" },
      { key: "X-Frame-Options", value: "DENY" },
      // TODO: Revisit this policy if HTML pages are added; it currently blocks browser resource loading.
      { key: "Content-Security-Policy", value: "default-src 'none'; frame-ancestors 'none'" }
    ] }];
  }
};
export default config;
