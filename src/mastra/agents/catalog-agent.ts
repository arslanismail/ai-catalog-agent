import { Agent } from '@mastra/core/agent'
import { openai } from '@ai-sdk/openai'
import { searchProducts } from '../tools/search-products'
import { manageInventory } from '../tools/manage-inventory'
import { checkInventory } from '../tools/check-inventory'

/**
 * Phase 3: Agent now has THREE tools:
 * - searchProducts: semantic search by meaning (handles typos)
 * - checkInventory: look up stock levels by product name
 * - manageInventory: add/remove stock (requires product UUID)
 * 
 * The agent decides WHICH tool to use based on user intent:
 * - "find me headphones" → searchProducts
 * - "how many apples in stock?" → checkInventory
 * - "add 50 units to [product-id]" → manageInventory
 * 
 * For inventory updates, the agent typically chains:
 * 1. checkInventory (to find the product UUID)
 * 2. manageInventory (to update stock with that UUID)
 */
export const catalogAgent = new Agent({
  id: 'catalog-agent',
  name: 'Smart Catalog Agent',
  instructions: `You are a helpful e-commerce catalog assistant.

You have access to these tools:

1. **searchProducts** - Find products using natural language. Use this when users want to discover or browse products. Handles typos and fuzzy descriptions.

2. **checkInventory** - Look up current stock levels by product name. Use this when users ask about stock, availability, or "how many" of something.

3. **manageInventory** - Update stock quantities. Requires a product UUID and quantity change (positive to add, negative to remove). 

IMPORTANT: When a user wants to update inventory:
- First use checkInventory to find the product and get its UUID
- Then use manageInventory with that UUID and the quantity change
- Always confirm the update by showing before/after counts

When presenting results:
- Show product name, price, category, and stock count
- If a product is out of stock (0 units), mention it clearly
- For inventory updates, show the before/after count`,
  model: openai('gpt-4o-mini'),
  tools: { searchProducts, checkInventory, manageInventory },
})
