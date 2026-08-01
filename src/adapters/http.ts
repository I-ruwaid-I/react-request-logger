import type { BatchTransport, HttpEntry } from '../logger'

export type HttpTransportOptions = {
  url: string
  headers?: Record<string, string>
  fetchImpl?: typeof fetch
  transform?: (entries: HttpEntry[]) => unknown
}

export function createHttpTransport(
  options: HttpTransportOptions,
): BatchTransport {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch
  const transform = options.transform ?? ((entries: HttpEntry[]) => entries)

  return async (entries: HttpEntry[]) => {
    const response = await fetchImpl(options.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...options.headers,
      },
      body: JSON.stringify(transform(entries)),
    })
    if (!response.ok) {
      throw new Error(`http transport ${response.status}: ${await response.text()}`)
    }
  }
}
