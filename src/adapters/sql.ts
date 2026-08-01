import type { HttpEntry } from '../logger/types'

export const SQL_COLUMNS =
  'timestamp, level, method, url, status, duration_ms, request, response, error'

export function entryToRow(entry: HttpEntry): unknown[] {
  return [
    new Date(entry.timestamp),
    entry.level,
    entry.method,
    entry.url,
    entry.status ?? null,
    entry.durationMs,
    entry.request ? JSON.stringify(entry.request) : null,
    entry.response ? JSON.stringify(entry.response) : null,
    entry.error ? String(entry.error) : null,
  ]
}

export function mysqlTableDdl(table: string): string {
  return `CREATE TABLE IF NOT EXISTS \`${table}\` (
  \`id\` BIGINT AUTO_INCREMENT PRIMARY KEY,
  \`timestamp\` DATETIME(3) NOT NULL,
  \`level\` VARCHAR(10) NOT NULL,
  \`method\` VARCHAR(10) NOT NULL,
  \`url\` TEXT NOT NULL,
  \`status\` INT NULL,
  \`duration_ms\` INT NOT NULL,
  \`request\` JSON NULL,
  \`response\` JSON NULL,
  \`error\` TEXT NULL,
  \`created_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX \`idx_timestamp\` (\`timestamp\`),
  INDEX \`idx_level\` (\`level\`)
)`
}

export function postgresTableDdl(table: string): string {
  return `CREATE TABLE IF NOT EXISTS "${table}" (
  id BIGSERIAL PRIMARY KEY,
  timestamp TIMESTAMPTZ NOT NULL,
  level VARCHAR(10) NOT NULL,
  method VARCHAR(10) NOT NULL,
  url TEXT NOT NULL,
  status INT NULL,
  duration_ms INT NOT NULL,
  request JSONB NULL,
  response JSONB NULL,
  error TEXT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_${table}_timestamp ON "${table}" (timestamp);
CREATE INDEX IF NOT EXISTS idx_${table}_level ON "${table}" (level)`
}
