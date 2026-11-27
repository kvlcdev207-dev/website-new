import { NextResponse } from "next/server"
import clientPromise from "@/lib/mongodb"
import { requireAdmin } from "@/lib/permissions"

export const dynamic = "force-dynamic"

// The latest admin actions (deletions and role changes), newest first.
// Admins only (checked on the server).
export async function GET() {
  try {
    const check = await requireAdmin()
    if (!check.ok) return check.response

    const client = await clientPromise
    const entries = await client
      .db("kvlc_database")
      .collection("adminLog")
      .find({})
      .sort({ createdAt: -1 })
      .limit(100)
      .toArray()

    return NextResponse.json({
      entries: entries.map((e) => ({
        id: String(e._id),
        actorEmail: String(e.actorEmail ?? ""),
        action: String(e.action ?? ""),
        targetType: String(e.targetType ?? ""),
        targetId: String(e.targetId ?? ""),
        details: String(e.details ?? ""),
        createdAt: e.createdAt instanceof Date ? e.createdAt.toISOString() : "",
      })),
    })
  } catch (error) {
    console.error("Error fetching admin log:", error)
    return NextResponse.json({ error: "Failed to fetch admin log" }, { status: 500 })
  }
}
