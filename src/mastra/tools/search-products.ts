import { createTool } from '@mastra/core/tools'
import { z } from 'zod'
import { pgPool } from '../db/pg-client'
import { generateEmbedding } from '../embeddings/generate'

/**
 * Search Products Tool
 * 
 * This tool performs SEMANTIC search — it finds products by MEANING, not keywords.
 * 
 * How it works:
 * 1. Takes user's natural language query (e.g., "chep fresh aples")
 * 2. Converts it to a 1536-dimensional embedding vector via OpenAI
 * 3. Compares that vector against every product's embedding using cosine similarity
 * 4. Returns the most similar products, ranked by score
 * 
 * The magic: "chep fresh aples" → embedding → cosine similarity → finds "Cheap Fresh Apples"
 * because their embeddings are close in vector space despite the typos.
 */
export const searchProducts = createTool({
  id: 'search-products',
  description:
    'Search products by semantic similarity to a natural language query. Handles typos and fuzzy descriptions.',
  inputSchema: z.object({
    query: z.string().describe('Natural language product search query'),
    limit: z.number().min(1).max(50).default(5).describe('Maximum number of results'),
    tenantId: z.string().optional().describe('Tenant ID to scope search (set by system)'),
  }),
  outputSchema: z.object({
    products: z.array(
      z.object({
        id: z.string(),
        name: z.string(),
        description: z.string(),
        price: z.number(),
        category: z.string(),
        similarity: z.number(),
      }),
    ),
    totalFound: z.number().nonnegative(),
  }),
  execute: async (input) => {
    const { query, limit, tenantId } = input

    // Step 1: Convert the user's text query into an embedding vector
    const queryEmbedding = await generateEmbedding(query)

    // Step 2: Format embedding for pgvector's SQL syntax
    const embeddingStr = `[${queryEmbedding.join(',')}]`

    // Step 3: Use pgvector's <=> operator for cosine distance search
    // If tenantId is provided, scope to that tenant's products only
    const sql = tenantId
      ? `SELECT id::text, name, description, price::float, category,
                1 - (embedding <=> $1::vector) as similarity
         FROM products
         WHERE tenant_id = $3
         ORDER BY embedding <=> $1::vector
         LIMIT $2`
      : `SELECT id::text, name, description, price::float, category,
                1 - (embedding <=> $1::vector) as similarity
         FROM products
         ORDER BY embedding <=> $1::vector
         LIMIT $2`

    const params = tenantId 
      ? [embeddingStr, limit, tenantId]
      : [embeddingStr, limit]

    const result = await pgPool.query(sql, params)

    return {
      products: result.rows.map(row => ({
        id: row.id,
        name: row.name,
        description: row.description,
        price: row.price,
        category: row.category,
        similarity: Math.round(row.similarity * 1000) / 1000, // 3 decimal places
      })),
      totalFound: result.rows.length,
    }
  },
})
