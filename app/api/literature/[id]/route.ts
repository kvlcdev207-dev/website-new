import { NextResponse } from "next/server"
import clientPromise from "@/lib/mongodb"
import { getCurrentUser, requireUser } from "@/lib/permissions"
import { isAdminRole, sameEmail } from "@/lib/roles"
import { cleanText } from "@/lib/validate"
import { logAdminAction } from "@/lib/audit"
import {
  LIMITS,
  isLiteratureCategory,
  toPublicComment,
  toPublicWriting,
} from "@/lib/literature"
import { checkRateLimit, RATE_LIMITS, tooManyRequestsBody } from "@/lib/rate-limit"

export const dynamic = 'force-dynamic';

// Literature documents use string IDs ("1", "2", or random UUIDs)
type LiteratureDoc = {
  _id: string
  category?: string
  title?: string
  author?: string
  authorEmail?: string
  excerpt?: string
  date?: string
  fullContent?: string
  likes?: number
  likedBy?: string[]
  comments?: StoredComment[]
  createdAt?: Date
  updatedAt?: Date
}

// Shape of a comment stored inside a literature document
type StoredComment = {
  id?: string
  text?: string
  author?: string
  authorEmail?: string
  date?: string
}

async function getLiteratureCollection() {
  const client = await clientPromise
  return client.db("kvlc_database").collection<LiteratureDoc>("literature")
}

const notFound = () =>
  NextResponse.json({ error: "Literature not found" }, { status: 404 })

// Anyone may read a writing. Emails are removed; the server adds
// "isMine" / "likedByMe" flags for the logged-in person.
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const literature = await getLiteratureCollection()
    const item = await literature.findOne({ _id: String(id) })
    if (!item) return notFound()

    const viewer = await getCurrentUser()
    return NextResponse.json(toPublicWriting(item, viewer))
  } catch (error) {
    console.error("Error fetching literature:", error)
    return NextResponse.json({ error: "Failed to fetch literature" }, { status: 500 })
  }
}

// Like, comment, or delete a comment. All need a logged-in user.
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const stringId = String(id)

    const body = await request.json().catch(() => null)
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 })
    }
    const { action } = body

    // Who is doing this comes from the secure server-side session,
    // NEVER from the request body.
    const check = await requireUser()
    if (!check.ok) return check.response
    const user = check.user

    const literature = await getLiteratureCollection()

    if (action === "like") {
      const limit = await checkRateLimit(`like:${user.email}`, RATE_LIMITS.like)
      if (!limit.success) {
        const { body: errorBody, init } = tooManyRequestsBody(limit)
        return NextResponse.json(errorBody, init)
      }

      const item = await literature.findOne({ _id: stringId })
      if (!item) return notFound()

      const alreadyLiked = Array.isArray(item.likedBy) && item.likedBy.includes(user.email)

      // Toggle the like. The filters make sure a double click can never
      // count twice or push the number below zero.
      if (alreadyLiked) {
        await literature.updateOne(
          { _id: stringId, likedBy: user.email },
          { $pull: { likedBy: user.email }, $inc: { likes: -1 } }
        )
      } else {
        await literature.updateOne(
          { _id: stringId, likedBy: { $ne: user.email } },
          { $addToSet: { likedBy: user.email }, $inc: { likes: 1 } }
        )
      }

      const updated = await literature.findOne({ _id: stringId })
      if (!updated) return notFound()
      const publicItem = toPublicWriting(updated, user)
      return NextResponse.json({
        success: true,
        likes: publicItem.likes,
        likedByMe: publicItem.likedByMe,
      })
    }

    if (action === "comment") {
      const limit = await checkRateLimit(`comment:${user.email}`, RATE_LIMITS.comment)
      if (!limit.success) {
        const { body: errorBody, init } = tooManyRequestsBody(limit)
        return NextResponse.json(errorBody, init)
      }

      const text = cleanText(body.data?.text, LIMITS.comment)
      if (!text) {
        return NextResponse.json(
          { error: `Comment is required (max ${LIMITS.comment} characters)` },
          { status: 400 }
        )
      }

      // Author info comes only from the session, so nobody can fake a name
      const newComment: StoredComment = {
        id: crypto.randomUUID(),
        text,
        author: user.name,
        authorEmail: user.email,
        date: new Date().toISOString(),
      }

      const result = await literature.updateOne(
        { _id: stringId },
        { $push: { comments: newComment } }
      )
      if (result.matchedCount === 0) return notFound()

      const updated = await literature.findOne({ _id: stringId })
      return NextResponse.json({
        success: true,
        comment: toPublicComment(newComment, user),
        comments: (updated?.comments ?? []).map((c) => toPublicComment(c, user)),
      })
    }

    if (action === "deleteComment") {
      const commentId = body.commentId
      if (typeof commentId !== "string" || !commentId) {
        return NextResponse.json({ error: "commentId is required" }, { status: 400 })
      }

      const item = await literature.findOne({ _id: stringId })
      if (!item) return notFound()

      const comments = Array.isArray(item.comments) ? item.comments : []
      const target = comments.find((c) => c.id === commentId)
      if (!target) {
        return NextResponse.json({ error: "Comment not found" }, { status: 404 })
      }

      // Only the comment's author or an admin may delete it
      const isAuthor = sameEmail(target.authorEmail, user.email)
      const isAdmin = isAdminRole(user.role)
      if (!isAuthor && !isAdmin) {
        return NextResponse.json(
          { error: "You can only delete your own comments." },
          { status: 403 }
        )
      }

      await literature.updateOne(
        { _id: stringId },
        { $pull: { comments: { id: commentId } } }
      )

      if (!isAuthor) {
        await logAdminAction({
          actorEmail: user.email,
          action: "delete-comment",
          targetType: "comment",
          targetId: `${stringId}/${commentId}`,
          details: String(target.text ?? "").slice(0, 200),
        })
      }

      const updated = await literature.findOne({ _id: stringId })
      return NextResponse.json({
        success: true,
        comments: (updated?.comments ?? []).map((c) => toPublicComment(c, user)),
      })
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 })
  } catch (error) {
    console.error("Error updating literature:", error)
    return NextResponse.json({ error: "Failed to update literature" }, { status: 500 })
  }
}

