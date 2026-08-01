import './demo.css'
import { createRequestLogger, downloadEntries } from '../index'
import type { HttpEntry, LogLevel } from '../index'

const app = document.querySelector<HTMLDivElement>('#app')!

app.innerHTML = `
  <header class="console__hero">
    <div class="console__top">
      <div>
        <h1>request-logger</h1>
        <p>Watch every fetch being logged — method, url, status, request/response bodies and duration.</p>
      </div>
      <button id="btn-theme" class="console__theme" type="button" aria-pressed="false">Light mode</button>
    </div>
    <div class="console__actions">
      <button id="btn-get" type="button">GET /todos/1</button>
      <button id="btn-post" type="button">POST /posts</button>
      <button id="btn-404" type="button">GET /missing (404)</button>
      <button id="btn-error" type="button">GET /bad-url (network error)</button>
    </div>
  </header>
  <div class="console__panel-head">
    <div class="console__dropdown">
      <button id="btn-view" class="console__select-btn" type="button" aria-expanded="false">View: Card</button>
      <div id="view-menu" class="console__menu" hidden>
        <button type="button" data-view="card" aria-current="true">Card</button>
        <button type="button" data-view="table">Table</button>
      </div>
    </div>
  </div>
  <div class="console__controls">
    <div class="console__toolbar">
      <div class="console__toolbar-left">
        <div class="console__dropdown">
          <button id="btn-filter" class="console__select-btn" type="button" aria-expanded="false">Filter: All levels</button>
          <div id="filter-menu" class="console__menu" hidden>
            <button type="button" data-filter="all" aria-current="true">All levels</button>
            <button type="button" data-filter="debug">Debug</button>
            <button type="button" data-filter="info">Info</button>
            <button type="button" data-filter="warn">Warn</button>
            <button type="button" data-filter="error">Error</button>
          </div>
        </div>
        <div class="console__dropdown">
          <button id="btn-sort" class="console__select-btn" type="button" aria-expanded="false">Sort: Newest first</button>
          <div id="sort-menu" class="console__menu" hidden>
            <button type="button" data-sort="newest" aria-current="true">Newest first</button>
            <button type="button" data-sort="oldest">Oldest first</button>
            <button type="button" data-sort="duration">Duration</button>
            <button type="button" data-sort="status">Status</button>
          </div>
        </div>
        <label class="console__control">
          <span>Range</span>
          <input type="date" id="filter-from" />
          <span class="console__dash">–</span>
          <input type="date" id="filter-to" />
        </label>
      </div>
      <div class="console__toolbar-right">
        <button id="btn-clear" class="console__clear" type="button" hidden>Clear</button>
        <div class="console__dropdown">
          <button id="btn-export" class="console__export-btn" type="button" aria-expanded="false">Export</button>
          <div id="export-menu" class="console__menu" hidden>
            <button id="btn-csv" type="button">CSV</button>
            <button id="btn-xls" type="button">Excel</button>
          </div>
        </div>
      </div>
    </div>
  </div>
  <section class="console__panel">
    <ol id="logs" class="console__logs" aria-live="polite"></ol>
    <div id="empty-state" class="console__empty" hidden>
      <p>No logs here yet.</p>
      <p>Hit one of the request buttons above to see entries stream in.</p>
    </div>
    <div id="pager" class="console__pager" hidden>
      <button id="btn-prev" type="button" disabled>Prev</button>
      <span id="pager-label" class="console__pager-label">0 of 0</span>
      <button id="btn-next" type="button" disabled>Next</button>
    </div>
  </section>
`

const root = document.documentElement
const themeBtn = document.querySelector<HTMLButtonElement>('#btn-theme')!

function applyTheme(theme: 'dark' | 'light') {
  root.dataset.theme = theme
  themeBtn.textContent = theme === 'dark' ? 'Light mode' : 'Dark mode'
  themeBtn.setAttribute('aria-pressed', String(theme === 'light'))
  localStorage.setItem('request-logger-theme', theme)
}

const savedTheme = (localStorage.getItem('request-logger-theme') as 'dark' | 'light' | null) ?? 'dark'
applyTheme(savedTheme)

themeBtn.addEventListener('click', () => {
  applyTheme(root.dataset.theme === 'light' ? 'dark' : 'light')
})

const logsEl = document.querySelector<HTMLOListElement>('#logs')!
const emptyState = document.querySelector<HTMLDivElement>('#empty-state')!
const pagerEl = document.querySelector<HTMLDivElement>('#pager')!
const prevBtn = document.querySelector<HTMLButtonElement>('#btn-prev')!
const nextBtn = document.querySelector<HTMLButtonElement>('#btn-next')!
const pagerLabel = document.querySelector<HTMLSpanElement>('#pager-label')!

