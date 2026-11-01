/**
 * ONE-TIME CLEANUP SCRIPT - DO NOT RUN ON PRODUCTION UNLESS NECESSARY
 * 
 * This script removes invalid entries from likedBy arrays in the literature collection
 * Run with: npx ts-node scripts/cleanup-likes.ts
 * 
 * Safety: Uses MONGODB_URI from environment - ensure you're pointing to the correct DB
 */

import { MongoClient } from "mongodb";

const INVALID_PATTERNS = [
  /\$\{.*\}/, // template literals like ${randomEmail}
  /^testuser_/, // testuser_*
  /test/i, // contains test
];

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function cleanupLikes() {
  if (!process.env.MONGODB_URI) {
    console.error("❌ MONGODB_URI not found in environment");
    process.exit(1);
  }

  // Safety check - prevent running on production by default
  if (process.env.NODE_ENV === "production" && !process.env.FORCE_CLEANUP) {
    console.error("❌ Refusing to run in production. Set FORCE_CLEANUP=true to override.");
    process.exit(1);
  }

  const client = new MongoClient(process.env.MONGODB_URI);
  
  try {
    await client.connect();
    const db = client.db("kvlc_database");
    const collection = db.collection("literature");

    console.log("🔍 Scanning for invalid likes...");
    
    const items = await collection.find({ likedBy: { $exists: true, $ne: [] } }).toArray();
    
    let totalCleaned = 0;
    
    for (const item of items) {
      const likedBy = Array.isArray(item.likedBy) ? item.likedBy : [];
      const originalLength = likedBy.length;
      
      const cleaned = likedBy.filter((email: string) => {
        if (typeof email !== "string") return false;
        if (!EMAIL_REGEX.test(email)) return false;
        for (const pattern of INVALID_PATTERNS) {
          if (pattern.test(email)) return false;
        }
        return true;
      });
      
      if (cleaned.length !== originalLength) {
        console.log(`🧹 Cleaning ${item._id}: removed ${originalLength - cleaned.length} invalid entries`);
        await collection.updateOne(
          { _id: item._id },
          { $set: { likedBy: cleaned } }
        );
        totalCleaned += (originalLength - cleaned.length);
      }
    }
    
    console.log(`✅ Cleanup complete. Removed ${totalCleaned} invalid entries total.`);
  } catch (error) {
    console.error("❌ Error during cleanup:", error);
    process.exit(1);
  } finally {
    await client.close();
  }
}

cleanupLikes();
