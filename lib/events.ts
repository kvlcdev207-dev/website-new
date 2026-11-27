import { cleanImageUrl, cleanOptionalText, cleanText, parseDate } from "@/lib/validate"

// The fields an admin can set on an event, after checking them
export type EventInput = {
  title: string
  date: Date
  location: string
  status: "past" | "upcoming"
  type: string
  description: string
  // Left out when the browser did not send an image, so an edit keeps the old one
  imageUrl?: string
}

// Checks event data sent from the admin page.
// Returns either the clean event or an error message for the admin.
export function readEventInput(
  body: Record<string, unknown>
): { ok: true; event: EventInput } | { ok: false; error: string } {
  const title = cleanText(body.title, 200)
  const location = cleanText(body.location, 200)
  const type = cleanText(body.type, 50)
  if (!title || !location || !type || !body.date) {
    return { ok: false, error: "Title, date, location and type are required (and must not be too long)." }
  }

  const date = parseDate(body.date)
  if (!date) return { ok: false, error: "Invalid date format" }

  const description = cleanOptionalText(body.description, 5000)
  if (description === null) {
    return { ok: false, error: "Description is too long (max 5000 characters)." }
  }

  const imageUrl = body.imageUrl === undefined ? undefined : cleanImageUrl(body.imageUrl)
  if (imageUrl === null) {
    return { ok: false, error: "Image must be a normal web link (https://...)." }
  }

  // Work out the status from the date; ignore anything the browser sent
  const today = new Date().toISOString().split("T")[0]
  const eventDay = date.toISOString().split("T")[0]
  const status = eventDay < today ? "past" : "upcoming"

  return {
    ok: true,
    event: { title, date, location, status, type, description, imageUrl },
  }
}
