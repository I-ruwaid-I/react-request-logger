import type { HttpEntry, LogLevel, RequestLogger, RequestLoggerOptions } from './types'
import { downloadEntries } from './export'
import { createBatchSink } from './batch'
import type { BatchSink } from './batch'

const LEVEL_RANK: Record<LogLevel, number> = { debug: 0, info: 1, warn: 2, error: 3 }

const DEFAULT_REDACT = [
  'authorization',
  'cookie',
  'set-cookie',
  'x-api-key',
  'x-auth-token',
  'password',
  'passwd',
  'token',
  'access_token',
  'refresh_token',
  'secret',
  'api-key',
  'apikey',
]

export function createRequestLogger(options: RequestLoggerOptions = {}): RequestLogger {
  const {
    enabled = true,
    minLevel = 'debug',
    redact = DEFAULT_REDACT,
    redactReplacement = '***',
    maxBodyLength = 2000,
    includeHeaders = true,
    includeRequest = true,
    includeResponseBody = true,
    history = 0,
    fetchImpl = globalThis.fetch,
    now = () => new Date(),
    id = () => Math.random().toString(36).slice(2, 10),
  } = options

  let active = enabled
  let subscriber = options.onLog
  const historyBuffer: HttpEntry[] = []
  const sink: BatchSink | undefined = options.batch ? createBatchSink(options.batch) : undefined

  const redactKeys = new Set(redact.map((key) => key.toLowerCase()))

  const mask = (value: unknown): unknown => {
    if (value === null || typeof value !== 'object') return value
    if (Array.isArray(value)) return value.map(mask)
    const out: Record<string, unknown> = {}
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      out[key] = redactKeys.has(key.toLowerCase()) ? redactReplacement : mask(val)
    }
    return out
  }

  const truncate = (value: unknown): unknown => {
    if (typeof value === 'string' && value.length > maxBodyLength) {
      return `${value.slice(0, maxBodyLength)}… (${value.length - maxBodyLength} chars truncated)`
    }
    return value
  }

  const serializeBody = async (body: Body | null | undefined): Promise<unknown> => {
    if (!body) return undefined
    try {
      const text = await body.text()
      if (!text) return undefined
      let value: unknown = text
      try {
        value = JSON.parse(text)
      } catch {
        /* keep raw text */
      }
      return truncate(mask(value))
    } catch {
      return undefined
    }
  }

  const headersToRecord = (headers: Headers): Record<string, string> => {
    const out: Record<string, string> = {}
    headers.forEach((value, key) => {
      out[key] = value
    })
    return mask(out) as Record<string, string>
  }

  const emit = (entry: HttpEntry) => {
    if (history > 0) {
      historyBuffer.push(entry)
      if (historyBuffer.length > history) historyBuffer.splice(0, historyBuffer.length - history)
    }
    if (!active) return
    if (LEVEL_RANK[entry.level] < LEVEL_RANK[minLevel]) return
    subscriber?.(entry)
    sink?.push(entry)
  }

  const makeEntry = (): HttpEntry => ({
    id: id(),
    timestamp: now().toISOString(),
    level: 'info',
    method: 'GET',
    url: '',
    durationMs: 0,
  })

  const fetchWithLog: typeof fetch = async (input, init) => {
    if (!active) return fetchImpl(input, init)

    const started = now()
    const entry = makeEntry()

    entry.url =
      typeof input === 'string' ? input : input instanceof URL ? input.href : input.url

    const method =
      init?.method ??
      (typeof input === 'string' || input instanceof URL ? undefined : input.method) ??
      'GET'
    entry.method = method.toUpperCase()

    try {
      if (includeRequest) {
        if (includeHeaders) {
          entry.request = { headers: headersToRecord(new Headers(init?.headers)) }
        }
        const body = init?.body != null ? initBodyValue(init.body) : undefined
        if (body !== undefined) {
          entry.request = { ...entry.request, body: truncate(mask(body)) }
        }
      }

      const response = await fetchImpl(input, init)

      entry.durationMs = now().getTime() - started.getTime()
      entry.status = response.status
      entry.statusText = response.statusText
      entry.level = response.ok ? 'info' : 'warn'

      if (includeHeaders) {
        entry.response = { headers: headersToRecord(response.headers) }
      }
      if (includeResponseBody) {
        entry.response = { ...entry.response, body: await serializeBody(response.clone()) }
      }

      emit(entry)
      return response
    } catch (error) {
      entry.durationMs = now().getTime() - started.getTime()
      entry.level = 'error'
      entry.error = error
      emit(entry)
      throw error
    }
  }

  const log: RequestLogger['log'] = (partial) => {
    const entry: HttpEntry = {
      id: partial.id ?? id(),
      timestamp: partial.timestamp ?? now().toISOString(),
      level: partial.level,
      method: partial.method,
      url: partial.url,
      durationMs: partial.durationMs,
      status: partial.status,
      statusText: partial.statusText,
      request: partial.request,
      response: partial.response,
      error: partial.error,
    }
    emit(entry)
    return entry
  }

  return {
    fetch: fetchWithLog,
    subscribe: (fn) => {
      subscriber = fn
    },
    log,
    setEnabled: (next) => {
      active = next
    },
    getEntries: (options) => {
      if (!options) return historyBuffer.slice()
      const { page = 1, pageSize = 50 } = options
      const total = historyBuffer.length
      const start = Math.max(0, total - page * pageSize)
      const end = Math.max(0, total - (page - 1) * pageSize)
      return historyBuffer.slice(start, end).reverse()
    },
    getCount: () => historyBuffer.length,
    clear: () => {
      historyBuffer.length = 0
    },
    export: (format, filename) => {
      downloadEntries(historyBuffer, { format, filename })
    },
    flush: () => sink?.flush() ?? Promise.resolve(),
  }
}

function initBodyValue(body: BodyInit): unknown {
  if (typeof body === 'string') return body
  if (body instanceof URLSearchParams) return body.toString()
  return undefined
}
