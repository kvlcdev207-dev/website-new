import { NextResponse } from "next/server"
import clientPromise from "@/lib/mongodb"
import { requireAdmin } from "@/lib/permissions"
import { readEventInput } from "@/lib/events"

export const dynamic = 'force-dynamic';

// Anyone may read the list of events
export async function GET() {
  try {
    const client = await clientPromise
    const db = client.db("kvlc_database")
    const events = await db.collection("events").find({}).sort({ date: 1 }).toArray()
    return NextResponse.json(events)
  } catch (error) {
    console.error("Error fetching events:", error)
    return NextResponse.json({ error: "Failed to fetch events" }, { status: 500 })
  }
}

// Only admins may create events (checked on the server)
export async function POST(request: Request) {
  try {
    const check = await requireAdmin()
    if (!check.ok) return check.response

    const body = await request.json().catch(() => null)
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 })
    }

    const input = readEventInput(body)
    if (!input.ok) {
      return NextResponse.json({ error: input.error }, { status: 400 })
    }

    const client = await clientPromise
    const db = client.db("kvlc_database")
    const result = await db.collection("events").insertOne({
      ...input.event,
      imageUrl: input.event.imageUrl ?? "",
      createdAt: new Date(),
      updatedAt: new Date(),
    })

    return NextResponse.json({ success: true, eventId: result.insertedId }, { status: 201 })
  } catch (error) {
    console.error("Error creating event:", error)
    return NextResponse.json({ error: "Failed to create event" }, { status: 500 })
  }
}
