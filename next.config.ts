import { realpathSync } from "node:fs";
import type { NextConfig } from "next";
import { staticSecurityHeaders } from "./src/lib/security-headers";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Use the on-disk casing so a miscased Windows shell path cannot leak into tracing.
  outputFileTracingRoot: realpathSync.native(process.cwd()),
  agentRules: false,
  // The Content-Security-Policy is set per request, with a nonce, in src/proxy.ts.
  async headers() {
    return [{ source: "/:path*", headers: staticSecurityHeaders }];
  },
};

export default nextConfig;
