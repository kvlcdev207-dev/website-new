import { NextResponse } from "next/server"
import clientPromise from "@/lib/mongodb"
import { requireAdmin, requireSuperAdmin } from "@/lib/permissions"
import { changeUserRole } from "@/lib/user-roles"

// NOTE: the admin page uses /api/users instead. This route is kept for now
// and follows exactly the same rules.

// This route reads the session, so it must run on demand, not at build time
export const dynamic = "force-dynamic"

// Shape of an admin entry returned to the admin dashboard
type AdminUser = {
  name?: string
  email: string
  role: string
}

// Only admins may view the admin list (checked on the server)
export async function GET() {
  try {
    const check = await requireAdmin()
    if (!check.ok) return check.response

    const client = await clientPromise
    const db = client.db("kvlc_database")
    const users = await db
      .collection("users")
      .find({ role: { $in: ["admin", "superadmin"] } })
      .sort({ role: -1, email: 1 })
      .toArray()

    const admins: AdminUser[] = users.map((u) => ({
      name: u.name,
      email: u.email,
      role: u.role,
    }))

    return NextResponse.json({ admins })
  } catch (error) {
    console.error("Error fetching admins:", error)
    return NextResponse.json(
      { error: "Failed to fetch admins" },
      { status: 500 }
    )
  }
}

// Only the super admin may change roles (checked on the server)
export async function PUT(request: Request) {
  try {
    const check = await requireSuperAdmin()
    if (!check.ok) return check.response

    const body = await request.json().catch(() => null)
    const result = await changeUserRole(check.user, body?.email, body?.role)
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status })
    }

    return NextResponse.json({
      success: true,
      message: "User role updated",
    })
  } catch (error) {
    console.error("Error updating admin role:", error)
    return NextResponse.json(
      { error: "Failed to update admin role" },
      { status: 500 }
    )
  }
}