const filterBtn = document.querySelector<HTMLButtonElement>('#btn-filter')!
const filterMenu = document.querySelector<HTMLDivElement>('#filter-menu')!
const sortBtn = document.querySelector<HTMLButtonElement>('#btn-sort')!
const sortMenu = document.querySelector<HTMLDivElement>('#sort-menu')!
const viewBtn = document.querySelector<HTMLButtonElement>('#btn-view')!
const viewMenu = document.querySelector<HTMLDivElement>('#view-menu')!
const fromInput = document.querySelector<HTMLInputElement>('#filter-from')!
const toInput = document.querySelector<HTMLInputElement>('#filter-to')!
const clearBtn = document.querySelector<HTMLButtonElement>('#btn-clear')!
const exportBtn = document.querySelector<HTMLButtonElement>('#btn-export')!
const exportMenu = document.querySelector<HTMLDivElement>('#export-menu')!

const PAGE_SIZE = 10
const PAGER_LABEL = 'entries'
let currentPage = 1
let filterLevel: LogLevel | 'all' = 'all'
let sortBy: 'newest' | 'oldest' | 'duration' | 'status' = 'newest'
let viewMode: 'card' | 'table' = 'card'
let fromDate = ''
let toDate = ''

const logger = createRequestLogger({
  redact: ['authorization', 'x-api-key'],
  maxBodyLength: 300,
  history: 100,
  onLog: refresh,
})

const esc = (value: unknown): string =>
  String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

function getVisibleEntries(): HttpEntry[] {
  let entries = logger.getEntries()
  if (filterLevel !== 'all') {
    entries = entries.filter((entry) => entry.level === filterLevel)
  }
  if (fromDate) {
    const from = new Date(`${fromDate}T00:00:00`).getTime()
    entries = entries.filter((entry) => new Date(entry.timestamp).getTime() >= from)
  }
  if (toDate) {
    const to = new Date(`${toDate}T23:59:59.999`).getTime()
    entries = entries.filter((entry) => new Date(entry.timestamp).getTime() <= to)
  }
  switch (sortBy) {
    case 'oldest':
      break
    case 'duration':
      entries = [...entries].sort((a, b) => b.durationMs - a.durationMs)
      break
    case 'status':
      entries = [...entries].sort((a, b) => (b.status ?? -1) - (a.status ?? -1))
      break
    default:
      entries = [...entries].reverse()
  }
  return entries
}

function row(entry: HttpEntry): HTMLLIElement {
  const li = document.createElement('li')
  li.className = `console__row console__row--${entry.level}`
  li.innerHTML = `
    <div class="console__line">
      <span class="console__level console__level--${entry.level}">${entry.level}</span>
      <span class="console__method">${esc(entry.method)}</span>
      <code class="console__url">${esc(entry.url)}</code>
      <span class="console__status">${entry.status ?? '—'}</span>
      <span class="console__time">${entry.durationMs}ms</span>
    </div>
    ${entry.request?.body !== undefined ? `<pre class="console__body">req ${esc(JSON.stringify(entry.request.body, null, 2))}</pre>` : ''}
    ${entry.response?.body !== undefined ? `<pre class="console__body">res ${esc(JSON.stringify(entry.response.body, null, 2))}</pre>` : ''}
    ${entry.error ? `<pre class="console__body">err ${esc(String(entry.error))}</pre>` : ''}
  `
  return li
}

function tableRow(entry: HttpEntry): string {
  return `<tr class="console__table-row console__table-row--${entry.level}">
    <td><span class="console__level console__level--${entry.level}">${entry.level}</span></td>
    <td><span class="console__method">${esc(entry.method)}</span></td>
    <td class="console__table-url">${esc(entry.url)}</td>
    <td class="console__table-status">${entry.status ?? '—'}</td>
    <td class="console__table-time">${entry.durationMs}ms</td>
    <td class="console__table-actions">
      <button type="button" class="console__view-btn" data-id="${esc(entry.id)}">View</button>
    </td>
  </tr>`
}

function detailSection(title: string, data?: { headers?: Record<string, string>; body?: unknown }): string {
  if (!data) return ''
  const parts: string[] = []
  if (data.headers && Object.keys(data.headers).length > 0) {
    parts.push(`Headers\n${esc(JSON.stringify(data.headers, null, 2))}`)
  }
  if (data.body !== undefined) {
    parts.push(`Body\n${esc(JSON.stringify(data.body, null, 2))}`)
  }
  if (parts.length === 0) return ''
  return `<h3>${title}</h3><pre class="console__modal-pre">${parts.join('\n\n')}</pre>`
}

