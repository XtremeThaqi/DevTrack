import { realpathSync } from "node:fs";
import type { NextConfig } from "next";
import { staticSecurityHeaders } from "./src/lib/security-headers";
import { legacyProjectSections } from "./src/lib/project-sections";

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
  // The six project sections became four; old links still work.
  async redirects() {
    return Object.entries(legacyProjectSections).map(([old, destination]) => ({
      source: `/projects/:projectId/${old}`,
      destination: `/projects/:projectId/${destination}`,
      permanent: true,
    }));
  },
};

export default nextConfig;
