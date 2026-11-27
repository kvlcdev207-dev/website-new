import { isAdminRole, sameEmail } from "@/lib/roles"

export const LITERATURE_CATEGORIES = ["poetry", "stories", "blogs"] as const
export type LiteratureCategory = (typeof LITERATURE_CATEGORIES)[number]

export const isLiteratureCategory = (value: unknown): value is LiteratureCategory =>
  typeof value === "string" && (LITERATURE_CATEGORIES as readonly string[]).includes(value)

// Limits that stop huge or spammy posts
export const LIMITS = {
  title: 200,
  content: 50_000,
  comment: 2_000,
}

// Who is looking at the data (null for visitors who are not logged in)
type Viewer = { email?: string | null; role?: string | null } | null

// A comment as stored in the database
type StoredComment = {
  id?: string
  text?: string
  author?: string
  authorEmail?: string
  date?: string
  timestamp?: string
}

// A comment as it is sent to the browser: no email addresses
export type PublicComment = {
  id: string
  text: string
  author: string
  date: string
  timestamp?: string
  isMine: boolean
  canDelete: boolean
}

export function toPublicComment(comment: StoredComment, viewer: Viewer): PublicComment {
  const isMine = sameEmail(comment.authorEmail, viewer?.email)
  return {
    id: String(comment.id ?? ""),
    text: String(comment.text ?? ""),
    author: String(comment.author ?? "User"),
    date: String(comment.date ?? comment.timestamp ?? ""),
    ...(comment.timestamp ? { timestamp: String(comment.timestamp) } : {}),
    isMine,
    canDelete: isMine || isAdminRole(viewer?.role),
  }
}

// Turns a literature document from the database into what the browser may
// see. Email addresses (author, likers, commenters) are NEVER sent out;
// instead the server says "this is yours" / "you liked this".
export function toPublicWriting(doc: Record<string, unknown>, viewer: Viewer) {
  const likedBy = Array.isArray(doc.likedBy) ? (doc.likedBy as unknown[]) : []
  const comments = Array.isArray(doc.comments) ? (doc.comments as StoredComment[]) : []
  const viewerEmail = viewer?.email

  return {
    _id: String(doc._id),
    category: doc.category,
    title: doc.title,
    author: doc.author,
    excerpt: doc.excerpt,
    date: doc.date,
    fullContent: doc.fullContent,
    likes: typeof doc.likes === "number" ? doc.likes : 0,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
    comments: comments.map((c) => toPublicComment(c, viewer)),
    isMine: sameEmail(doc.authorEmail as string | undefined, viewerEmail),
    likedByMe: Boolean(
      viewerEmail && likedBy.some((e) => typeof e === "string" && sameEmail(e, viewerEmail))
    ),
  }
}
