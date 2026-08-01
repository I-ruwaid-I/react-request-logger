import type { BatchTransport, HttpEntry } from '../logger'

export type JsonlTransportOptions = {
  write: (lines: string) => Promise<void> | void
  newline?: string
}

export function createJsonlTransport(options: JsonlTransportOptions): BatchTransport {
  const newline = options.newline ?? '\n'

  return async (entries: HttpEntry[]) => {
    const lines = entries.map((entry) => JSON.stringify(entry)).join(newline)
    await options.write(lines)
  }
}
