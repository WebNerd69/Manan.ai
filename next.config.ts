import type { NextConfig } from "next";

const nextConfig: NextConfig = {
    serverExternalPackages: ["mongodb"],

    allowedDevOrigins: ["192.168.122.182"],
    // ...your existing options
};
export default nextConfig;
