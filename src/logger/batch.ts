import type { BatchSinkOptions, HttpEntry } from './types'

export type BatchSink = {
  push: (entry: HttpEntry) => void
  flush: () => Promise<void>
  size: () => number
  start: () => void
  stop: () => void
}

const DEFAULT_MAX_SIZE = 100
const DEFAULT_INTERVAL_MS = 5000
const DEFAULT_RETRIES = 3
const DEFAULT_RETRY_DELAY_MS = 1000

export function createBatchSink(options: BatchSinkOptions): BatchSink {
  const {
    transport,
    maxSize = DEFAULT_MAX_SIZE,
    intervalMs = DEFAULT_INTERVAL_MS,
    retries = DEFAULT_RETRIES,
    retryDelayMs = DEFAULT_RETRY_DELAY_MS,
    onError,
  } = options

  let buffer: HttpEntry[] = []
  let flushing = false
  let stopped = false
  let timer: ReturnType<typeof setInterval> | undefined

  const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

  const send = async (batch: HttpEntry[], attempt: number): Promise<void> => {
    try {
      await transport(batch)
    } catch (error) {
      if (attempt < retries) {
        await delay(retryDelayMs * 2 ** attempt)
        return send(batch, attempt + 1)
      }
      onError?.(error, batch)
    }
  }

  const flush = async (): Promise<void> => {
    if (flushing) return
    if (buffer.length === 0) return
    const batch = buffer.splice(0)
    if (batch.length === 0) return
    flushing = true
    try {
      await send(batch, 0)
    } finally {
      flushing = false
    }
  }

  const push = (entry: HttpEntry) => {
    if (stopped) return
    buffer.push(entry)
    if (buffer.length >= maxSize) void flush()
  }

  const start = () => {
    if (timer) return
    timer = setInterval(() => void flush(), intervalMs)
  }

  const stop = () => {
    stopped = true
    if (timer) {
      clearInterval(timer)
      timer = undefined
    }
  }

  start()

  return {
    push,
    flush,
    size: () => buffer.length,
    start,
    stop,
  }
}
