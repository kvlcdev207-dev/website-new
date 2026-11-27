import { NextResponse } from "next/server"
import { ObjectId } from "mongodb"
import clientPromise from "@/lib/mongodb"
import { requireAdmin } from "@/lib/permissions"
import { readEventInput } from "@/lib/events"
import { logAdminAction } from "@/lib/audit"

export const dynamic = 'force-dynamic';

// Only admins may edit events (checked on the server)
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

    const input = readEventInput(body)
    if (!input.ok) {
      return NextResponse.json({ error: input.error }, { status: 400 })
    }

    // If no image was sent, leave the saved image as it is
    const { imageUrl, ...fields } = input.event
    const changes = imageUrl === undefined ? fields : { ...fields, imageUrl }

    const client = await clientPromise
    const db = client.db("kvlc_database")
    const result = await db.collection("events").updateOne(
      { _id: new ObjectId(id) },
      { $set: { ...changes, updatedAt: new Date() } }
    )

    if (result.matchedCount === 0) {
      return NextResponse.json({ error: "Event not found" }, { status: 404 })
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Error updating event:", error)
    return NextResponse.json({ error: "Failed to update event" }, { status: 500 })
  }
}

// Only admins may delete events (checked on the server, and logged)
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
    const event = await db.collection("events").findOne({ _id: new ObjectId(id) })
    if (!event) {
      return NextResponse.json({ error: "Event not found" }, { status: 404 })
    }

    await db.collection("events").deleteOne({ _id: new ObjectId(id) })
    await logAdminAction({
      actorEmail: check.user.email,
      action: "delete-event",
      targetType: "event",
      targetId: id,
      details: String(event.title ?? ""),
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Error deleting event:", error)
    return NextResponse.json({ error: "Failed to delete event" }, { status: 500 })
  }
}
