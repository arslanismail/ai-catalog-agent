import { Request, Response, NextFunction } from 'express'
import { pgPool } from '../mastra/db/pg-client'

export interface TenantInfo {
  id: string
  name: string
  rateLimitPerMinute: number
}

// Extend Express Request to include tenant
declare global {
  namespace Express {
    interface Request {
      tenant?: TenantInfo
    }
  }
}

/**
 * Auth middleware: validates the API key from Authorization header.
 * 
 * How it works:
 * 1. Reads "Authorization: Bearer sk-store-a-test-key-123" from header
 * 2. Looks up the key in the tenants table
 * 3. If valid + active → attaches tenant info to request, proceeds
 * 4. If invalid → returns 401 immediately (no LLM call, $0 cost)
 */
export async function authMiddleware(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({
      error: 'Missing or invalid Authorization header. Use: Bearer <api-key>',
    })
    return
  }

  const apiKey = authHeader.slice(7) // Remove "Bearer " prefix

  try {
    const result = await pgPool.query(
      'SELECT id, name, rate_limit_per_minute FROM tenants WHERE api_key = $1 AND is_active = true',
      [apiKey]
    )

    if (result.rows.length === 0) {
      res.status(401).json({ error: 'Invalid API key or tenant is deactivated.' })
      return
    }

    const tenant = result.rows[0]
    req.tenant = {
      id: tenant.id,
      name: tenant.name,
      rateLimitPerMinute: tenant.rate_limit_per_minute,
    }

    next()
  } catch (error) {
    res.status(500).json({ error: 'Auth service unavailable.' })
  }
}
