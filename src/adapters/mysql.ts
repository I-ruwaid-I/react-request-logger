import type { BatchTransport, HttpEntry } from '../logger'
import { entryToRow, mysqlTableDdl, SQL_COLUMNS } from './sql'

export type MysqlLike = {
  query: (sql: string, params?: unknown[]) => Promise<unknown>
}

export type MysqlTransportOptions = {
  table?: string
  createTable?: boolean
  chunkSize?: number
}

export function createMysqlTransport(
  client: MysqlLike,
  options: MysqlTransportOptions = {},
): BatchTransport {
  const table = options.table ?? 'api_logs'
  const createTable = options.createTable ?? true
  const chunkSize = options.chunkSize ?? 500

  let ensured = !createTable

  return async (entries: HttpEntry[]) => {
    if (!ensured) {
      await client.query(mysqlTableDdl(table))
      ensured = true
    }
    const rows = entries.map(entryToRow)
    for (let i = 0; i < rows.length; i += chunkSize) {
      const chunk = rows.slice(i, i + chunkSize)
      await client.query(
        `INSERT INTO \`${table}\` (${SQL_COLUMNS}) VALUES ?`,
        [chunk],
      )
    }
  }
}
