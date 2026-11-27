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
  // The image upload button needs the Cloudinary API *key* in the browser.
  // The key is not secret (the API *secret* never leaves the server), so we
  // reuse CLOUDINARY_API_KEY instead of asking for another setting.
  env: {
    NEXT_PUBLIC_CLOUDINARY_API_KEY: process.env.CLOUDINARY_API_KEY || "",
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

module.exports = nextConfig;
