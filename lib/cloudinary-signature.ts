import { createHash } from "crypto"

// Values Cloudinary allows in an upload request
type SignableValue = string | number | boolean | Array<string | number>

// Cloudinary's signing rule: sort the parameters by name, join them as
// "name=value&name2=value2", add the API secret at the end, and take the
// SHA-1 hash. Some names are never signed.
const NOT_SIGNED = new Set(["file", "cloud_name", "resource_type", "api_key"])

export function signCloudinaryParams(
  params: Record<string, SignableValue>,
  apiSecret: string
): string {
  const text = Object.keys(params)
    .filter((key) => !NOT_SIGNED.has(key))
    .filter((key) => params[key] !== "" && params[key] !== undefined && params[key] !== null)
    .sort()
    .map((key) => {
      const value = params[key]
      return `${key}=${Array.isArray(value) ? value.join(",") : String(value)}`
    })
    .join("&")
  return createHash("sha1").update(text + apiSecret).digest("hex")
}

// Checks that what the browser asked us to sign is plain, simple data
export function isSignableParams(value: unknown): value is Record<string, SignableValue> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false
  return Object.values(value).every(
    (v) =>
      typeof v === "string" ||
      typeof v === "number" ||
      typeof v === "boolean" ||
      (Array.isArray(v) && v.every((x) => typeof x === "string" || typeof x === "number"))
  )
}
