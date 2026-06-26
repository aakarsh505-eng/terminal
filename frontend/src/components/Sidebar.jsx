import { useState, useEffect } from 'react'

export default function Sidebar({ onTickerClick }) {
  const [data,    setData]    = useState([])
  const [loading, setLoading] = useState(true)

  const fetchData = () => {
    fetch('/api/market-monitor')
      .then(r => r.json())
      .then(d => { setData(d); setLoading(false) })
      .catch(() => setLoading(false))
  }

  useEffect(() => {
    fetchData()
    const id = setInterval(fetchData, 30000) // refresh every 30s
    return () => clearInterval(id)
  }, [])

  return (
    <div className="sidebar">
      <div className="sb-header">MARKET MONITOR</div>
      {loading && <div style={{color:'#444',fontSize:10,padding:4}}>LOADING...</div>}
      {data.map(item => {
        const pos = item.change_pct >= 0
        const col = pos ? 'var(--green)' : 'var(--red)'
        const sign = pos ? '+' : ''
        return (
          <div key={item.ticker} className="sb-row" onClick={() => onTickerClick(item.ticker)} title={`Go to ${item.ticker}`}>
            <span className="sb-tick">{item.ticker}</span>
            <div className="sb-right">
              <div className="sb-price">{item.last > 0 ? item.last.toFixed(2) : '---'}</div>
              <div className="sb-pct" style={{color: col}}>{sign}{item.change_pct.toFixed(2)}%</div>
            </div>
          </div>
        )
      })}

      <div style={{marginTop:10,borderTop:'1px solid #222',paddingTop:6}}>
        <div className="sb-header">WATCHLIST</div>
        {['AAPL','MSFT','GOOGL','NVDA','TSLA','AMZN','META','JPM'].map(sym => (
          <div key={sym} className="sb-row" onClick={() => onTickerClick(sym)}>
            <span className="sb-tick">{sym}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
