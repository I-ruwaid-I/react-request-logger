import { useEffect, useMemo, useReducer, useState } from 'react'
import { downloadEntries } from '../index'
import type { HttpEntry, LogLevel, RequestLogger } from '../index'
import './request-log.css'

export type RequestLogProps = {
  logger: RequestLogger
  title?: string
  pageSize?: number
  label?: string
  defaultTheme?: 'dark' | 'light'
  enableThemeToggle?: boolean
  colors?: Record<string, string>
  className?: string
}

const esc = (value: unknown): string =>
  String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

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

const VIEW_LABELS: Record<string, string> = {
  card: 'View: Card',
  table: 'View: Table',
}

const FILTER_OPTIONS: Array<{ value: LogLevel | 'all'; label: string }> = [
  { value: 'all', label: 'All levels' },
  { value: 'debug', label: 'Debug' },
  { value: 'info', label: 'Info' },
  { value: 'warn', label: 'Warn' },
  { value: 'error', label: 'Error' },
]

const SORT_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'duration', label: 'Duration' },
  { value: 'status', label: 'Status' },
]

const VIEW_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'card', label: 'Card' },
  { value: 'table', label: 'Table' },
]

type OpenMenu = 'filter' | 'sort' | 'view' | 'export' | null

export function RequestLog({
  logger,
  title,
  pageSize = 10,
  label = 'entries',
  defaultTheme = 'dark',
  enableThemeToggle = true,
  colors,
  className,
}: RequestLogProps) {
  const [, force] = useReducer((x: number) => x + 1, 0)
  const [theme, setTheme] = useState<'dark' | 'light'>(defaultTheme)
  const [filterLevel, setFilterLevel] = useState<LogLevel | 'all'>('all')
  const [sortBy, setSortBy] = useState('newest')
  const [viewMode, setViewMode] = useState('card')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<HttpEntry | null>(null)
  const [openMenu, setOpenMenu] = useState<OpenMenu>(null)

  useEffect(() => {
    logger.subscribe(() => force())
  }, [logger])

  useEffect(() => {
    if (!openMenu) return
    const onDocClick = (event: MouseEvent) => {
      if (!(event.target as HTMLElement).closest('[data-rql-menu]')) setOpenMenu(null)
    }
    document.addEventListener('click', onDocClick)
    return () => document.removeEventListener('click', onDocClick)
  }, [openMenu])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSelected(null)
        setOpenMenu(null)
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  const visible = useMemo(() => {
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
  }, [logger, filterLevel, fromDate, toDate, sortBy, page])

  const total = visible.length
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const safePage = Math.min(page, totalPages)
  const entries = visible.slice((safePage - 1) * pageSize, safePage * pageSize)

  const hasActiveFilters =
    filterLevel !== 'all' ||
    sortBy !== 'newest' ||
    viewMode !== 'card' ||
    fromDate !== '' ||
    toDate !== ''

  const resetFilters = () => {
    setFilterLevel('all')
    setSortBy('newest')
    setViewMode('card')
    setFromDate('')
    setToDate('')
    setPage(1)
  }

  const toggleMenu = (menu: OpenMenu) => setOpenMenu((current) => (current === menu ? null : menu))

  const exportEntries = (format: 'csv' | 'xls') => {
    downloadEntries(visible, { format })
    setOpenMenu(null)
  }

  const menuOption = (current: string, value: string, onSelect: () => void) => {
    const option = (
      <button
        type="button"
        aria-current={current === value ? 'true' : undefined}
        onClick={() => {
          onSelect()
          setOpenMenu(null)
        }}
      >
        {value}
      </button>
    )
    return option
  }

  const rootStyle = colors as React.CSSProperties | undefined

  return (
    <div
      className={`rql-root ${className ?? ''}`}
      data-theme={theme}
      style={rootStyle}
    >
      <div className="console__panel-head">
        {title ? <span className="console__title">{title}</span> : <span />}
        <div className="console__panel-actions">
          {enableThemeToggle && (
            <button
              type="button"
              className="console__select-btn"
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            >
              {theme === 'dark' ? 'Light mode' : 'Dark mode'}
            </button>
          )}
          <div className="console__dropdown" data-rql-menu>
            <button
              type="button"
              className="console__select-btn"
              aria-expanded={openMenu === 'view'}
              onClick={() => toggleMenu('view')}
            >
              {VIEW_LABELS[viewMode]}
            </button>
            <div className="console__menu" hidden={openMenu !== 'view'}>
              {VIEW_OPTIONS.map((option) =>
                menuOption(viewMode, option.label, () => {
                  setViewMode(option.value)
                  setPage(1)
                }),
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="console__controls">
        <div className="console__toolbar">
          <div className="console__toolbar-left">
            <div className="console__dropdown" data-rql-menu>
              <button
                type="button"
                className="console__select-btn"
                aria-expanded={openMenu === 'filter'}
                onClick={() => toggleMenu('filter')}
              >
                {FILTER_LABELS[filterLevel]}
              </button>
              <div className="console__menu" hidden={openMenu !== 'filter'}>
                {FILTER_OPTIONS.map((option) =>
                  menuOption(filterLevel, option.label, () => {
                    setFilterLevel(option.value)
                    setPage(1)
                  }),
                )}
              </div>
            </div>
            <div className="console__dropdown" data-rql-menu>
              <button
                type="button"
                className="console__select-btn"
                aria-expanded={openMenu === 'sort'}
                onClick={() => toggleMenu('sort')}
              >
                {SORT_LABELS[sortBy]}
              </button>
              <div className="console__menu" hidden={openMenu !== 'sort'}>
                {SORT_OPTIONS.map((option) =>
                  menuOption(sortBy, option.label, () => {
                    setSortBy(option.value)
                    setPage(1)
                  }),
                )}
              </div>
            </div>
            <label className="console__control">
              <span>Range</span>
              <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
              <span className="console__dash">–</span>
              <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
            </label>
          </div>
          <div className="console__toolbar-right">
            {hasActiveFilters && (
              <button type="button" className="console__clear" onClick={resetFilters}>
                Clear
              </button>
            )}
            <div className="console__dropdown" data-rql-menu>
              <button
                type="button"
                className="console__export-btn"
                aria-expanded={openMenu === 'export'}
                onClick={() => toggleMenu('export')}
              >
                Export
              </button>
              <div className="console__menu" hidden={openMenu !== 'export'}>
                <button type="button" onClick={() => exportEntries('csv')}>
                  CSV
                </button>
                <button type="button" onClick={() => exportEntries('xls')}>
                  Excel
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <section className="console__panel">
        {viewMode === 'table' ? (
          <div className="console__logs console__logs--table">
            <table className="console__table">
              <thead>
                <tr>
                  <th>Level</th>
                  <th>Method</th>
                  <th>URL</th>
                  <th>Status</th>
                  <th>Time</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((entry) => (
                  <tr key={entry.id} className={`console__table-row console__table-row--${entry.level}`}>
                    <td>
                      <span className={`console__level console__level--${entry.level}`}>{entry.level}</span>
                    </td>
                    <td>
                      <span className="console__method">{entry.method}</span>
                    </td>
                    <td className="console__table-url">{entry.url}</td>
                    <td className="console__table-status">{entry.status ?? '—'}</td>
                    <td className="console__table-time">{entry.durationMs}ms</td>
                    <td className="console__table-actions">
                      <button type="button" className="console__view-btn" onClick={() => setSelected(entry)}>
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <ol className="console__logs">
            {entries.map((entry) => (
              <li key={entry.id} className={`console__row console__row--${entry.level}`}>
                <div className="console__line">
                  <span className={`console__level console__level--${entry.level}`}>{entry.level}</span>
                  <span className="console__method">{entry.method}</span>
                  <code className="console__url">{esc(entry.url)}</code>
                  <span className="console__status">{entry.status ?? '—'}</span>
                  <span className="console__time">{entry.durationMs}ms</span>
                </div>
                {entry.request?.body !== undefined && (
                  <pre className="console__body">req {esc(JSON.stringify(entry.request.body, null, 2))}</pre>
                )}
                {entry.response?.body !== undefined && (
                  <pre className="console__body">res {esc(JSON.stringify(entry.response.body, null, 2))}</pre>
                )}
                {entry.error ? <pre className="console__body">err {esc(String(entry.error))}</pre> : null}
              </li>
            ))}
          </ol>
        )}
        {total === 0 && (
          <div className="console__empty">
            <p>No logs here yet.</p>
            <p>Requests logged through this logger will appear here.</p>
          </div>
        )}
        {total > 0 && (
          <div className="console__pager">
            <button type="button" disabled={safePage <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
              Prev
            </button>
            <span className="console__pager-label">
              {entries.length} of {total} {label}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
            </button>
          </div>
        )}
      </section>

      {selected && (
        <div className="console__modal" onClick={(e) => e.target === e.currentTarget && setSelected(null)}>
          <div className="console__modal-card" role="dialog" aria-modal="true">
            <div className="console__modal-head">
              <h2>
                {selected.method} {selected.url}
              </h2>
              <button type="button" className="console__modal-close" onClick={() => setSelected(null)}>
                Close
              </button>
            </div>
            <div className="console__modal-meta">
              <span className={`console__level console__level--${selected.level}`}>{selected.level}</span>
              <span>Status: {selected.status ?? '—'}</span>
              <span>Duration: {selected.durationMs}ms</span>
              <span>{selected.timestamp}</span>
            </div>
            {detailSection('Request', selected.request)}
            {detailSection('Response', selected.response)}
            {selected.error ? (
              <>
                <h3>Error</h3>
                <pre className="console__modal-pre">{esc(String(selected.error))}</pre>
              </>
            ) : null}
          </div>
        </div>
      )}
    </div>
  )
}

function detailSection(
  title: string,
  data?: { headers?: Record<string, string>; body?: unknown },
) {
  if (!data) return null
  const parts: string[] = []
  if (data.headers && Object.keys(data.headers).length > 0) {
    parts.push(`Headers\n${esc(JSON.stringify(data.headers, null, 2))}`)
  }
  if (data.body !== undefined) {
    parts.push(`Body\n${esc(JSON.stringify(data.body, null, 2))}`)
  }
  if (parts.length === 0) return null
  return (
    <>
      <h3>{title}</h3>
      <pre className="console__modal-pre">{parts.join('\n\n')}</pre>
    </>
  )
}
