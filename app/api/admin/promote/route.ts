import { NextResponse } from "next/server"
import { requireSuperAdmin } from "@/lib/permissions"
import { changeUserRole } from "@/lib/user-roles"

// NOTE: the admin page uses /api/users instead. This route is kept for now
// and follows exactly the same rules.

// Only the super admin may promote someone to admin (checked on the server)
export async function POST(request: Request) {
  try {
    const check = await requireSuperAdmin()
    if (!check.ok) return check.response

    const body = await request.json().catch(() => null)
    const result = await changeUserRole(check.user, body?.email, "admin")
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status })
    }

    return NextResponse.json({ success: true, message: "User promoted to admin successfully!" })
  } catch (error) {
    console.error("Error promoting user:", error)
    return NextResponse.json({ error: "Failed to promote user" }, { status: 500 })
  }
}
