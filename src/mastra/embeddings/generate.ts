import { embed } from 'ai'
import { ModelRouterEmbeddingModel } from '@mastra/core/llm'

/**
 * Generates a 1536-dimensional embedding vector for the given text.
 * 
 * BEFORE (Phase 2 initial): We called OpenAI SDK directly:
 *   import OpenAI from 'openai'
 *   const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
 *   const response = await openai.embeddings.create({ model: '...', input: text })
 * 
 * PROBLEM: Direct SDK calls bypass Mastra's tracing system.
 *   The embedding cost was invisible in Studio traces.
 * 
 * AFTER (Fixed): We use Mastra's ModelRouterEmbeddingModel + the `embed` function
 *   from the Vercel AI SDK (`ai` package). This routes through Mastra's model
 *   abstraction, which means:
 *   - Embedding calls appear in traces
 *   - Token usage is tracked
 *   - Cost is calculated
 *   - The OPENAI_API_KEY is auto-detected from env (no manual config)
 */
export async function generateEmbedding(text: string): Promise<number[]> {
  const { embedding } = await embed({
    model: new ModelRouterEmbeddingModel('openai/text-embedding-3-small'),
    value: text,
  })
  return embedding
}
