import { withAuth } from "next-auth/middleware";
import { NextResponse } from "next/server";

// First line of defence for /admin pages. The admin layout and every admin
// API route check the role again on the server, straight from the database.
export default withAuth(
  function middleware(req) {
    const role = req.nextauth.token?.role;

    // Allow access if user is admin or superadmin
    if (role === "admin" || role === "superadmin") {
      return NextResponse.next();
    }

    // Logged in but not an admin: send them home
    return NextResponse.redirect(new URL("/", req.url));
  },
  {
    callbacks: {
      authorized: ({ token }) => !!token, // Must be logged in
    },
    // Not logged in: send them to our sign-in page
    pages: {
      signIn: "/sign-in",
    },
  }
);

export const config = {
  matcher: ["/admin/:path*"], // Only run this middleware on /admin routes
};
