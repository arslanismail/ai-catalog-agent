import { Mastra } from '@mastra/core'
import { MastraCompositeStore } from '@mastra/core/storage'
import { LibSQLStore } from '@mastra/libsql'
import { DuckDBStore } from '@mastra/duckdb'
import { Observability, MastraStorageExporter } from '@mastra/observability'
import { catalogAgent } from './agents/catalog-agent'

/**
 * The Mastra instance — entry point for `npx mastra dev`.
 * 
 * Now includes:
 * - Storage: LibSQL for general data + DuckDB for observability metrics
 * - Observability: Automatic tracing of every LLM call, tool execution, token usage, cost
 * 
 * After this config, Studio's Traces and Metrics tabs will show:
 * - Every agent interaction as a trace (hierarchical spans)
 * - Token counts (prompt + completion) per LLM call
 * - Estimated cost per call
 * - Tool execution timing
 * - Full request/response payloads
 */
export const mastra = new Mastra({
  agents: { catalogAgent },
  storage: new MastraCompositeStore({
    id: 'composite-storage',
    default: new LibSQLStore({
      id: 'mastra-storage',
      url: 'file:./mastra.db',
    }),
    domains: {
      observability: new DuckDBStore().observability,
    },
  }),
  observability: new Observability({
    configs: {
      default: {
        serviceName: 'smart-catalog-agent',
        exporters: [new MastraStorageExporter()],
      },
    },
  }),
})
