/** @type {import('next').NextConfig} */
const nextConfig = {
  images: { unoptimized: true },
  // The site is canonical at 3d-path-marquee.danielpetho.com; keep the
  // *.vercel.app hosts (production aliases and previews) out of search results.
  async headers() {
    return [
      {
        source: "/:path*",
        has: [{ type: "host", value: "(?<host>.*)\\.vercel\\.app" }],
        headers: [{ key: "X-Robots-Tag", value: "noindex" }],
      },
    ];
  },
};

export default nextConfig;
