import { useState, useEffect, useRef } from 'react'

function fmt(v, d=2) {
  if (v == null) return '---'
  return Number(v).toFixed(d)
}

export default function TopBar({ command, setCommand, onSubmit, ticker, quoteData, screen, tabs, onTab, cmdRef, onSearchSelect }) {
  const [clock, setClock] = useState('')
  const [suggestions, setSuggestions] = useState([])
  const [showSug, setShowSug]   = useState(false)
  const [activeIdx, setActiveIdx] = useState(-1)
  const blurTimer = useRef(null)

  useEffect(() => {
    const tick = () => {
      const now = new Date()
      const d = now.toUTCString().slice(0,16)
      const t = now.toUTCString().slice(17,25)
      setClock(`${d} ${t} UTC`)
    }
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [])

  // Live autocomplete: fetch security suggestions when typing a single token
  // (a potential ticker/company). Two-token input ("AAPL DES") is a command.
  useEffect(() => {
    const tokens = command.trim().split(/\s+/).filter(Boolean)
    if (tokens.length !== 1 || tokens[0].length < 1 || /^F\d{1,2}$/.test(tokens[0])) {
      setSuggestions([]); setShowSug(false); setActiveIdx(-1)
      return
    }
    const id = setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(tokens[0])}&limit=8`, { cache: 'no-store' })
        .then(r => r.json())
        .then(d => {
          const res = d.results || []
          setSuggestions(res); setShowSug(res.length > 0); setActiveIdx(-1)
        })
        .catch(() => {})
    }, 150)
    return () => clearTimeout(id)
  }, [command])

  const selectSuggestion = (s) => {
    setShowSug(false); setActiveIdx(-1); setSuggestions([])
    setCommand('')
    onSearchSelect(s.symbol)
  }

  const onKeyDown = (e) => {
    if (!showSug || !suggestions.length) return
    if (e.key === 'ArrowDown') { e.preventDefault(); setActiveIdx(i => Math.min(i + 1, suggestions.length - 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActiveIdx(i => Math.max(i - 1, -1)) }
    else if (e.key === 'Escape') { setShowSug(false); setActiveIdx(-1) }
    else if (e.key === 'Enter' && activeIdx >= 0) { e.preventDefault(); selectSuggestion(suggestions[activeIdx]) }
  }

  const chgPos = quoteData && quoteData.change_pct >= 0
  const chgColor = chgPos ? 'var(--green)' : 'var(--red)'
  const chgSign  = chgPos ? '+' : ''

  return (
    <>
      <div className="top-bar">
        <span className="logo">TERMINAL</span>

        {/* Ticker pill */}
        <span className="ticker-pill">{ticker} <span className="dim">US EQUITY</span></span>

        {/* Price & change */}
        <div className="quote-block">
          <span className="quote-name">{quoteData?.name || ticker}</span>
          <div style={{display:'flex', alignItems:'baseline', gap:6}}>
            <span className="quote-price">{quoteData ? `$${fmt(quoteData.last)}` : '---'}</span>
            <span className="quote-chg" style={{color: chgColor}}>
              {quoteData ? `${chgSign}${fmt(quoteData.change)} (${chgSign}${fmt(quoteData.change_pct)}%)` : ''}
            </span>
          </div>
        </div>

        {/* Command input + autocomplete */}
        <div className="cmd-wrap">
          <span className="cmd-label">CMD&gt;</span>
          <form onSubmit={onSubmit} style={{flex:1, position:'relative'}} autoComplete="off">
            <input
              ref={cmdRef}
              className="cmd-input"
              value={command}
              onChange={e => setCommand(e.target.value.toUpperCase())}
              onKeyDown={onKeyDown}
              onFocus={() => { if (suggestions.length) setShowSug(true) }}
              onBlur={() => { blurTimer.current = setTimeout(() => setShowSug(false), 150) }}
              placeholder="Search or command — AAPL · apple · NVDA DCF · F3"
              autoComplete="off"
              spellCheck={false}
            />
            {showSug && suggestions.length > 0 && (
              <div className="cmd-dropdown"
                   onMouseDown={() => { if (blurTimer.current) clearTimeout(blurTimer.current) }}>
                <div className="cmd-dropdown-head">SECURITIES — ↑↓ to navigate, ↵ to open</div>
                {suggestions.map((s, i) => (
                  <div
                    key={s.symbol}
                    className={`cmd-sug${i === activeIdx ? ' active' : ''}`}
                    onMouseEnter={() => setActiveIdx(i)}
                    onClick={() => selectSuggestion(s)}
                  >
                    <span className="cmd-sug-sym">{s.symbol}</span>
                    <span className="cmd-sug-name">{s.name}</span>
                    <span className="cmd-sug-ex">{s.class === 'crypto' ? 'CRYPTO' : s.exchange}</span>
                  </div>
                ))}
              </div>
            )}
          </form>
        </div>

        <span className="clock">{clock}</span>
      </div>

      {/* Function key strip */}
      <div className="fn-strip">
        {tabs.map(tab => (
          <div
            key={tab.f}
            className={`fn-tab${screen === tab.f ? ' active' : ''}`}
            onClick={() => onTab(tab.f)}
            title={`F${tab.f}`}
          >
            <span className="fkey">F{tab.f}</span>
            <span>{tab.label}</span>
          </div>
        ))}
      </div>
    </>
  )
}
