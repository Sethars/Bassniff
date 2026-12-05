import type { NextConfig } from "next";

const config: NextConfig = {
  distDir: ".next/bassniff",
  turbopack: { root: __dirname },
  logging: { incomingRequests: false },
  poweredByHeader: false,
  devIndicators: false,
  async headers() {
    return [
      { source: "/tester/:path*", headers: [
        { key: "Cache-Control", value: "no-store" },
        { key: "Referrer-Policy", value: "no-referrer" },
      ] },
      { source: "/daftar/perfumer/:path*", headers: [
        { key: "Cache-Control", value: "no-store" },
        { key: "Referrer-Policy", value: "no-referrer" },
      ] },
    ];
  },
};
export default config;