function openDetail(entry: HttpEntry) {
  const overlay = document.createElement('div')
  overlay.className = 'console__modal'
  overlay.innerHTML = `
    <div class="console__modal-card" role="dialog" aria-modal="true">
      <div class="console__modal-head">
        <h2>${esc(entry.method)} ${esc(entry.url)}</h2>
        <button type="button" class="console__modal-close">Close</button>
      </div>
      <div class="console__modal-meta">
        <span class="console__level console__level--${entry.level}">${entry.level}</span>
        <span>Status: ${entry.status ?? '—'}</span>
        <span>Duration: ${entry.durationMs}ms</span>
        <span>${esc(entry.timestamp)}</span>
      </div>
      ${detailSection('Request', entry.request)}
      ${detailSection('Response', entry.response)}
      ${entry.error ? `<h3>Error</h3><pre class="console__modal-pre">${esc(String(entry.error))}</pre>` : ''}
    </div>
  `
  document.body.appendChild(overlay)

  const close = () => {
    overlay.remove()
    document.removeEventListener('keydown', onKey)
  }
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') close()
  }
  overlay.querySelector('.console__modal-close')!.addEventListener('click', close)
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) close()
  })
  document.addEventListener('keydown', onKey)
}

function refresh() {
  const visible = getVisibleEntries()
  const total = visible.length
  emptyState.hidden = total > 0
  pagerEl.hidden = total === 0
  clearBtn.hidden = !hasActiveFilters()
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  if (currentPage > totalPages) currentPage = totalPages
  const entries = visible.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
  logsEl.innerHTML = ''
  if (total === 0) return
  if (viewMode === 'table') {
    logsEl.classList.add('console__logs--table')
    const table = document.createElement('table')
    table.className = 'console__table'
    table.innerHTML = `
      <thead><tr>
        <th>Level</th><th>Method</th><th>URL</th><th>Status</th><th>Time</th><th>Actions</th>
      </tr></thead>
      <tbody>${entries.map(tableRow).join('')}</tbody>
    `
    logsEl.appendChild(table)
  } else {
    logsEl.classList.remove('console__logs--table')
    for (const entry of entries) logsEl.appendChild(row(entry))
  }
  pagerLabel.textContent = `${entries.length} of ${total} ${PAGER_LABEL}`
  prevBtn.disabled = currentPage <= 1
  nextBtn.disabled = currentPage >= totalPages
}

function closeMenu() {
  for (const { btn, menu } of dropdowns) {
    menu.hidden = true
    btn.setAttribute('aria-expanded', 'false')
  }
}

const base = 'https://jsonplaceholder.typicode.com'

