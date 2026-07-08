/** @type {import('next').NextConfig} */
const nextConfig = {
  async headers() {
    return [
      {
        // The widget loader is fetched cross-origin from customer sites.
        source: '/widget.js',
        headers: [
          { key: 'Access-Control-Allow-Origin', value: '*' },
          { key: 'Cache-Control', value: 'public, max-age=3600, s-maxage=3600' },
        ],
      },
    ];
  },
};

export default nextConfig;
