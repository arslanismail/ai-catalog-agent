# Smart Catalog Agent

An AI-powered e-commerce catalog agent that demonstrates production-grade patterns for semantic search, multi-tenant APIs, and cost optimization through semantic caching.

Built with **Mastra** (AI agent framework), **Express** (production API gateway), **PostgreSQL + pgvector** (vector search), and **Redis** (semantic caching + rate limiting).

## What It Does

- **Semantic Product Search** — Find products by meaning, not keywords. "chep fresh aples" finds "Cheap Fresh Apples" because embeddings capture intent despite typos.
- **Inventory Management** — Add/remove stock through natural language. The agent chains tools: looks up the product UUID, then updates inventory transactionally.
- **Multi-Tenant Isolation** — Multiple store clients share one deployment. Each has their own API key, sees only their products, has independent rate limits.
- **Semantic Caching** — Similar queries served from cache ($0 cost). "find me apples" and "find apples" hit the same cache entry because their embeddings are similar.
- **Observability** — Automatic tracing of every LLM call (token counts, latency, cost) via Mastra's built-in observability.

## Architecture

```
Client (curl / frontend / Postman)
    │
    ▼
Express Server (port 3001)
    ├── Auth Middleware (API key → tenant lookup)
    ├── Rate Limit Middleware (Redis counter, per-tenant)
    ├── Semantic Cache (embedding similarity check)
    │     ├── HIT → return cached response ($0 LLM cost)
    │     └── MISS ↓
    └── Mastra Agent (gpt-4o-mini)
              ├── searchProducts tool (embedding + pgvector cosine search)
              ├── checkInventory tool (SQL LIKE lookup)
              └── manageInventory tool (transactional SQL)
                        │
                        ▼
              PostgreSQL (products + tenants tables)
              Redis (cache entries + rate limit counters)
```

## Tech Decisions

| Decision | Why |
|---|---|
| **Mastra** for agent orchestration | Handles tool-calling loop, multi-step reasoning, observability. Saves ~200 lines of manual tool-call parsing code. |
| **Express** for production API | Mastra's built-in API has no auth. Express adds API key validation, rate limiting, and tenant scoping. |
| **`@ai-sdk/openai`** instead of model strings | Mastra's `'openai/gpt-4o-mini'` string only works inside `mastra dev`. The direct provider works from Express too. |
| **pgvector** over Pinecone/Weaviate | Self-contained, free, no vendor lock-in. PostgreSQL handles both relational data AND vector search. |
| **Redis** for both caching and rate limiting | Sub-millisecond lookups, TTL support, already deployed for one use so use it for both. |
| **Embedding-based cache** over exact-match | Understands that "find apples" ≈ "find me apples" (same meaning = same cache entry). |
| **Tenant isolation via column** over separate DBs | Simpler to manage, same code path, cheaper. `WHERE tenant_id = $X` scopes all queries. |

## Project Structure

```
smart-catalog-agent/
├── src/
│   ├── mastra/                        # Mastra agent layer
│   │   ├── index.ts                   # Mastra instance (agents + observability)
│   │   ├── agents/
│   │   │   └── catalog-agent.ts       # Agent definition (instructions + model + tools)
│   │   ├── tools/
│   │   │   ├── search-products.ts     # Semantic search (embedding + pgvector)
│   │   │   ├── check-inventory.ts     # Stock lookup by name
│   │   │   └── manage-inventory.ts    # Stock update (transactional)
│   │   ├── embeddings/
│   │   │   └── generate.ts           # Text → 1536-dim vector via OpenAI
│   │   ├── cache/
│   │   │   └── semantic-cache.ts      # Redis-based semantic similarity cache
│   │   ├── db/
│   │   │   └── pg-client.ts          # PostgreSQL connection pool
│   │   └── utils/
│   │       └── math.ts               # Cosine similarity function
│   └── server/                        # Express production API
│       ├── index.ts                   # Express app (port 3001)
│       ├── auth.ts                    # API key validation middleware
│       └── rate-limit.ts             # Redis-based rate limiter
├── scripts/
│   ├── setup-db.sql                   # PostgreSQL schema (products + pgvector)
│   ├── setup-db.ts                    # Runs the SQL file
│   └── seed-products.ts              # Populates 15 sample products with embeddings
├── postman-collection.json           # Postman collection for all API endpoints
├── .env.example                      # Environment variable template
├── package.json
├── tsconfig.json
└── README.md
```

