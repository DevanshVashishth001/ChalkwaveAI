import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  images: {
    unoptimized: true,
  },
  // Allow LAN devices in classroom Wi-Fi dev sessions
  allowedDevOrigins: ["*"],
};

export default nextConfig;
