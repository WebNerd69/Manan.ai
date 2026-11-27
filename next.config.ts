import type { NextConfig } from "next";

const nextConfig: NextConfig = { serverExternalPackages: ["mongoose", "ioredis"] };
export default nextConfig;
