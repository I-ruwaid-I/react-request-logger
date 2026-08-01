import type { ExportFormat, HttpEntry } from './types'

export type { ExportFormat } from './types'

export type ExportColumn = {
  key: string
  label: string
}

export type ExportOptions = {
  format: ExportFormat
  filename?: string
}

const DEFAULT_COLUMNS: ExportColumn[] = [
  { key: 'timestamp', label: 'Timestamp' },
  { key: 'level', label: 'Level' },
  { key: 'method', label: 'Method' },
  { key: 'url', label: 'URL' },
  { key: 'status', label: 'Status' },
  { key: 'durationMs', label: 'Duration (ms)' },
  { key: 'request', label: 'Request' },
  { key: 'response', label: 'Response' },
  { key: 'error', label: 'Error' },
]

function getValue(entry: HttpEntry, key: string): unknown {
  switch (key) {
    case 'request':
      return entry.request ? JSON.stringify(entry.request) : ''
    case 'response':
      return entry.response ? JSON.stringify(entry.response) : ''
    default:
      return (entry as Record<string, unknown>)[key] ?? ''
  }
}

function csvEscape(value: unknown): string {
  const s = String(value ?? '')
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`
  return s
}

function toCsv(entries: HttpEntry[]): string {
  const header = DEFAULT_COLUMNS.map((c) => csvEscape(c.label)).join(',')
  const rows = entries.map((entry) =>
    DEFAULT_COLUMNS.map((c) => csvEscape(getValue(entry, c.key))).join(','),
  )
  return [header, ...rows].join('\r\n')
}

function xmlEscape(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

function toXls(entries: HttpEntry[]): string {
  const head = DEFAULT_COLUMNS.map((c) => `<th>${xmlEscape(c.label)}</th>`).join('')
  const rows = entries
    .map(
      (entry) =>
        `<tr>${DEFAULT_COLUMNS.map((c) => `<td>${xmlEscape(getValue(entry, c.key))}</td>`).join('')}</tr>`,
    )
    .join('')
  return `<html xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="UTF-8" /></head><body><table><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table></body></html>`
}

export function exportEntries(entries: HttpEntry[], format: ExportFormat): Blob {
  if (format === 'csv') {
    return new Blob([toCsv(entries)], { type: 'text/csv;charset=utf-8;' })
  }
  return new Blob([toXls(entries)], { type: 'application/vnd.ms-excel;charset=utf-8;' })
}

export function downloadEntries(entries: HttpEntry[], options: ExportOptions): void {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const filename = options.filename ?? `request-log-${stamp}.${options.format}`
  const blob = exportEntries(entries, options.format)
  downloadBlob(blob, filename)
}

function downloadBlob(blob: Blob, filename: string): void {
  if (typeof document === 'undefined') return
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}
