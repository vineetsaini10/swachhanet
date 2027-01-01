/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  output: 'standalone',
  // The app uses plain <img> tags, so the image optimizer endpoint stays off
  images: { unoptimized: true },
}
module.exports = nextConfig
