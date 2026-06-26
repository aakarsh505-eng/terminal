import { useState, useEffect } from 'react'

function fmtPct(v) { return v != null ? `${Number(v).toFixed(2)}%` : 'N/A' }
function fmtX(v)   { return v != null ? `${Number(v).toFixed(1)}x` : 'N/A' }
function fmtD(v)   { return v != null ? `$${Number(v).toFixed(2)}`  : 'N/A' }
function fmtN(v, pre='$') {
  if (v == null) return 'N/A'
  const f = Number(v)
  if (Math.abs(f) >= 1e12) return `${pre}${(f/1e12).toFixed(2)}T`
  if (Math.abs(f) >= 1e9)  return `${pre}${(f/1e9).toFixed(2)}B`
  if (Math.abs(f) >= 1e6)  return `${pre}${(f/1e6).toFixed(2)}M`
  return `${pre}${f.toLocaleString()}`
}
function fmtVol(v) {
  if (!v) return 'N/A'
  if (v >= 1e9) return `${(v/1e9).toFixed(2)}B`
  if (v >= 1e6) return `${(v/1e6).toFixed(1)}M`
  if (v >= 1e3) return `${(v/1e3).toFixed(0)}K`
  return String(v)
}

function Row({ label, value, color }) {
  return (
    <div className="data-row">
      <span className="data-label">{label}</span>
      <span className="data-val" style={color ? {color} : {}}>{value}</span>
    </div>
  )
}

export default function DescriptionScreen({ ticker, setDataTime }) {
  const [data, setData]       = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError]     = useState(null)

  useEffect(() => {
    setLoading(true); setError(null)
    fetch(`/api/description/${ticker}`)
      .then(r => r.json())
      .then(d => { setData(d); setLoading(false); setDataTime(new Date()) })
      .catch(e => { setError(e.message); setLoading(false) })
  }, [ticker])

  if (loading) return <div className="loading">LOADING SECURITY DATA...</div>
  if (error)   return <div className="error-box">ERROR: {error}</div>
  if (!data)   return null

  const pos   = data.change_pct >= 0
  const clr   = pos ? 'var(--green)' : 'var(--red)'
  const sign  = pos ? '+' : ''
  const pctStr = `${sign}${Number(data.change).toFixed(2)} (${sign}${Number(data.change_pct).toFixed(2)}%)`

  return (
    <div>
      {/* Header */}
      <div className="ticker-header" style={{flexWrap:'wrap'}}>
        <div>
          <div className="th-name">{data.name}</div>
          <div className="th-sym">{data.ticker} · {data.exchange} · {data.sector}</div>
        </div>
        <div style={{marginLeft:'auto', textAlign:'right'}}>
          <div className="th-price">{fmtD(data.last)}</div>
          <div className="th-chg" style={{color: clr}}>{pctStr}</div>
        </div>
      </div>

      <div style={{display:'grid', gridTemplateColumns:'1fr 1fr', gap:'0 32px'}}>
        {/* Left column */}
        <div>
          <div className="sec-head">TRADING</div>
          <Row label="Open"        value={fmtD(data.open)} />
          <Row label="Day High"    value={fmtD(data.high)} />
          <Row label="Day Low"     value={fmtD(data.low)} />
          <Row label="Prev Close"  value={fmtD(data.prev_close)} />
          <Row label="52W High"    value={fmtD(data.high_52w)} />
          <Row label="52W Low"     value={fmtD(data.low_52w)} />
          <Row label="Volume"      value={fmtVol(data.volume)} />
          <Row label="Avg Volume"  value={fmtVol(data.avg_volume)} />

          <div className="sec-head">VALUATION</div>
          <Row label="Market Cap"   value={data.market_cap_fmt || fmtN(data.market_cap)} />
          <Row label="Enterprise V" value={data.enterprise_value_fmt || fmtN(data.enterprise_value)} />
          <Row label="Shares Out"   value={data.shares_out_fmt} />
          <Row label="P/E (TTM)"    value={fmtX(data.pe_ratio)} />
          <Row label="P/E (Fwd)"    value={fmtX(data.fwd_pe)} />
          <Row label="EV/EBITDA"    value={fmtX(data.ev_ebitda)} />
          <Row label="P/S"          value={fmtX(data.ps_ratio)} />
          <Row label="P/B"          value={fmtX(data.pb_ratio)} />
        </div>

        {/* Right column */}
        <div>
          <div className="sec-head">PER SHARE</div>
          <Row label="EPS (TTM)"   value={fmtD(data.eps)} />
          <Row label="EPS (Fwd)"   value={fmtD(data.fwd_eps)} />
          <Row label="Div Yield"   value={fmtPct(data.dividend_yield)} />
          <Row label="Beta"        value={data.beta != null ? Number(data.beta).toFixed(2) : 'N/A'} />

          <div className="sec-head">FINANCIALS</div>
          <Row label="Revenue"     value={data.revenue_fmt || fmtN(data.revenue)} />
          <Row label="Gross Mgn"   value={fmtPct(data.gross_margin)} />
          <Row label="Op Margin"   value={fmtPct(data.operating_margin)} />
          <Row label="Net Margin"  value={fmtPct(data.profit_margin)} />
          <Row label="ROE"         value={fmtPct(data.roe)} />
          <Row label="ROA"         value={fmtPct(data.roa)} />

          <div className="sec-head">BALANCE SHEET</div>
          <Row label="Total Debt"  value={fmtN(data.total_debt)} />
          <Row label="Total Cash"  value={fmtN(data.total_cash)} />
          <Row label="Net Debt"    value={data.net_debt_fmt || fmtN(data.net_debt)} />

          <div className="sec-head">PROFILE</div>
          <Row label="Industry"    value={data.industry || 'N/A'} />
          <Row label="Country"     value={data.country  || 'N/A'} />
          <Row label="Employees"   value={data.employees ? data.employees.toLocaleString() : 'N/A'} />
        </div>
      </div>

      {/* Business description */}
      <div className="sec-head">BUSINESS SUMMARY</div>
      <div className="desc-text">{data.description}</div>

      {data.website && (
        <div style={{marginTop:6,fontSize:10,color:'var(--dim)'}}>
          WEB: <span style={{color:'var(--amber)'}}>{data.website}</span>
        </div>
      )}
    </div>
  )
}
