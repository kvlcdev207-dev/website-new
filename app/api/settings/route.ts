import { NextResponse } from "next/server"
import clientPromise from "@/lib/mongodb"
import { requireAdmin } from "@/lib/permissions"

export const dynamic = 'force-dynamic';

const defaultImpact = {
  peopleHelped: 0,
  eventsHeld: 0,
  volunteerHours: 0,
  activeMembers: 0,
}

// The siteSettings collection uses a string _id (e.g. "impact")
type SiteSettings = {
  _id: string;
  peopleHelped: number;
  eventsHeld: number;
  volunteerHours: number;
  activeMembers: number;
  updatedAt?: Date;
}

export async function GET() {
  try {
    const client = await clientPromise
    const db = client.db("kvlc_database")
    const settings = await db
      .collection<SiteSettings>("siteSettings")
      .findOne({ _id: "impact" })

    if (!settings) {
      return NextResponse.json(defaultImpact)
    }

    return NextResponse.json({
      peopleHelped: Number(settings.peopleHelped) || 0,
      eventsHeld: Number(settings.eventsHeld) || 0,
      volunteerHours: Number(settings.volunteerHours) || 0,
      activeMembers: Number(settings.activeMembers) || 0,
    })
  } catch (error) {
    console.error("Error fetching settings:", error)
    return NextResponse.json({ error: "Failed to fetch settings" }, { status: 500 })
  }
}

export async function PUT(request: Request) {
  try {
    // Only admins may update site settings (checked on the server)
    const check = await requireAdmin()
    if (!check.ok) return check.response

    const body = await request.json().catch(() => null)
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 })
    }
    const { peopleHelped, eventsHeld, volunteerHours, activeMembers } = body

    const numbers = { peopleHelped, eventsHeld, volunteerHours, activeMembers }
    for (const [key, value] of Object.entries(numbers)) {
      if (
        typeof value !== "number" ||
        !Number.isFinite(value) ||
        value < 0 ||
        value > 100_000_000
      ) {
        return NextResponse.json(
          { error: `${key} must be a number between 0 and 100,000,000` },
          { status: 400 }
        )
      }
    }

    const client = await clientPromise
    const db = client.db("kvlc_database")
    await db
      .collection<SiteSettings>("siteSettings")
      .updateOne(
        { _id: "impact" },
        { $set: { ...numbers, updatedAt: new Date() } },
        { upsert: true }
      )

    return NextResponse.json({ success: true, ...numbers })
  } catch (error) {
    console.error("Error updating settings:", error)
    return NextResponse.json({ error: "Failed to update settings" }, { status: 500 })
  }
}