document.querySelector('#btn-get')!.addEventListener('click', () => {
  void logger.fetch(`${base}/todos/1`)
})
document.querySelector('#btn-post')!.addEventListener('click', () => {
  void logger.fetch(`${base}/posts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer secret-token' },
    body: JSON.stringify({ title: 'hello world', userId: 1 }),
  })
})
document.querySelector('#btn-404')!.addEventListener('click', () => {
  void logger.fetch(`${base}/missing-route`).catch(() => undefined)
})
document.querySelector('#btn-error')!.addEventListener('click', () => {
  void logger.fetch('https://this-domain-does-not-exist.example/').catch(() => undefined)
})

const FILTER_LABELS: Record<string, string> = {
  all: 'Filter: All levels',
  debug: 'Filter: Debug',
  info: 'Filter: Info',
  warn: 'Filter: Warn',
  error: 'Filter: Error',
}

const SORT_LABELS: Record<string, string> = {
  newest: 'Sort: Newest first',
  oldest: 'Sort: Oldest first',
  duration: 'Sort: Duration',
  status: 'Sort: Status',
}

function hasActiveFilters(): boolean {
  return (
    filterLevel !== 'all' ||
    sortBy !== 'newest' ||
    viewMode !== 'card' ||
    fromDate !== '' ||
    toDate !== ''
  )
}

function setActive(menu: HTMLElement, active: HTMLButtonElement) {
  menu.querySelectorAll<HTMLButtonElement>('button').forEach((btn) => {
    if (btn === active) btn.setAttribute('aria-current', 'true')
    else btn.removeAttribute('aria-current')
  })
}

filterMenu.querySelectorAll<HTMLButtonElement>('button').forEach((btn) => {
  btn.addEventListener('click', () => {
    const value = btn.dataset.filter!
    filterLevel = value as LogLevel | 'all'
    filterBtn.textContent = FILTER_LABELS[value]
    setActive(filterMenu, btn)
    closeMenu()
    currentPage = 1
    refresh()
  })
})

sortMenu.querySelectorAll<HTMLButtonElement>('button').forEach((btn) => {
  btn.addEventListener('click', () => {
    const value = btn.dataset.sort!
    sortBy = value as 'newest' | 'oldest' | 'duration' | 'status'
    sortBtn.textContent = SORT_LABELS[value]
    setActive(sortMenu, btn)
    closeMenu()
    currentPage = 1
    refresh()
  })
})

const VIEW_LABELS: Record<string, string> = {
  card: 'View: Card',
  table: 'View: Table',
}

viewMenu.querySelectorAll<HTMLButtonElement>('button').forEach((btn) => {
  btn.addEventListener('click', () => {
    const value = btn.dataset.view!
    viewMode = value as 'card' | 'table'
    viewBtn.textContent = VIEW_LABELS[value]
    setActive(viewMenu, btn)
    closeMenu()
    currentPage = 1
    refresh()
  })
})

fromInput.addEventListener('change', () => {
  fromDate = fromInput.value
  currentPage = 1
  refresh()
})

toInput.addEventListener('change', () => {
  toDate = toInput.value
  currentPage = 1
  refresh()
})

const dropdowns: Array<{ btn: HTMLButtonElement; menu: HTMLDivElement }> = [
  { btn: filterBtn, menu: filterMenu },
  { btn: sortBtn, menu: sortMenu },
  { btn: viewBtn, menu: viewMenu },
  { btn: exportBtn, menu: exportMenu },
]

for (const { btn, menu } of dropdowns) {
  btn.addEventListener('click', () => {
    const open = menu.hidden
    closeMenu()
    menu.hidden = !open
    btn.setAttribute('aria-expanded', String(!open))
  })
}

document.addEventListener('click', (event) => {
  const target = event.target as Node
  for (const { btn, menu } of dropdowns) {
    if (!menu.contains(target) && !btn.contains(target)) {
      menu.hidden = true
      btn.setAttribute('aria-expanded', 'false')
    }
  }
})

document.querySelector('#btn-csv')!.addEventListener('click', () => {
  downloadEntries(getVisibleEntries(), { format: 'csv' })
  closeMenu()
})
document.querySelector('#btn-xls')!.addEventListener('click', () => {
  downloadEntries(getVisibleEntries(), { format: 'xls' })
  closeMenu()
})

// Override the palette in code. Keys are CSS variables; any unlisted color
// falls back to the defaults in demo.css.
const COLORS: Record<string, string> = {
  '--accent': '#7c6cf6',
  '--accent-2': '#22d3ee',
  '--method': '#a78bfa',
  '--success': '#10b981',
  '--warn': '#d97706',
  '--error': '#dc2626',
  '--debug': '#94a3b8',
  '--info': '#3b82f6',
}

for (const [key, value] of Object.entries(COLORS)) {
  root.style.setProperty(key, value)
}

prevBtn.addEventListener('click', () => {
  if (currentPage > 1) {
    currentPage -= 1
    refresh()
  }
})
nextBtn.addEventListener('click', () => {
  const totalPages = Math.max(1, Math.ceil(getVisibleEntries().length / PAGE_SIZE))
  if (currentPage < totalPages) {
    currentPage += 1
    refresh()
  }
})
document.querySelector('#btn-clear')!.addEventListener('click', () => {
  filterLevel = 'all'
  sortBy = 'newest'
  viewMode = 'card'
  fromDate = ''
  toDate = ''
  fromInput.value = ''
  toInput.value = ''
  filterBtn.textContent = FILTER_LABELS.all
  sortBtn.textContent = SORT_LABELS.newest
  viewBtn.textContent = VIEW_LABELS.card
  setActive(filterMenu, filterMenu.querySelector<HTMLButtonElement>('button[data-filter="all"]')!)
  setActive(sortMenu, sortMenu.querySelector<HTMLButtonElement>('button[data-sort="newest"]')!)
  setActive(viewMenu, viewMenu.querySelector<HTMLButtonElement>('button[data-view="card"]')!)
  currentPage = 1
  refresh()
})

logsEl.addEventListener('click', (event) => {
  const target = (event.target as HTMLElement).closest<HTMLButtonElement>('.console__view-btn')
  if (!target) return
  const entry = logger.getEntries().find((item) => item.id === target.dataset.id)
  if (entry) openDetail(entry)
})

refresh()
