export type LogLevel = 'debug' | 'info' | 'warn' | 'error'

export type ExportFormat = 'csv' | 'xls'

export type HttpEntry = {
  id: string
  timestamp: string
  level: LogLevel
  method: string
  url: string
  status?: number
  statusText?: string
  durationMs: number
  request?: {
    headers?: Record<string, string>
    body?: unknown
  }
  response?: {
    headers?: Record<string, string>
    body?: unknown
  }
  error?: unknown
}

export type BatchTransport = (entries: HttpEntry[]) => Promise<void> | void

export type BatchSinkOptions = {
  transport: BatchTransport
  maxSize?: number
  intervalMs?: number
  retries?: number
  retryDelayMs?: number
  onError?: (error: unknown, entries: HttpEntry[]) => void
}

export type RequestLoggerOptions = {
  enabled?: boolean
  minLevel?: LogLevel
  redact?: string[]
  redactReplacement?: string
  maxBodyLength?: number
  includeHeaders?: boolean
  includeRequest?: boolean
  includeResponseBody?: boolean
  onLog?: (entry: HttpEntry) => void
  history?: number
  batch?: BatchSinkOptions
  now?: () => Date
  id?: () => string
  fetchImpl?: typeof fetch
}

export type GetEntriesOptions = {
  page?: number
  pageSize?: number
}

export type RequestLogger = {
  fetch: typeof fetch
  subscribe: (fn: (entry: HttpEntry) => void) => void
  log: (
    entry: Omit<HttpEntry, 'id' | 'timestamp'> & { id?: string; timestamp?: string },
  ) => HttpEntry
  setEnabled: (enabled: boolean) => void
  getEntries: (options?: GetEntriesOptions) => HttpEntry[]
  getCount: () => number
  clear: () => void
  export: (format: ExportFormat, filename?: string) => void
  flush: () => Promise<void>
}
