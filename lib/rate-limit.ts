import { NextResponse } from "next/server";
import clientPromise from "@/lib/mongodb";

export interface RateLimitConfig {
  interval: number; // in milliseconds
  limit: number; // number of requests allowed in interval
}

export interface RateLimitResult {
  success: boolean;
  limit: number;
  remaining: number;
  reset: number;
}

export async function checkRateLimit(
  identifier: string,
  config: RateLimitConfig = { interval: 60 * 1000, limit: 10 }
): Promise<RateLimitResult> {
  try {
    const client = await clientPromise;
    const db = client.db("kvlc_database");
    const collection = db.collection("rate_limits");
    
    const now = new Date();
    const windowStart = new Date(now.getTime() - config.interval);
    const resetTime = new Date(now.getTime() + config.interval);
    
    // Count requests in the last interval
    const count = await collection.countDocuments({
      userId: identifier,
      timestamp: { $gte: windowStart },
    });
    
    if (count >= config.limit) {
      // Find the oldest request in the window to calculate reset time
      const oldestRequest = await collection
        .find({ userId: identifier, timestamp: { $gte: windowStart } })
        .sort({ timestamp: 1 })
        .limit(1)
        .toArray();
      
      const reset = oldestRequest.length > 0
        ? new Date(oldestRequest[0].timestamp.getTime() + config.interval).getTime()
        : resetTime.getTime();
      
      return {
        success: false,
        limit: config.limit,
        remaining: 0,
        reset,
      };
    }
    
    // Add current request
    await collection.insertOne({
      userId: identifier,
      timestamp: now,
    });
    
    return {
      success: true,
      limit: config.limit,
      remaining: config.limit - count - 1,
      reset: resetTime.getTime(),
    };
  } catch (error) {
    console.error("Rate limit error:", error);
    // Fail open - allow request if rate limiting fails
    return {
      success: true,
      limit: config.limit,
      remaining: config.limit,
      reset: Date.now() + config.interval,
    };
  }
}

// Create TTL index on collection (run once)
export async function ensureRateLimitIndex() {
  try {
    const client = await clientPromise;
    const db = client.db("kvlc_database");
    const collection = db.collection("rate_limits");
    
    await collection.createIndex(
      { timestamp: 1 },
      { expireAfterSeconds: 60, name: "ttl_rate_limit" }
    );
  } catch (error) {
    console.error("Error creating rate limit index:", error);
  }
}
