/** @type {import('next').NextConfig} */
const nextConfig = {
  eslint: {
    ignoreDuringBuilds: true,
  },
  async redirects() {
    return [
      { source: '/student/:path*', destination: '/dashboard/:path*', permanent: true },
      { source: '/admin/:path*', destination: '/staff/:path*', permanent: true },
      { source: '/maintenance/:path*', destination: '/staff/:path*', permanent: true },
      { source: '/super-admin/:path*', destination: '/staff/:path*', permanent: true },
    ]
  },
  experimental: {
    serverActions: {
      bodySizeLimit: '10mb',
    },
  },
};

export default nextConfig;
