import 'dotenv/config'
import { readFileSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import pg from 'pg'

const __dirname = dirname(fileURLToPath(import.meta.url))

async function setupDatabase() {
  const connectionString = process.env.POSTGRES_CONNECTION_STRING
  if (!connectionString) {
    console.error('❌ POSTGRES_CONNECTION_STRING environment variable is not set.')
    console.error('   Add it to your .env file, e.g.:')
    console.error('   POSTGRES_CONNECTION_STRING=postgresql://user:password@localhost:5432/smart_catalog')
    process.exit(1)
  }

  const client = new pg.Client({ connectionString })

  try {
    await client.connect()
    console.log('✅ Connected to PostgreSQL')

    // Attempt to enable pgvector extension
    try {
      await client.query('CREATE EXTENSION IF NOT EXISTS vector')
      console.log('✅ pgvector extension enabled')
    } catch (err: any) {
      console.error('❌ Failed to enable pgvector extension.')
      console.error(`   Error: ${err.message}`)
      console.error('')
      console.error('   pgvector must be installed on your PostgreSQL server.')
      console.error('')
      console.error('   macOS installation instructions:')
      console.error('   ─────────────────────────────────')
      console.error('   1. Install via Homebrew:')
      console.error('      brew install pgvector')
      console.error('')
      console.error('   2. Or build from source:')
      console.error('      cd /tmp')
      console.error('      git clone --branch v0.8.0 https://github.com/pgvector/pgvector.git')
      console.error('      cd pgvector')
      console.error('      make')
      console.error('      make install')
      console.error('')
      console.error('   3. Then restart PostgreSQL:')
      console.error('      brew services restart postgresql@16')
      console.error('')
      console.error('   After installing, re-run this script.')
      process.exit(1)
    }

    // Run the schema SQL
    const sqlPath = join(__dirname, 'setup-db.sql')
    const sql = readFileSync(sqlPath, 'utf-8')
    await client.query(sql)
    console.log('✅ Database schema created successfully')
    console.log('')
    console.log('   Tables: products')
    console.log('   Indexes: idx_products_category, idx_products_embedding')
  } catch (err: any) {
    console.error('❌ Database setup failed:', err.message)
    process.exit(1)
  } finally {
    await client.end()
  }
}

setupDatabase()
