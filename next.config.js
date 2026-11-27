/** @type {import('next').NextConfig} */

// Extra safety headers sent with every page:
// - X-Frame-Options: other websites may not show this site inside a frame
//   (stops "clickjacking" tricks)
// - X-Content-Type-Options: browsers must not guess file types
// - Referrer-Policy: other sites only see our domain, not full page addresses
const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
];

const nextConfig = {
  // Don't advertise which framework the site runs on
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

module.exports = nextConfig;
