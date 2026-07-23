/**
 * Seed script: Populates the products table with sample data + embeddings.
 * 
 * Run with: npx tsx scripts/seed-products.ts
 * 
 * This script:
 * 1. Connects to PostgreSQL
 * 2. Clears existing products (fresh start)
 * 3. For each sample product, generates an embedding via OpenAI
 * 4. Inserts the product + embedding into the database
 * 
 * You'll see each product being processed — embeddings take ~200ms each.
 */
import 'dotenv/config'
import pg from 'pg'
import { embed } from 'ai'
import { ModelRouterEmbeddingModel } from '@mastra/core/llm'

const { Pool } = pg

const pool = new Pool({
  connectionString: process.env.POSTGRES_CONNECTION_STRING,
})

// Sample products across multiple categories
const SAMPLE_PRODUCTS = [
  // Fruits & Vegetables
  { name: 'Fresh Organic Apples', description: 'Crispy organic Fuji apples, perfect for snacking. Grown locally without pesticides.', price: 4.99, category: 'fruits', inventory_count: 150 },
  { name: 'Cheap Fresh Apples', description: 'Budget-friendly red delicious apples, great value for families.', price: 2.49, category: 'fruits', inventory_count: 300 },
  { name: 'Green Bananas', description: 'Slightly unripe bananas, perfect for smoothies or ripening at home.', price: 1.99, category: 'fruits', inventory_count: 200 },
  { name: 'Organic Avocados', description: 'Ripe Hass avocados from Mexico, creamy and ready to eat.', price: 3.49, category: 'fruits', inventory_count: 80 },
  { name: 'Fresh Strawberries', description: 'Sweet California strawberries, hand-picked and packed fresh daily.', price: 5.99, category: 'fruits', inventory_count: 60 },

  // Electronics
  { name: 'Wireless Bluetooth Headphones', description: 'Noise-cancelling over-ear headphones with 30-hour battery life and premium sound quality.', price: 79.99, category: 'electronics', inventory_count: 45 },
  { name: 'USB-C Fast Charger', description: '65W GaN USB-C charger, compatible with laptops, phones, and tablets. Compact travel-friendly design.', price: 34.99, category: 'electronics', inventory_count: 120 },
  { name: 'Mechanical Keyboard', description: 'RGB mechanical gaming keyboard with Cherry MX Blue switches. Full-size with media controls.', price: 89.99, category: 'electronics', inventory_count: 30 },
  { name: 'Portable Power Bank', description: '20000mAh portable charger with dual USB-C ports. Charges phones 4-5 times on a single charge.', price: 29.99, category: 'electronics', inventory_count: 90 },

  // Home & Kitchen
  { name: 'Stainless Steel Water Bottle', description: 'Double-walled insulated bottle, keeps drinks cold 24hrs or hot 12hrs. BPA-free, 750ml capacity.', price: 24.99, category: 'home', inventory_count: 200 },
  { name: 'Non-Stick Frying Pan', description: '12-inch ceramic non-stick frying pan. PFOA-free coating, oven-safe up to 450°F.', price: 39.99, category: 'home', inventory_count: 55 },
  { name: 'Coffee French Press', description: 'Borosilicate glass French press, 1-liter capacity. Makes rich, full-bodied coffee in 4 minutes.', price: 19.99, category: 'home', inventory_count: 75 },

  // Clothing
  { name: 'Cotton Crew Neck T-Shirt', description: 'Premium 100% organic cotton t-shirt. Soft, breathable, and pre-shrunk. Available in black.', price: 18.99, category: 'clothing', inventory_count: 500 },
  { name: 'Running Shoes', description: 'Lightweight mesh running shoes with foam cushioning. Great for daily runs and gym workouts.', price: 64.99, category: 'clothing', inventory_count: 40 },
  { name: 'Winter Down Jacket', description: 'Warm 800-fill down jacket with waterproof shell. Packable into its own pocket for travel.', price: 149.99, category: 'clothing', inventory_count: 25 },
]

async function generateEmbedding(text: string): Promise<number[]> {
  const { embedding } = await embed({
    model: new ModelRouterEmbeddingModel('openai/text-embedding-3-small'),
    value: text,
  })
  return embedding
}

async function seed() {
  console.log('🌱 Starting product seeding...\n')
  console.log(`📦 Will seed ${SAMPLE_PRODUCTS.length} products\n`)

  // Clear existing products
  await pool.query('DELETE FROM products')
  console.log('🗑️  Cleared existing products\n')

  for (let i = 0; i < SAMPLE_PRODUCTS.length; i++) {
    const product = SAMPLE_PRODUCTS[i]
    const textForEmbedding = `${product.name} ${product.description}`
    
    console.log(`[${i + 1}/${SAMPLE_PRODUCTS.length}] Embedding: "${product.name}"...`)
    
    const embedding = await generateEmbedding(textForEmbedding)
    
    // Format embedding as pgvector expects: [0.1, 0.2, ...]
    const embeddingStr = `[${embedding.join(',')}]`
    
    await pool.query(
      `INSERT INTO products (name, description, price, category, inventory_count, embedding)
       VALUES ($1, $2, $3, $4, $5, $6::vector)`,
      [product.name, product.description, product.price, product.category, product.inventory_count, embeddingStr]
    )
    
    console.log(`   ✅ Stored (${embedding.length} dimensions, $${product.price}, ${product.category})\n`)
  }

  // Verify
  const result = await pool.query('SELECT count(*) as total FROM products')
  console.log(`\n🎉 Done! ${result.rows[0].total} products in database.`)
  console.log('\nYou can now search for products in Mastra Studio!')
  
  await pool.end()
}

seed().catch((err) => {
  console.error('❌ Seed failed:', err.message)
  process.exit(1)
})
