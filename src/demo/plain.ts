import { createRequestLogger } from '../index'
import type { HttpEntry } from '../index'

const app = document.querySelector<HTMLDivElement>('#app')!

app.innerHTML = `
  <h2>request-logger — plain usage</h2>
  <p>No UI shipped with the module. Everything below is produced by reading the history buffer yourself.</p>
  <button id="btn-run" type="button">Run sample requests</button>
  <button id="btn-clear" type="button">Clear</button>
  <pre id="out">No entries yet.</pre>
`

const out = document.querySelector<HTMLPreElement>('#out')!

const logger = createRequestLogger({
  redact: ['authorization', 'x-api-key'],
  maxBodyLength: 300,
  history: 100,
  onLog: dump,
})

const fmt = (value: unknown): string => JSON.stringify(value, null, 2) ?? String(value)

function entryText(entry: HttpEntry, index: number): string {
  const lines = [
    `[${index}] ${entry.level.toUpperCase()} ${entry.method} ${entry.url}`,
    `    status: ${entry.status ?? '—'} (${entry.statusText ?? ''})  duration: ${entry.durationMs}ms`,
    `    time: ${entry.timestamp}`,
  ]
  if (entry.request?.headers) lines.push(`    req headers: ${fmt(entry.request.headers)}`)
  if (entry.request?.body !== undefined) lines.push(`    req body: ${fmt(entry.request.body)}`)
  if (entry.response?.headers) lines.push(`    res headers: ${fmt(entry.response.headers)}`)
  if (entry.response?.body !== undefined) lines.push(`    res body: ${fmt(entry.response.body)}`)
  if (entry.error) lines.push(`    error: ${String(entry.error)}`)
  return lines.join('\n')
}

function dump() {
  const entries = logger.getEntries()
  out.textContent = entries.length
    ? entries.map((entry, i) => entryText(entry, i + 1)).join('\n\n' + '='.repeat(60) + '\n\n')
    : 'No entries yet.'
}

const base = 'https://jsonplaceholder.typicode.com'

document.querySelector('#btn-run')!.addEventListener('click', () => {
  void logger.fetch(`${base}/todos/1`)
  void logger.fetch(`${base}/posts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer secret-token' },
    body: JSON.stringify({ title: 'hello world', userId: 1 }),
  })
  void logger.fetch(`${base}/missing-route`).catch(() => undefined)
  void logger.fetch('https://this-domain-does-not-exist.example/').catch(() => undefined)
})

document.querySelector('#btn-clear')!.addEventListener('click', () => {
  logger.clear()
  dump()
})