// Edit a writing: only its author or an admin
export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const check = await requireUser()
    if (!check.ok) return check.response
    const user = check.user

    const { id } = await params
    const stringId = String(id)
    const literature = await getLiteratureCollection()
    const item = await literature.findOne({ _id: stringId })
    if (!item) return notFound()

    const isAuthor = sameEmail(item.authorEmail, user.email)
    if (!isAuthor && !isAdminRole(user.role)) {
      return NextResponse.json(
        { error: "Unauthorized. Admins or the author only." },
        { status: 403 }
      )
    }

    const body = await request.json().catch(() => null)
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 })
    }

    // Validate on the server, never trust the browser
    const title = cleanText(body.title, LIMITS.title)
    if (!title) {
      return NextResponse.json(
        { error: `Title is required (max ${LIMITS.title} characters)` },
        { status: 400 }
      )
    }
    if (!isLiteratureCategory(body.category)) {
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

    await literature.updateOne(
      { _id: stringId },
      {
        $set: {
          title,
          category: body.category,
          excerpt: content.slice(0, 160),
          fullContent: content,
          updatedAt: new Date(),
        },
      }
    )

    const updated = await literature.findOne({ _id: stringId })
    return NextResponse.json({
      success: true,
      item: updated ? toPublicWriting(updated, user) : null,
    })
  } catch (error) {
    console.error("Error updating literature:", error)
    return NextResponse.json(
      { error: "Failed to update literature" },
      { status: 500 }
    )
  }
}

// Delete a writing: its author, or an admin (admin deletions are logged)
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const check = await requireUser()
    if (!check.ok) return check.response
    const user = check.user

    const { id } = await params
    const stringId = String(id)
    const literature = await getLiteratureCollection()
    const item = await literature.findOne({ _id: stringId })
    if (!item) return notFound()

    const isAuthor = sameEmail(item.authorEmail, user.email)
    if (!isAuthor && !isAdminRole(user.role)) {
      return NextResponse.json(
        { error: "Unauthorized. Admins or the author only." },
        { status: 403 }
      )
    }

    const result = await literature.deleteOne({ _id: stringId })
    if (result.deletedCount === 0) return notFound()

    if (!isAuthor) {
      await logAdminAction({
        actorEmail: user.email,
        action: "delete-literature",
        targetType: "literature",
        targetId: stringId,
        details: String(item.title ?? ""),
      })
    }

    return NextResponse.json({ success: true, message: "Literature deleted" })
  } catch (error) {
    console.error("Error deleting literature:", error)
    return NextResponse.json({ error: "Failed to delete literature" }, { status: 500 })
  }
}
