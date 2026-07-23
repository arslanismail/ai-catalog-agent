import 'dotenv/config'
import express from 'express'
import { mastra } from '../mastra/index'
import { authMiddleware } from './auth'
import { rateLimitMiddleware } from './rate-limit'
import { semanticCache } from '../mastra/cache/semantic-cache'

const app = express()
app.use(express.json())

/**
 * Health check — no auth needed
 */
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() })
})

/**
 * Chat endpoint — requires valid API key
 * 
 * The flow (with caching):
 * 1. Auth middleware validates API key → resolves tenant
 * 2. Rate limit middleware checks request count
 * 3. Semantic cache checks if a similar query was already answered
 *    → If HIT: return cached response immediately ($0 LLM cost)
 *    → If MISS: call agent, store result in cache, return response
 */
app.post('/api/chat', authMiddleware, rateLimitMiddleware, async (req, res) => {
  try {
    const { message } = req.body
    const tenant = req.tenant!

    if (!message || typeof message !== 'string') {
      res.status(400).json({ error: 'Missing "message" field in request body.' })
      return
    }

    // === CACHE LOOKUP (before agent) ===
    const cacheResult = await semanticCache.lookup(message, tenant.id)

    if (cacheResult.hit && cacheResult.response) {
      // Cache HIT — return immediately without calling OpenAI
      res.json({
        response: cacheResult.response,
        tenant: tenant.name,
        cacheHit: true,
        similarity: cacheResult.similarity,
        usage: { inputTokens: 0, outputTokens: 0, totalTokens: 0 },
      })
      return
    }

    // === CACHE MISS — call the agent ===
    const agent = mastra.getAgent('catalogAgent')

    const scopedMessage = `[SYSTEM: This request is from tenant "${tenant.id}". When using tools, always pass tenantId="${tenant.id}" to scope results to this tenant's products only.]\n\nUser: ${message}`

    const response = await agent.generate(scopedMessage)

    // === STORE IN CACHE (for next time) ===
    await semanticCache.store(message, response.text, tenant.id)

    res.json({
      response: response.text,
      tenant: tenant.name,
      cacheHit: false,
      usage: response.usage,
    })
  } catch (error) {
    console.error('Chat error:', error)
    res.status(500).json({ error: 'Agent processing failed.' })
  }
})

/**
 * Cache management endpoint — clear cache for a tenant
 */
app.delete('/api/cache', authMiddleware, async (req, res) => {
  const tenant = req.tenant!
  await semanticCache.clear(tenant.id)
  res.json({ message: `Cache cleared for ${tenant.name}` })
})

/**
 * Usage endpoint — shows the tenant their rate limit status
 */
app.get('/api/status', authMiddleware, (req, res) => {
  const tenant = req.tenant!
  res.json({
    tenant: tenant.name,
    tenantId: tenant.id,
    rateLimitPerMinute: tenant.rateLimitPerMinute,
  })
})

const PORT = process.env.PORT || 3001

app.listen(PORT, () => {
  console.log(`\n🚀 Express API Gateway running on http://localhost:${PORT}`)
  console.log(`   POST   /api/chat  — send messages (requires API key)`)
  console.log(`   DELETE /api/cache — clear semantic cache`)
  console.log(`   GET    /api/status — check tenant info`)
  console.log(`   GET    /health    — health check (no auth)\n`)
  console.log(`🧠 Semantic cache: ENABLED (threshold: 0.95, TTL: 1hr)`)
  console.log()
})
