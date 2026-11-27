// Small helpers for checking data that comes from the browser.
// Never trust it: always check type and length on the server.

// Returns the trimmed text, or null if it is missing, not text, or too long.
export function cleanText(value: unknown, maxLength: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (trimmed === "" || trimmed.length > maxLength) return null;
  return trimmed;
}

// Like cleanText, but an empty value is allowed (returns "").
export function cleanOptionalText(value: unknown, maxLength: number): string | null {
  if (value === undefined || value === null || value === "") return "";
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > maxLength ? null : trimmed;
}

// Image addresses must be normal web links (https/http) or a path on this
// site like "/images/x.jpg". Anything else (for example "javascript:") is refused.
// Returns "" for an empty value, the URL if it is fine, or null if it is not.
export function cleanImageUrl(value: unknown): string | null {
  if (value === undefined || value === null || value === "") return "";
  if (typeof value !== "string") return null;
  const url = value.trim();
  if (url === "") return "";
  if (url.length > 2000) return null;
  if (url.startsWith("/") && !url.startsWith("//")) return url;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? url : null;
  } catch {
    return null;
  }
}

// Parses a date the admin typed. Returns null if it is not a real date.
export function parseDate(value: unknown): Date | null {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}
