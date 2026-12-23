import type { NextConfig } from "next"

const nextConfig: NextConfig = {
  devIndicators: false,
  distDir: process.env.SERMON_LOCAL ? ".next-local" : ".next",
}

export default nextConfig
