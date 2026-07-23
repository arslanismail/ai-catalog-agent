import { Request, Response, NextFunction } from 'express'
import Redis from 'ioredis'

const redis = new Redis(process.env.REDIS_URL || 'redis://localhost:6379')

/**
 * Rate limiting middleware using Redis.
 * 
 * How it works:
 * 1. Uses a Redis key like "rate:store-a" with a counter
 * 2. On each request: increment the counter
 * 3. If counter > tenant's limit → reject with 429
 * 4. Key expires after 60 seconds (sliding window resets)
 * 
 * This costs nothing — just a Redis INCR. No LLM call on rejection.
 */
export async function rateLimitMiddleware(req: Request, res: Response, next: NextFunction) {
  const tenant = req.tenant
  if (!tenant) {
    next()
    return
  }

  const key = `rate:${tenant.id}`
  
  try {
    const current = await redis.incr(key)
    
    // Set expiry on first request in the window
    if (current === 1) {
      await redis.expire(key, 60) // 60-second window
    }

    if (current > tenant.rateLimitPerMinute) {
      res.status(429).json({
        error: `Rate limit exceeded. Max ${tenant.rateLimitPerMinute} requests/minute.`,
        retryAfterSeconds: await redis.ttl(key),
      })
      return
    }

    // Add rate limit headers for transparency
    res.setHeader('X-RateLimit-Limit', tenant.rateLimitPerMinute)
    res.setHeader('X-RateLimit-Remaining', tenant.rateLimitPerMinute - current)

    next()
  } catch (error) {
    // If Redis is down, allow the request through (fail open)
    next()
  }
}
