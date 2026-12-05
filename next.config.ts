import type { NextConfig } from "next";

const config: NextConfig = {
  distDir: process.env.BASSNIFF_DIST_DIR || ".next/bassniff",
  turbopack: { root: __dirname },
  logging: { incomingRequests: false },
  poweredByHeader: false,
  devIndicators: false,
  async headers() {
    return [
      { source: "/daftar/perfumer/:path*", headers: [
        { key: "Cache-Control", value: "no-store" },
        { key: "Referrer-Policy", value: "no-referrer" },
      ] },
      { source: "/tester/:path*", headers: [
        { key: "Cache-Control", value: "no-store" },
        { key: "Referrer-Policy", value: "no-referrer" },
      ] },
    ];
  },
};
export default config;
