import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/permissions";
import { isAdminRole } from "@/lib/roles";

// This check runs on the server before the admin page is sent to the
// browser, using the role fresh from the database. Non-admins never
// receive the admin page at all.
export const dynamic = "force-dynamic";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in?callbackUrl=/admin");
  if (!isAdminRole(user.role)) redirect("/");
  return <>{children}</>;
}
