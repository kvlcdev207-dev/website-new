import { NextResponse } from "next/server"
import clientPromise from "@/lib/mongodb"
import { requireAdmin } from "@/lib/permissions"
import { readPastWorkInput } from "@/lib/past-work"

export const dynamic = 'force-dynamic';

// Anyone may read past work
export async function GET() {
  try {
    const client = await clientPromise
    const db = client.db("kvlc_database")
    const items = await db
      .collection("pastWork")
      .find({})
      .sort({ year: -1, createdAt: 1 })
      .toArray()
    return NextResponse.json(items)
  } catch (error) {
    console.error("Error fetching past work:", error)
    return NextResponse.json(
      { error: "Failed to fetch past work" },
      { status: 500 }
    )
  }
}

// Only admins may add past work (checked on the server)
export async function POST(request: Request) {
  try {
    const check = await requireAdmin()
    if (!check.ok) return check.response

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
    const result = await db.collection("pastWork").insertOne({
      ...input.item,
      createdAt: new Date(),
      updatedAt: new Date(),
    })

    return NextResponse.json(
      { success: true, itemId: result.insertedId },
      { status: 201 }
    )
  } catch (error) {
    console.error("Error creating past work:", error)
    return NextResponse.json(
      { error: "Failed to create past work" },
      { status: 500 }
    )
  }
}
