import { useState } from 'react'
import Dashboard from './pages/Dashboard.js'
import Config from './pages/Config.js'
import Logs from './pages/Logs.js'

type Page = 'dashboard' | 'config' | 'logs'

export default function App(): JSX.Element {
  const [page, setPage] = useState<Page>('dashboard')

  return (
    <div className="app">
      <nav>
        <div className="logo">🌿 token-router</div>
        <div className="nav-links">
          {(['dashboard', 'config', 'logs'] as Page[]).map(p => (
            <button
              key={p}
              className={page === p ? 'active' : ''}
              onClick={() => setPage(p)}
            >
              {p}
            </button>
          ))}
        </div>
      </nav>
      <main>
        {page === 'dashboard' && <Dashboard />}
        {page === 'config' && <Config />}
        {page === 'logs' && <Logs />}
      </main>
    </div>
  )
}
