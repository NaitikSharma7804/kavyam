import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
  outputFileTracingRoot: path.join(__dirname),
  images: {
    unoptimized: true,
  },
  serverExternalPackages: ["razorpay", "nodemailer"],
  webpack: (config) => {
    config.resolve.modules = [
      path.resolve(__dirname, "node_modules"),
      path.resolve(__dirname, "node_modules/next/dist/compiled"),
    ];
    return config;
  },
};

export default nextConfig;
