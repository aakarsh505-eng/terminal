import { useState, useEffect } from 'react'

function fmt(v, d=2) {
  if (v == null) return '---'
  return Number(v).toFixed(d)
}

export default function TopBar({ command, setCommand, onSubmit, ticker, quoteData, screen, tabs, onTab, cmdRef }) {
  const [clock, setClock] = useState('')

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

        {/* Command input */}
        <div className="cmd-wrap">
          <span className="cmd-label">CMD&gt;</span>
          <form onSubmit={onSubmit} style={{flex:1}}>
            <input
              ref={cmdRef}
              className="cmd-input"
              value={command}
              onChange={e => setCommand(e.target.value.toUpperCase())}
              placeholder="AAPL DES  |  NVDA DCF  |  F3"
              autoComplete="off"
              spellCheck={false}
            />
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
