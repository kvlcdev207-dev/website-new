import clientPromise from "@/lib/mongodb"
import { isSuperAdminEmail } from "@/lib/roles"
import { logAdminAction } from "@/lib/audit"
import type { CurrentUser } from "@/lib/permissions"

// The one place where someone's role is changed. Every role route uses it,
// so the rules are always the same:
// - only "admin" or "user" can be given (never "superadmin")
// - the super admin account (SUPER_ADMIN_EMAIL) can never be changed
// - every change is written to the admin log
export async function changeUserRole(
  actor: CurrentUser,
  emailInput: unknown,
  roleInput: unknown
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  if (actor.role !== "superadmin") {
    return { ok: false, status: 403, error: "Super admin only." }
  }
  if (typeof emailInput !== "string" || !emailInput.trim()) {
    return { ok: false, status: 400, error: "Email is required" }
  }
  if (roleInput !== "admin" && roleInput !== "user") {
    return { ok: false, status: 400, error: 'Role must be "admin" or "user"' }
  }

  const email = emailInput.trim()
  if (isSuperAdminEmail(email)) {
    return { ok: false, status: 403, error: "The super admin role cannot be changed" }
  }

  const client = await clientPromise
  const result = await client
    .db("kvlc_database")
    .collection("users")
    .updateOne(
      { email },
      { $set: { role: roleInput, updatedAt: new Date() } }
    )

  if (result.matchedCount === 0) {
    return { ok: false, status: 404, error: "User not found" }
  }

  await logAdminAction({
    actorEmail: actor.email,
    action: "change-role",
    targetType: "user",
    targetId: email,
    details: `role set to ${roleInput}`,
  })

  return { ok: true }
}
