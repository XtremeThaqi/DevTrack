import { realpathSync } from "node:fs";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Use the on-disk casing so a miscased Windows shell path cannot leak into tracing.
  outputFileTracingRoot: realpathSync.native(process.cwd()),
  agentRules: false,
};

export default nextConfig;
