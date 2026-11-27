import { NextResponse } from "next/server"
import clientPromise from "@/lib/mongodb"
import { requireUser } from "@/lib/permissions"
import { cleanText } from "@/lib/validate"
import { LIMITS, isLiteratureCategory } from "@/lib/literature"
import { checkRateLimit, RATE_LIMITS, tooManyRequestsBody } from "@/lib/rate-limit"

// Documents in the literature collection use string IDs (seeded and submitted this way)
type LiteratureDocument = {
  _id: string;
  category: string;
  title: string;
  author: string;
  authorEmail?: string;
  excerpt: string;
  date: string;
  fullContent: string;
  likes: number;
  comments: Array<Record<string, unknown>>;
  likedBy: string[];
  createdAt: Date;
  updatedAt: Date;
}

export async function POST(request: Request) {
  try {
    // Only signed-in users may submit writing (checked on the server)
    const check = await requireUser()
    if (!check.ok) return check.response
    const user = check.user

    // Stop people flooding the site with posts
    const limit = await checkRateLimit(`post:${user.email}`, RATE_LIMITS.post)
    if (!limit.success) {
      const { body, init } = tooManyRequestsBody(limit)
      return NextResponse.json(body, init)
    }

    const body = await request.json().catch(() => null)
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 })
    }

    // Validate every field on the server
    const title = cleanText(body.title, LIMITS.title)
    if (!title) {
      return NextResponse.json(
        { error: `Title is required (max ${LIMITS.title} characters)` },
        { status: 400 }
      )
    }
    const category = body.category
    if (!isLiteratureCategory(category)) {
      return NextResponse.json(
        { error: "Category must be poetry, stories, or blogs" },
        { status: 400 }
      )
    }
    const content = cleanText(body.content, LIMITS.content)
    if (!content) {
      return NextResponse.json(
        { error: `Content is required (max ${LIMITS.content.toLocaleString("en-US")} characters)` },
        { status: 400 }
      )
    }

    // Author comes from the signed-in session, never from the browser
    const client = await clientPromise
    const db = client.db("kvlc_database")

    const result = await db
      .collection<LiteratureDocument>("literature")
      .insertOne({
        _id: crypto.randomUUID(),
        category,
        title,
        author: user.name,
        authorEmail: user.email,
        excerpt: content.slice(0, 160),
        date: new Date().toISOString(),
        fullContent: content,
        likes: 0,
        comments: [],
        likedBy: [],
        createdAt: new Date(),
        updatedAt: new Date(),
      })

    return NextResponse.json(
      {
        success: true,
        message: "Writing published successfully!",
        id: result.insertedId,
      },
      { status: 201 }
    )
  } catch (error) {
    console.error("Error submitting literature:", error)
    return NextResponse.json({ error: "Failed to submit writing" }, { status: 500 })
  }
}
