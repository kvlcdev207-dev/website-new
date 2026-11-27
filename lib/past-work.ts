import { cleanImageUrl, cleanText } from "@/lib/validate"

// The fields an admin can set on a past work item, after checking them
export type PastWorkInput = {
  title: string
  year: string
  description: string
  imageUrl: string
}

// Checks past-work data sent from the admin page.
export function readPastWorkInput(
  body: Record<string, unknown>
): { ok: true; item: PastWorkInput } | { ok: false; error: string } {
  const title = cleanText(body.title, 200)
  const year = cleanText(body.year, 10)
  const description = cleanText(body.description, 5000)
  if (!title || !year || !description) {
    return {
      ok: false,
      error: "Title, year and description are required (and must not be too long).",
    }
  }
  if (!/^\d{4}\/\d{2}$/.test(year)) {
    return { ok: false, error: "Year must look like 2026/27" }
  }
  const imageUrl = cleanImageUrl(body.imageUrl)
  if (imageUrl === null) {
    return { ok: false, error: "Image must be a normal web link (https://...)." }
  }
  return { ok: true, item: { title, year, description, imageUrl } }
}
