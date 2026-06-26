import { useState, useEffect } from 'react'

const CHECKS = ['QUOTE', 'DESCRIPTION', 'PRICE HISTORY', 'FINANCIALS', 'NEWS']

export default function RefreshScreen({ ticker, setDataTime }) {
  const [status, setStatus] = useState({})
  const [done,   setDone]   = useState(false)
  const [ts,     setTs]     = useState(null)

  useEffect(() => {
    setStatus({}); setDone(false); setTs(null)

    async function runAll() {
      const endpoints = [
        ['QUOTE',         `/api/quote/${ticker}`],
        ['DESCRIPTION',   `/api/description/${ticker}`],
        ['PRICE HISTORY', `/api/price-history/${ticker}?period=1M`],
        ['FINANCIALS',    `/api/financials/${ticker}`],
        ['NEWS',          `/api/news/${ticker}`],
      ]
      for (const [label, url] of endpoints) {
        setStatus(s => ({...s, [label]: 'LOADING'}))
        try {
          await fetch(url)
          await new Promise(r => setTimeout(r, 300))
          setStatus(s => ({...s, [label]: 'OK'}))
        } catch {
          setStatus(s => ({...s, [label]: 'ERROR'}))
        }
      }
      const now = new Date()
      setTs(now)
      setDataTime(now)
      setDone(true)
    }

    runAll()
  }, [ticker])

  const color = s => s === 'OK' ? 'var(--green)' : s === 'ERROR' ? 'var(--red)' : 'var(--amber)'
  const icon  = s => s === 'OK' ? '✓' : s === 'ERROR' ? '✗' : '…'

  return (
    <div>
      <div className="ticker-header">
        <div>
          <div className="th-name">{ticker} — DATA REFRESH</div>
          <div className="th-sym">RSCH — PULL LATEST DATA FROM ALL SOURCES</div>
        </div>
      </div>

      <div className="sec-head">REFRESH STATUS</div>
      <div style={{fontFamily:'Courier New', fontSize:13, lineHeight:2}}>
        {CHECKS.map(label => {
          const s = status[label]
          return (
            <div key={label} style={{display:'flex', alignItems:'center', gap:12}}>
              <span style={{width:180, color:'var(--dim)'}}>{label}</span>
              {s ? (
                <>
                  <span style={{color: color(s), width:16}}>{icon(s)}</span>
                  <span style={{color: color(s), fontSize:11}}>{s}</span>
                </>
              ) : (
                <span style={{color:'#333'}}>PENDING</span>
              )}
            </div>
          )
        })}
      </div>

      {done && (
        <div style={{marginTop:20, padding:12, border:'1px solid var(--green)', color:'var(--green)'}}>
          <div style={{fontSize:14, fontWeight:'bold', marginBottom:4}}>✓ REFRESH COMPLETE</div>
          <div style={{fontSize:12, color:'var(--dim)'}}>
            {ticker} data refreshed at {ts?.toUTCString()}
          </div>
          <div style={{fontSize:11, color:'var(--dim)', marginTop:6}}>
            All screens will now reflect latest data. Navigate to any function key to view.
          </div>
        </div>
      )}

      <div className="sec-head" style={{marginTop:20}}>DATA SOURCES</div>
      <div style={{fontSize:11, color:'var(--dim)', lineHeight:1.8}}>
        <div><span className="amber">PRICES:      </span>Yahoo Finance (yfinance) · Alpaca Markets</div>
        <div><span className="amber">FUNDAMENTALS:</span>Yahoo Finance — P/E, EPS, margins, EV</div>
        <div><span className="amber">FINANCIALS:  </span>Yahoo Finance — income stmt, balance sheet, cash flow</div>
        <div><span className="amber">NEWS:        </span>Yahoo Finance news API</div>
        <div><span className="amber">TRADING:     </span>Alpaca Paper Trading API</div>
      </div>
    </div>
  )
}
