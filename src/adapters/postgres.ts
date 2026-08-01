import type { BatchTransport, HttpEntry } from '../logger'
import { entryToRow, postgresTableDdl, SQL_COLUMNS } from './sql'

export type PostgresLike = {
  query: (sql: string, params?: unknown[]) => Promise<unknown>
}

export type PostgresTransportOptions = {
  table?: string
  createTable?: boolean
  chunkSize?: number
}

export function createPostgresTransport(
  client: PostgresLike,
  options: PostgresTransportOptions = {},
): BatchTransport {
  const table = options.table ?? 'api_logs'
  const createTable = options.createTable ?? true
  const chunkSize = options.chunkSize ?? 500

  let ensured = !createTable

  const insertChunk = async (rows: unknown[][]) => {
    const placeholders: string[] = []
    const values: unknown[] = []
    let index = 1
    for (const row of rows) {
      const cols = row.map(() => `$${index++}`).join(', ')
      placeholders.push(`(${cols})`)
      values.push(...row)
    }
    await client.query(
      `INSERT INTO "${table}" (${SQL_COLUMNS}) VALUES ${placeholders.join(', ')}`,
      values,
    )
  }

  return async (entries: HttpEntry[]) => {
    if (!ensured) {
      await client.query(postgresTableDdl(table))
      ensured = true
    }
    const rows = entries.map(entryToRow)
    for (let i = 0; i < rows.length; i += chunkSize) {
      await insertChunk(rows.slice(i, i + chunkSize))
    }
  }
}
