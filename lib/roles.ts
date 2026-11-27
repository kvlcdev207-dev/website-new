// Role rules shared by the login code and the API routes.
// This file has no imports, so it is safe to use anywhere on the server.

export type Role = "user" | "admin" | "superadmin";

export const isAdminRole = (role: string | null | undefined): boolean =>
  role === "admin" || role === "superadmin";

const normalizeEmail = (email: string | null | undefined) =>
  String(email ?? "").trim().toLowerCase();

// True when this email is the club's main account (SUPER_ADMIN_EMAIL)
export function isSuperAdminEmail(email: string | null | undefined): boolean {
  const superAdminEmail = normalizeEmail(process.env.SUPER_ADMIN_EMAIL);
  return superAdminEmail !== "" && normalizeEmail(email) === superAdminEmail;
}

// Same person? Emails are compared without caring about capital letters.
export const sameEmail = (
  a: string | null | undefined,
  b: string | null | undefined
): boolean => normalizeEmail(a) !== "" && normalizeEmail(a) === normalizeEmail(b);

// Work out someone's real role.
// - The super admin is decided ONLY by the SUPER_ADMIN_EMAIL setting.
// - Everyone else is "admin" if the database says so, otherwise "user".
export function resolveRole(
  email: string | null | undefined,
  databaseRole: string | null | undefined
): Role {
  if (isSuperAdminEmail(email)) return "superadmin";

  // If SUPER_ADMIN_EMAIL is not set at all, keep trusting the database so
  // the club's account is not locked out by a missing setting.
  if (!process.env.SUPER_ADMIN_EMAIL && databaseRole === "superadmin") {
    return "superadmin";
  }

  return isAdminRole(databaseRole) ? "admin" : "user";
}
