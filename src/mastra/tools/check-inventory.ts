import { createTool } from '@mastra/core/tools'
import { z } from 'zod'
import { pgPool } from '../db/pg-client'

/**
 * Check Inventory Tool
 * 
 * Lets the agent look up current stock levels for products by name.
 * This is needed because the manageInventory tool requires a product UUID,
 * but users will say things like "how many apples do we have?"
 * 
 * The agent will typically:
 * 1. Use checkInventory to find the product + its UUID
 * 2. Then use manageInventory with that UUID to update stock
 */
export const checkInventory = createTool({
  id: 'check-inventory',
  description: 'Check current inventory/stock levels for products. Search by name (partial match supported).',
  inputSchema: z.object({
    productName: z.string().describe('Product name or partial name to search for'),
    tenantId: z.string().optional().describe('Tenant ID to scope search (set by system)'),
  }),
  outputSchema: z.object({
    products: z.array(z.object({
      id: z.string(),
      name: z.string(),
      category: z.string(),
      price: z.number(),
      inventoryCount: z.number(),
    })),
    totalFound: z.number(),
  }),
  execute: async (input) => {
    const { productName, tenantId } = input

    const sql = tenantId
      ? `SELECT id::text, name, category, price::float, inventory_count
         FROM products
         WHERE LOWER(name) LIKE LOWER($1) AND tenant_id = $2
         ORDER BY name LIMIT 10`
      : `SELECT id::text, name, category, price::float, inventory_count
         FROM products
         WHERE LOWER(name) LIKE LOWER($1)
         ORDER BY name LIMIT 10`

    const params = tenantId
      ? [`%${productName}%`, tenantId]
      : [`%${productName}%`]

    const result = await pgPool.query(sql, params)

    return {
      products: result.rows.map(row => ({
        id: row.id,
        name: row.name,
        category: row.category,
        price: row.price,
        inventoryCount: row.inventory_count,
      })),
      totalFound: result.rows.length,
    }
  },
})
