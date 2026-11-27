import clientPromise from "@/lib/mongodb";

// Records admin actions (who, what, when) in the "adminLog" collection,
// as the project rules require for admin deletions and role changes.
export async function logAdminAction(entry: {
  actorEmail: string;
  action: string; // for example "delete-event" or "change-role"
  targetType: string; // for example "event", "literature", "user"
  targetId: string;
  details?: string;
}): Promise<void> {
  try {
    const client = await clientPromise;
    await client
      .db("kvlc_database")
      .collection("adminLog")
      .insertOne({ ...entry, createdAt: new Date() });
  } catch (error) {
    // A logging problem must never stop the admin action itself
    console.error("Could not write admin log:", error);
  }
}