## Prerequisites

- **Node.js** ≥ 18
- **PostgreSQL** with pgvector extension (`brew install pgvector`)
- **Redis** (`brew install redis && brew services start redis`)
- **OpenAI API key** (for gpt-4o-mini + text-embedding-3-small)

## Setup

```bash
# 1. Install dependencies
npm install

# 2. Create .env file
cp .env.example .env
# Edit .env with your OpenAI key and database connection string

# 3. Create database and schema
createdb smart_catalog
psql smart_catalog -c "CREATE EXTENSION IF NOT EXISTS vector;"
npm run setup-db

# 4. Seed sample products (generates embeddings via OpenAI)
npm run seed

# 5. Create test tenants
psql smart_catalog -c "
INSERT INTO tenants (id, name, api_key, rate_limit_per_minute) VALUES
  ('store-a', 'Fresh Mart', 'sk-store-a-test-key-123', 100),
  ('store-b', 'Tech Shop', 'sk-store-b-test-key-456', 50)
ON CONFLICT DO NOTHING;
UPDATE products SET tenant_id = 'store-a' WHERE category IN ('fruits', 'home');
UPDATE products SET tenant_id = 'store-b' WHERE category IN ('electronics', 'clothing');
"
```

## Running

### Development (Studio UI + traces):
```bash
npx mastra dev
# → Studio at http://localhost:4111
```

### Production-like (Express API with auth):
```bash
npm run server
# → API at http://localhost:3001
```

## API Usage

### Search products:
```bash
curl -X POST http://localhost:3001/api/chat \
  -H "Authorization: Bearer sk-store-a-test-key-123" \
  -H "Content-Type: application/json" \
  -d '{"message": "find me cheap apples"}'
```

### Check inventory:
```bash
curl -X POST http://localhost:3001/api/chat \
  -H "Authorization: Bearer sk-store-a-test-key-123" \
  -H "Content-Type: application/json" \
  -d '{"message": "how many Fresh Organic Apples in stock?"}'
```

### Update inventory:
```bash
curl -X POST http://localhost:3001/api/chat \
  -H "Authorization: Bearer sk-store-a-test-key-123" \
  -H "Content-Type: application/json" \
  -d '{"message": "add 50 units of Fresh Organic Apples"}'
```

### Clear cache:
```bash
curl -X DELETE http://localhost:3001/api/cache \
  -H "Authorization: Bearer sk-store-a-test-key-123"
```

## Response Format

```json
{
  "response": "Here are some apple products...",
  "tenant": "Fresh Mart",
  "cacheHit": false,
  "usage": {
    "inputTokens": 1416,
    "outputTokens": 143,
    "totalTokens": 1559
  }
}
```

When `cacheHit: true`, `usage.totalTokens` will be `0` — the response was served from semantic cache without calling OpenAI.

## Environment Variables

```bash
OPENAI_API_KEY=sk-...                    # OpenAI API key (required)
POSTGRES_CONNECTION_STRING=postgresql://user@localhost:5432/smart_catalog
REDIS_URL=redis://localhost:6379
PORT=3001                                # Express server port (optional)
```

## How Semantic Caching Works

1. Query arrives: "find me apples"
2. Generate embedding (1536-dim vector) for the query
3. Compare against all cached query embeddings using cosine similarity
4. If similarity ≥ 0.95 → return cached response instantly ($0 LLM cost)
5. If no match → call the agent normally, then cache the result for next time

This means "find me apples" and "find apples" hit the same cache entry because their embeddings are nearly identical in meaning-space.

## Cost Analysis

| Scenario | Tokens | Cost |
|---|---|---|
| Normal query (cache miss) | ~1500 | ~$0.00025 |
| Cached query (cache hit) | 0 | ~$0.000002 (embedding only) |
| Auth failure | 0 | $0 |
| Rate limited | 0 | $0 |

With 60% cache hit rate across 1000 daily queries: **saves ~$4.50/month per tenant**.

## License

MIT
