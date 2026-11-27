import { NextAuthOptions } from "next-auth"
import Google from "next-auth/providers/google"
import clientPromise from "@/lib/mongodb"
import { isSuperAdminEmail, resolveRole } from "@/lib/roles"

// Looks up the role saved in the database and applies the role rules
// (the super admin always comes from SUPER_ADMIN_EMAIL, never the database).
async function getRoleFor(email: string) {
  const client = await clientPromise
  const dbUser = await client
    .db("kvlc_database")
    .collection("users")
    .findOne({ email })
  return resolveRole(email, dbUser?.role)
}

export const authOptions: NextAuthOptions = {
  providers: [
    Google({
      clientId: process.env.GOOGLE_CLIENT_ID as string,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET as string,
    }),
  ],
  secret: process.env.NEXTAUTH_SECRET,
  // Use our own sign-in page instead of the plain built-in one
  pages: {
    signIn: "/sign-in",
  },
  callbacks: {
    // Keep the token's role in sync with the database so the JWT itself
    // never holds a stale role (the /admin middleware reads this).
    async jwt({ token }) {
      if (token.email) {
        token.role = await getRoleFor(token.email)
      }
      return token
    },
    // Fetch the latest role from the database on every session check, so a
    // promotion or demotion takes effect immediately.
    async session({ session, token }) {
      if (session.user?.email) {
        session.user.role = await getRoleFor(session.user.email)
      } else {
        session.user.role = token.role ?? "user"
      }
      return session
    },
  },
  events: {
    async signIn({ user }) {
      if (user?.email) {
        const client = await clientPromise
        const db = client.db("kvlc_database")
        // An existing role (for example "admin" after a promotion) must
        // survive a re-login. Only brand-new users default to "user".
        const existing = await db.collection("users").findOne({ email: user.email })
        const role = isSuperAdminEmail(user.email)
          ? "superadmin"
          : existing?.role ?? "user"
        await db.collection("users").updateOne(
          { email: user.email },
          {
            $set: {
              name: user.name,
              image: user.image,
              role: role,
              lastLogin: new Date(),
            },
          },
          { upsert: true }
        )
      }
    },
  },
}
