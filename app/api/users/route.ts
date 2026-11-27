import { NextResponse } from "next/server"
import clientPromise from "@/lib/mongodb"
import { requireAdmin, requireSuperAdmin } from "@/lib/permissions"
import { isSuperAdminEmail, resolveRole } from "@/lib/roles"
import { changeUserRole } from "@/lib/user-roles"

export const dynamic = 'force-dynamic';

// Shape of a user row returned to the admin dashboard
type UserRow = {
  name?: string
  email: string
  role: string
  // True when this row is the club's super admin account
  isSuperAdmin: boolean
}

// Only admins may view the user list (checked on the server)
export async function GET() {
  try {
    const check = await requireAdmin()
    if (!check.ok) return check.response

    const client = await clientPromise
    const db = client.db("kvlc_database")
    const users = await db
      .collection("users")
      .find({})
      .sort({ role: -1, email: 1 })
      .toArray()

    const rows: UserRow[] = users.map((u) => ({
      name: u.name,
      email: u.email,
      // Show the real role, using the same rules as the login code
      role: resolveRole(u.email, u.role),
      isSuperAdmin: isSuperAdminEmail(u.email),
    }))

    return NextResponse.json({ users: rows })
  } catch (error) {
    console.error("Error fetching users:", error)
    return NextResponse.json(
      { error: "Failed to fetch users" },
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
    console.error("Error updating user role:", error)
    return NextResponse.json(
      { error: "Failed to update user role" },
      { status: 500 }
    )
  }
}
