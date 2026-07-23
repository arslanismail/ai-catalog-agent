import Redis from 'ioredis'
import { generateEmbedding } from '../embeddings/generate'
import { cosineSimilarity } from '../utils/math'

interface CacheEntry {
  embedding: number[]
  response: string
  query: string
  tenantId: string
  timestamp: number
}

/**
 * Semantic Cache
 * 
 * Instead of matching queries by exact text (where "find apples" ≠ "show me apples"),
 * this cache matches by MEANING using embedding similarity.
 * 
 * How it works:
 * 1. New query comes in → generate its embedding
 * 2. Compare against all cached query embeddings (same tenant only)
 * 3. If similarity ≥ 0.95 → return cached response (no LLM call)
 * 4. If no match → return null (caller should proceed to LLM)
 * 5. After LLM responds → store the query embedding + response for next time
 * 
 * Cost impact:
 * - Cache HIT: ~$0.000002 (just the embedding call, no LLM)
 * - Cache MISS: ~$0.00025 (embedding + full LLM call)
 * - Savings: ~99% per cached query
 */
export class SemanticCache {
  private redis: Redis
  private threshold: number
  private ttlSeconds: number

  constructor(config?: { redisUrl?: string; threshold?: number; ttlSeconds?: number }) {
    this.redis = new Redis(config?.redisUrl || process.env.REDIS_URL || 'redis://localhost:6379')
    this.threshold = config?.threshold ?? 0.95
    this.ttlSeconds = config?.ttlSeconds ?? 3600 // 1 hour default
  }

  /**
   * Look up a query in the cache.
   * Returns the cached response if a semantically similar query exists, null otherwise.
   */
  async lookup(query: string, tenantId: string): Promise<{ hit: boolean; response?: string; similarity?: number }> {
    try {
      const queryEmbedding = await generateEmbedding(query)

      // Get all cache entries for this tenant
      const keys = await this.redis.keys(`semantic-cache:${tenantId}:*`)
      if (keys.length === 0) return { hit: false }

      // Check each cached entry for similarity
      for (const key of keys) {
        const raw = await this.redis.get(key)
        if (!raw) continue

        const entry: CacheEntry = JSON.parse(raw)
        const similarity = cosineSimilarity(queryEmbedding, entry.embedding)

        if (similarity >= this.threshold) {
          return { hit: true, response: entry.response, similarity }
        }
      }

      return { hit: false }
    } catch (error) {
      // Cache failures should not break the system — fail open
      console.error('[SemanticCache] Lookup failed, proceeding without cache:', error)
      return { hit: false }
    }
  }

  /**
   * Store a query + response in the cache for future lookups.
   */
  async store(query: string, response: string, tenantId: string): Promise<void> {
    try {
      const embedding = await generateEmbedding(query)
      const entry: CacheEntry = {
        embedding,
        response,
        query,
        tenantId,
        timestamp: Date.now(),
      }
      const key = `semantic-cache:${tenantId}:${Date.now()}-${Math.random().toString(36).slice(2)}`
      await this.redis.set(key, JSON.stringify(entry), 'EX', this.ttlSeconds)
    } catch (error) {
      // Cache store failures are non-critical
      console.error('[SemanticCache] Store failed:', error)
    }
  }

  /**
   * Clear all cached entries (useful for testing)
   */
  async clear(tenantId?: string): Promise<void> {
    const pattern = tenantId ? `semantic-cache:${tenantId}:*` : 'semantic-cache:*'
    const keys = await this.redis.keys(pattern)
    if (keys.length > 0) {
      await this.redis.del(...keys)
    }
  }
}

// Singleton instance
export const semanticCache = new SemanticCache()
