import { NextResponse } from "next/server"
import { requireAdmin } from "@/lib/permissions"
import { isSignableParams, signCloudinaryParams } from "@/lib/cloudinary-signature"

export const dynamic = "force-dynamic"

// The image upload button asks this route to "sign" each upload.
// Cloudinary only accepts uploads with a valid signature (once the upload
// preset is set to "Signed"), and only admins can get one here. So nobody
// else can upload images to the club's Cloudinary account.
export async function POST(request: Request) {
  try {
    const check = await requireAdmin()
    if (!check.ok) return check.response

    const apiSecret = process.env.CLOUDINARY_API_SECRET
    if (!apiSecret) {
      console.error("CLOUDINARY_API_SECRET is not set")
      return NextResponse.json(
        { error: "Image upload is not configured on the server." },
        { status: 500 }
      )
    }

    const body = await request.json().catch(() => null)
    const params = body?.paramsToSign
    if (!isSignableParams(params)) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 })
    }

    // Only sign uploads that use OUR upload preset
    const expectedPreset = process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET
    if (expectedPreset && params.upload_preset !== expectedPreset) {
      return NextResponse.json({ error: "Invalid upload preset" }, { status: 400 })
    }

    // The timestamp must be recent (Cloudinary also rejects old ones)
    const timestamp = Number(params.timestamp)
    const nowSeconds = Math.floor(Date.now() / 1000)
    if (!Number.isFinite(timestamp) || Math.abs(nowSeconds - timestamp) > 60 * 60) {
      return NextResponse.json({ error: "Invalid timestamp" }, { status: 400 })
    }

    return NextResponse.json({ signature: signCloudinaryParams(params, apiSecret) })
  } catch (error) {
    console.error("Error signing upload:", error)
    return NextResponse.json({ error: "Could not sign upload" }, { status: 500 })
  }
}
