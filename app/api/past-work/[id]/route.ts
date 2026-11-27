import { NextResponse } from "next/server"
import { ObjectId } from "mongodb"
import clientPromise from "@/lib/mongodb"
import { requireAdmin } from "@/lib/permissions"
import { readPastWorkInput } from "@/lib/past-work"
import { logAdminAction } from "@/lib/audit"

export const dynamic = 'force-dynamic';

// Anyone may read one past work item
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params

    if (!ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid ID" }, { status: 400 })
    }

    const client = await clientPromise
    const db = client.db("kvlc_database")
    const item = await db
      .collection("pastWork")
      .findOne({ _id: new ObjectId(id) })

    if (!item) {
      return NextResponse.json(
        { error: "Past work item not found" },
        { status: 404 }
      )
    }

    return NextResponse.json(item)
  } catch (error) {
    console.error("Error fetching past work item:", error)
    return NextResponse.json(
      { error: "Failed to fetch past work item" },
      { status: 500 }
    )
  }
}

// Only admins may edit past work (checked on the server)
export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const check = await requireAdmin()
    if (!check.ok) return check.response

    const { id } = await params
    if (!ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid ID" }, { status: 400 })
    }

    const body = await request.json().catch(() => null)
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 })
    }

    // Never trust data from the browser: validate on the server
    const input = readPastWorkInput(body)
    if (!input.ok) {
      return NextResponse.json({ error: input.error }, { status: 400 })
    }

    const client = await clientPromise
    const db = client.db("kvlc_database")
    const result = await db.collection("pastWork").updateOne(
      { _id: new ObjectId(id) },
      { $set: { ...input.item, updatedAt: new Date() } }
    )

    if (result.matchedCount === 0) {
      return NextResponse.json(
        { error: "Past work item not found" },
        { status: 404 }
      )
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Error updating past work:", error)
    return NextResponse.json(
      { error: "Failed to update past work" },
      { status: 500 }
    )
  }
}

// Only admins may delete past work (checked on the server, and logged)
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const check = await requireAdmin()
    if (!check.ok) return check.response

    const { id } = await params
    if (!ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid ID" }, { status: 400 })
    }

    const client = await clientPromise
    const db = client.db("kvlc_database")
    const item = await db.collection("pastWork").findOne({ _id: new ObjectId(id) })
    if (!item) {
      return NextResponse.json(
        { error: "Past work item not found" },
        { status: 404 }
      )
    }

    await db.collection("pastWork").deleteOne({ _id: new ObjectId(id) })
    await logAdminAction({
      actorEmail: check.user.email,
      action: "delete-past-work",
      targetType: "pastWork",
      targetId: id,
      details: String(item.title ?? ""),
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Error deleting past work:", error)
    return NextResponse.json(
      { error: "Failed to delete past work" },
      { status: 500 }
    )
  }
}
