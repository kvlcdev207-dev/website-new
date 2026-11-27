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

// Ready-made limits for each kind of action
export const RATE_LIMITS = {
  like: { interval: 60 * 1000, limit: 10 }, // 10 likes per minute
  comment: { interval: 60 * 1000, limit: 5 }, // 5 comments per minute
  post: { interval: 10 * 60 * 1000, limit: 5 }, // 5 new posts per 10 minutes
} satisfies Record<string, RateLimitConfig>;

// MongoDB removes old rate-limit records automatically once "expiresAt"
// has passed. The index only needs creating once per server start.
let expiryIndexReady: Promise<unknown> | null = null;
function ensureExpiryIndex() {
  if (!expiryIndexReady) {
    expiryIndexReady = clientPromise
      .then((client) =>
        client
          .db("kvlc_database")
          .collection("rate_limits")
          .createIndex(
            { expiresAt: 1 },
            { expireAfterSeconds: 0, name: "rate_limit_expiry" }
          )
      )
      .catch((error) => {
        console.error("Error creating rate limit index:", error);
        expiryIndexReady = null; // try again next time
      });
  }
  return expiryIndexReady;
}

// identifier should say WHAT and WHO, for example "comment:someone@gmail.com",
// so likes and comments have separate limits.
export async function checkRateLimit(
  identifier: string,
  config: RateLimitConfig = { interval: 60 * 1000, limit: 10 }
): Promise<RateLimitResult> {
  try {
    await ensureExpiryIndex();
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
      expiresAt: resetTime,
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

// The standard "slow down" reply for when a limit is hit
export function tooManyRequestsBody(result: RateLimitResult) {
  const retryAfter = Math.max(1, Math.ceil((result.reset - Date.now()) / 1000));
  return {
    body: { error: "Too many requests. Please wait a little and try again." },
    init: {
      status: 429,
      headers: {
        "X-RateLimit-Limit": result.limit.toString(),
        "X-RateLimit-Remaining": result.remaining.toString(),
        "X-RateLimit-Reset": result.reset.toString(),
        "Retry-After": retryAfter.toString(),
      },
    },
  };
}
