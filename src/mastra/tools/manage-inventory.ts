import { createTool } from '@mastra/core/tools'
import { z } from 'zod'
import { pgPool } from '../db/pg-client.js'

export const manageInventory = createTool({
  id: 'manage-inventory',
  description:
    'Update product inventory counts. Use positive numbers to add stock, negative to remove.',
  inputSchema: z.object({
    productId: z.string().describe('Product UUID identifier'),
    quantity: z
      .number()
      .int()
      .describe('Quantity change (positive to add stock, negative to remove)'),
  }),
  outputSchema: z.object({
    productId: z.string(),
    previousCount: z.number().nonnegative(),
    newCount: z.number().nonnegative(),
    quantityChanged: z.number(),
  }),
  execute: async (inputData) => {
    const { productId, quantity } = inputData
    const client = await pgPool.connect()
    try {
      await client.query('BEGIN')
      const result = await client.query(
        'SELECT inventory_count FROM products WHERE id = $1 FOR UPDATE',
        [productId],
      )
      if (result.rows.length === 0) {
        await client.query('ROLLBACK')
        throw new Error(
          `PRODUCT_NOT_FOUND: Product ${productId} does not exist`,
        )
      }
      const previousCount = result.rows[0].inventory_count as number
      const newCount = previousCount + quantity
      if (newCount < 0) {
        await client.query('ROLLBACK')
        throw new Error(
          `INSUFFICIENT_STOCK: Current stock is ${previousCount}, requested change is ${quantity}`,
        )
      }
      await client.query(
        'UPDATE products SET inventory_count = $1, updated_at = NOW() WHERE id = $2',
        [newCount, productId],
      )
      await client.query('COMMIT')
      return { productId, previousCount, newCount, quantityChanged: quantity }
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {})
      throw error
    } finally {
      client.release()
    }
  },
})
