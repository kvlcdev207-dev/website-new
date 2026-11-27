import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { isAdminRole, type Role } from "@/lib/roles";

// The person making the request, read from the login cookie ON THE SERVER.
// The role here is looked up fresh from the database (see lib/auth.ts).
export type CurrentUser = {
  email: string;
  name: string;
  role: Role;
};

export async function getCurrentUser(): Promise<CurrentUser | null> {
  const session = await getServerSession(authOptions);
  const email = session?.user?.email;
  if (!email) return null;
  const role = session.user.role;
  return {
    email,
    name: session.user.name?.trim() || "User",
    role: role === "admin" || role === "superadmin" ? role : "user",
  };
}

// Result of a permission check: either the user, or a ready-made error reply.
type Check =
  | { ok: true; user: CurrentUser }
  | { ok: false; response: NextResponse };

const deny = (status: 401 | 403, error: string): Check => ({
  ok: false,
  response: NextResponse.json({ error }, { status }),
});

// Use at the top of an API route:
//   const check = await requireAdmin();
//   if (!check.ok) return check.response;
export async function requireUser(): Promise<Check> {
  const user = await getCurrentUser();
  if (!user) return deny(401, "Please sign in first.");
  return { ok: true, user };
}

export async function requireAdmin(): Promise<Check> {
  const user = await getCurrentUser();
  if (!user) return deny(401, "Please sign in first.");
  if (!isAdminRole(user.role)) return deny(403, "Admins only.");
  return { ok: true, user };
}

export async function requireSuperAdmin(): Promise<Check> {
  const user = await getCurrentUser();
  if (!user) return deny(401, "Please sign in first.");
  if (user.role !== "superadmin") return deny(403, "Super admin only.");
  return { ok: true, user };
}
