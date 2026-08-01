import './demo.css'
import { createRoot } from 'react-dom/client'
import { createRequestLogger } from '../index'
import { RequestLog } from '../react'

const logger = createRequestLogger({
  history: 200,
  includeHeaders: true,
})

const base = 'https://jsonplaceholder.typicode.com'

function App() {
  return (
    <>
      <header className="console__hero">
        <div className="console__top">
          <div>
            <h1>request-logger</h1>
            <p>Ready-to-use React component — the whole panel in one import.</p>
          </div>
        </div>
        <div className="console__actions">
          <button
            type="button"
            onClick={() => void logger.fetch(`${base}/todos/1`)}
          >
            GET /todos/1
          </button>
          <button
            type="button"
            onClick={() =>
              void logger.fetch(`${base}/posts`, {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: 'Bearer secret-token',
                },
                body: JSON.stringify({ title: 'hello world', userId: 1 }),
              })
            }
          >
            POST /posts
          </button>
          <button
            type="button"
            onClick={() =>
              void logger.fetch(`${base}/missing-route`).catch(() => undefined)
            }
          >
            GET /missing (404)
          </button>
          <button
            type="button"
            onClick={() =>
              void logger
                .fetch('https://this-domain-does-not-exist.example/')
                .catch(() => undefined)
            }
          >
            GET /bad-url (network error)
          </button>
        </div>
      </header>
      <RequestLog logger={logger} title="request-logger" />
    </>
  )
}

createRoot(document.getElementById('app')!).render(<App />)
