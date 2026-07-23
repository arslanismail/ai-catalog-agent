/**
 * Calculates the cosine similarity between two vectors.
 *
 * Cosine similarity measures the angle between two vectors:
 * - 1.0 = identical direction (most similar)
 * - 0.0 = orthogonal (unrelated)
 * - -1.0 = opposite direction (most dissimilar)
 *
 * @param a - First vector
 * @param b - Second vector
 * @returns Cosine similarity value between -1 and 1
 * @throws Error if vector dimensions don't match
 */
export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length) {
    throw new Error(`Vector dimension mismatch: ${a.length} vs ${b.length}`)
  }

  let dotProduct = 0
  let magnitudeA = 0
  let magnitudeB = 0

  for (let i = 0; i < a.length; i++) {
    dotProduct += a[i] * b[i]
    magnitudeA += a[i] * a[i]
    magnitudeB += b[i] * b[i]
  }

  const magnitude = Math.sqrt(magnitudeA) * Math.sqrt(magnitudeB)

  if (magnitude === 0) return 0

  return dotProduct / magnitude
}
