import pg from 'pg'

const { Pool } = pg

export const pgPool = new Pool({
  connectionString: process.env.POSTGRES_CONNECTION_STRING,
})

/**
 * Simple connection test — resolves if the pool can reach the database.
 */
export async function testConnection(): Promise<boolean> {
  const client = await pgPool.connect()
  try {
    await client.query('SELECT 1')
    return true
  } finally {
    client.release()
  }
}
