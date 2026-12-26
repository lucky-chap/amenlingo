import type { NextConfig } from "next"

const nextConfig: NextConfig = {
  devIndicators: false,
  distDir: process.env.SERMON_LOCAL ? ".next-local" : ".next",
  allowedDevOrigins: ["10.33.191.31"],
}

export default nextConfig
