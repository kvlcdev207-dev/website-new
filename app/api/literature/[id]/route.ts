import { NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"
import clientPromise from "@/lib/mongodb"
import { checkRateLimit } from "@/lib/rate-limit"

export const dynamic = 'force-dynamic';

// Shape of a comment stored inside a literature document
type StoredComment = {
  id?: string;
  text?: string;
  author?: string;
  authorEmail?: string;
  date?: string;
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const client = await clientPromise
    const db = client.db("kvlc_database")
    
    // Use string ID directly since we seeded with string IDs ("1", "2", etc.)
      const item = await db.collection("literature").findOne({ _id: String(id) } as any)
    
    if (!item) {
      return NextResponse.json({ error: "Literature not found" }, { status: 404 })
    }
    
    return NextResponse.json(item)
  } catch (error) {
    console.error("Error fetching literature:", error)
    return NextResponse.json({ error: "Failed to fetch literature" }, { status: 500 })
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const body = await request.json()
    const { action, data } = body
    
    const client = await clientPromise
    const db = client.db("kvlc_database")
    
    const stringId = String(id)
    
    if (action === "like") {
      // Get user identity from secure server-side session - NEVER trust client body
      const session = await getServerSession(authOptions)
      const email = session?.user?.email

      if (!email) {
        return NextResponse.json({ error: "You must be signed in to like" }, { status: 401 })
      }

      // Apply rate limiting per user (10 requests per minute) using MongoDB
      const rateLimitResult = await checkRateLimit(email, { interval: 60 * 1000, limit: 10 })
      if (!rateLimitResult.success) {
        const retryAfter = Math.ceil((rateLimitResult.reset - Date.now()) / 1000)
        return NextResponse.json(
          { error: "Too many requests. Please try again later." },
          { 
            status: 429,
            headers: {
              'X-RateLimit-Limit': rateLimitResult.limit.toString(),
              'X-RateLimit-Remaining': rateLimitResult.remaining.toString(),
              'X-RateLimit-Reset': rateLimitResult.reset.toString(),
              'Retry-After': Math.max(1, retryAfter).toString(),
            }
          }
        )
      }

      // Basic email validation
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
      if (!emailRegex.test(email)) {
        return NextResponse.json({ error: "Invalid email format" }, { status: 400 })
      }

      // Find the item to check whether this user already liked it
      const item = await db.collection("literature").findOne({ _id: stringId } as any)

      if (!item) {
        return NextResponse.json({ error: "Literature not found" }, { status: 404 })
      }

      const likedBy: string[] = Array.isArray(item.likedBy) ? item.likedBy : []
      
      // Validate and scrub any invalid entries from existing data (defensive)
      const validLikedBy = likedBy.filter((e) => typeof e === 'string' && emailRegex.test(e))
      
      const alreadyLiked = validLikedBy.includes(email)

      // Toggle the like: remove it if present, add it if not
      // Never allow duplicate likes
      if (alreadyLiked) {
        // User already liked - return current state without duplicating
        const result = await db.collection("literature").updateOne(
          { _id: stringId } as any,
          { $pull: { likedBy: email } as any, $inc: { likes: -1 } } as any
        )
        if (result.matchedCount === 0) {
          return NextResponse.json({ error: "Literature not found" }, { status: 404 })
        }
        const updated = await db.collection("literature").findOne({ _id: stringId } as any)
        // Also clean up invalid entries while we're here
        const cleanedLikedBy = Array.isArray(updated?.likedBy) 
          ? updated.likedBy.filter((e: string) => typeof e === 'string' && emailRegex.test(e))
          : []
        if (cleanedLikedBy.length !== (updated?.likedBy?.length || 0)) {
          await db.collection("literature").updateOne(
            { _id: stringId } as any,
            { $set: { likedBy: cleanedLikedBy } }
          )
        }
        return NextResponse.json({
          success: true,
          likes: updated?.likes,
          likedBy: cleanedLikedBy,
        })
      } else {
        // Add like - but first ensure no duplicates exist
        const result = await db.collection("literature").updateOne(
          { _id: stringId } as any,
          { $addToSet: { likedBy: email }, $inc: { likes: 1 } } as any
        )
        if (result.matchedCount === 0) {
          return NextResponse.json({ error: "Literature not found" }, { status: 404 })
        }
        const updated = await db.collection("literature").findOne({ _id: stringId } as any)
        // Clean up invalid entries
        const cleanedLikedBy = Array.isArray(updated?.likedBy) 
          ? updated.likedBy.filter((e: string) => typeof e === 'string' && emailRegex.test(e))
          : []
        if (cleanedLikedBy.length !== (updated?.likedBy?.length || 0)) {
          await db.collection("literature").updateOne(
            { _id: stringId } as any,
            { $set: { likedBy: cleanedLikedBy } }
          )
        }
        return NextResponse.json({
          success: true,
          likes: updated?.likes,
          likedBy: cleanedLikedBy,
        })
      }
    }
    
    if (action === "comment") {
      // Get user identity from secure server-side session - NEVER trust client body
      const session = await getServerSession(authOptions)
      const userEmail = session?.user?.email
      const userName = session?.user?.name

      if (!userEmail) {
        return NextResponse.json({ error: "You must be signed in to comment" }, { status: 401 })
      }

      // Basic email validation
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
      if (!emailRegex.test(userEmail)) {
        return NextResponse.json({ error: "Invalid email format" }, { status: 400 })
      }

      const { text } = data || {}
      
      if (!text || !String(text).trim()) {
        return NextResponse.json({ error: "Comment text is required" }, { status: 400 })
      }
      
      // Use only server-side session data for author info - prevent spoofing
      const authorName = userName && String(userName).trim() ? String(userName).trim() : "User"
      
      const newComment = {
        id: crypto.randomUUID(), // Generates a unique ID for the comment
        text: String(text).trim(),
        author: authorName,
        authorEmail: userEmail,
        date: new Date().toISOString(),
      }
      
      const result = await db.collection("literature").updateOne(
        { _id: stringId } as any,
        { $push: { comments: newComment } } as Record<string, unknown>
      )
      
      if (result.matchedCount === 0) {
        return NextResponse.json({ error: "Literature not found" }, { status: 404 })
      }
      
      const updated = await db.collection("literature").findOne({ _id: stringId } as any)
      return NextResponse.json({ success: true, comment: newComment, comments: updated?.comments })
    }
    
    if (action === "deleteComment") {
      // Only the comment author or an admin may delete a comment
      const session = await getServerSession(authOptions)
      const userEmail = session?.user?.email
      const role = session?.user?.role
      const isAdmin = role === "admin" || role === "superadmin"

      if (!userEmail && !isAdmin) {
        return NextResponse.json(
          { error: "You must be signed in to delete a comment." },
          { status: 401 }
        )
      }

      const { commentId } = body
      if (!commentId) {
        return NextResponse.json({ error: "commentId is required" }, { status: 400 })
      }

      const item = await db.collection("literature").findOne({ _id: stringId } as any)
      if (!item) {
        return NextResponse.json({ error: "Literature not found" }, { status: 404 })
      }

      const comments = Array.isArray(item.comments)
        ? (item.comments as StoredComment[])
        : []
      const target = comments.find((c) => c.id === commentId)
      if (!target) {
        return NextResponse.json({ error: "Comment not found" }, { status: 404 })
      }

      const isAuthor = Boolean(target.authorEmail && target.authorEmail === userEmail)
      if (!isAdmin && !isAuthor) {
        return NextResponse.json(
          { error: "You can only delete your own comments." },
          { status: 403 }
        )
      }

      const updatedComments = comments.filter((c) => c.id !== commentId)
      const result = await db.collection("literature").updateOne(
        { _id: stringId } as any,
        { $set: { comments: updatedComments } } as Record<string, unknown>
      )

      if (result.matchedCount === 0) {
        return NextResponse.json({ error: "Literature not found" }, { status: 404 })
      }

      return NextResponse.json({ success: true, comments: updatedComments })
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 })
  } catch (error) {
    console.error("Error updating literature:", error)
    return NextResponse.json({ error: "Failed to update literature" }, { status: 500 })
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const body = await request.json()
    const { title, category, content } = body

    const client = await clientPromise
    const db = client.db("kvlc_database")

    const stringId = String(id)
    const item = await db.collection("literature").findOne({ _id: stringId } as any)

    if (!item) {
      return NextResponse.json({ error: "Literature not found" }, { status: 404 })
    }

    // Only the author or an admin may edit a piece
    const session = await getServerSession(authOptions)
    const role = session?.user?.role
    const isAdmin = role === "admin" || role === "superadmin"
    const isAuthor = Boolean(
      session?.user?.email && item.authorEmail === session.user.email
    )

    if (!isAdmin && !isAuthor) {
      return NextResponse.json(
        { error: "Unauthorized. Admins or the author only." },
        { status: 403 }
      )
    }

    // Validate on the server, never trust the browser
    if (!title || !String(title).trim()) {
      return NextResponse.json({ error: "Title is required" }, { status: 400 })
    }
    if (!category || !["poetry", "stories", "blogs"].includes(category)) {
      return NextResponse.json(
        { error: "Category must be poetry, stories, or blogs" },
        { status: 400 }
      )
    }
    if (!content || !String(content).trim()) {
      return NextResponse.json({ error: "Content is required" }, { status: 400 })
    }

    await db.collection("literature").updateOne(
      { _id: stringId } as any,
      {
        $set: {
          title: String(title).trim(),
          category,
          excerpt: String(content).trim().slice(0, 160),
          fullContent: content,
          updatedAt: new Date(),
        },
      }
    )

    const updated = await db
      .collection("literature")
      .findOne({ _id: stringId } as any)
    return NextResponse.json({ success: true, item: updated })
  } catch (error) {
    console.error("Error updating literature:", error)
    return NextResponse.json(
      { error: "Failed to update literature" },
      { status: 500 }
    )
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const client = await clientPromise
    const db = client.db("kvlc_database")

    const item = await db.collection("literature").findOne({ _id: String(id) } as any)
    if (!item) {
      return NextResponse.json({ error: "Literature not found" }, { status: 404 })
    }

    // Admins may delete anything; authors may delete their own posts
    const session = await getServerSession(authOptions)
    const role = session?.user?.role
    const isAdmin = role === "admin" || role === "superadmin"
    const isAuthor = Boolean(
      session?.user?.email && item.authorEmail === session.user.email
    )

    if (!isAdmin && !isAuthor) {
      return NextResponse.json(
        { error: "Unauthorized. Admins or the author only." },
        { status: 403 }
      )
    }

    const result = await db
      .collection("literature")
      .deleteOne({ _id: String(id) } as any)

    if (result.deletedCount === 0) {
      return NextResponse.json({ error: "Literature not found" }, { status: 404 })
    }

    return NextResponse.json({ success: true, message: "Literature deleted" })
  } catch (error) {
    console.error("Error deleting literature:", error)
    return NextResponse.json({ error: "Failed to delete literature" }, { status: 500 })
  }
}