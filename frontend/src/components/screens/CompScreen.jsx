import { useState, useEffect } from 'react'

function fmtX(v)   { return v != null ? `${Number(v).toFixed(1)}x` : '—' }
function fmtPct(v) { return v != null ? `${Number(v).toFixed(1)}%` : '—' }
function fmtN(v)   {
  if (v == null) return '—'
  const f = Number(v)
  if (Math.abs(f) >= 1e12) return `$${(f/1e12).toFixed(1)}T`
  if (Math.abs(f) >= 1e9)  return `$${(f/1e9).toFixed(1)}B`
  return `$${(f/1e6).toFixed(0)}M`
}

function MetricBar({ val, min, max, positive=true }) {
  if (val == null || min === max) return null
  const pct = Math.max(0, Math.min(100, (val - min) / (max - min) * 100))
  const clr = positive ? 'var(--green)' : 'var(--red)'
  return (
    <div style={{background:'#111',width:60,height:6,display:'inline-block',verticalAlign:'middle',marginLeft:4}}>
      <div style={{width:`${pct}%`, height:'100%', background:clr}} />
    </div>
  )
}

export default function CompScreen({ ticker, setDataTime, onTickerClick }) {
  const [data,    setData]    = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setLoading(true)
    fetch(`/api/comps/${ticker}`)
      .then(r => r.json())
      .then(d => { setData(d); setLoading(false); setDataTime(new Date()) })
      .catch(() => setLoading(false))
  }, [ticker])

  if (loading) return <div className="loading">LOADING COMPARABLES...</div>
  if (!data?.comps) return <div className="error-box">No data</div>

  const comps = data.comps
  const valid = k => comps.filter(c => c[k] != null).map(c => c[k])
  const minmax = k => { const v = valid(k); return [Math.min(...v), Math.max(...v)] }

  const [peMin, peMax]    = minmax('pe_ratio')
  const [evMin, evMax]    = minmax('ev_ebitda')
  const [psMin, psMax]    = minmax('ps_ratio')
  const [gmMin, gmMax]    = minmax('gross_margin')
  const [omMin, omMax]    = minmax('op_margin')

  return (
    <div>
      <div className="ticker-header">
        <div>
          <div className="th-name">{ticker} — COMPARABLE COMPANIES</div>
          <div className="th-sym">COMP — PEER GROUP VALUATION</div>
        </div>
      </div>

      <div style={{fontSize:11,color:'var(--dim)',marginBottom:8}}>
        ■ Highlighted row = {ticker} &nbsp;|&nbsp; Bars show relative positioning within peer group
      </div>

      <table>
        <thead>
          <tr>
            <th>COMPANY</th>
            <th>MKT CAP</th>
            <th>PRICE</th>
            <th>P/E (TTM)</th>
            <th>P/E (FWD)</th>
            <th>EV/EBITDA</th>
            <th>P/S</th>
            <th>P/B</th>
            <th>GROSS MGN</th>
            <th>OP MGN</th>
            <th>REV GRWTH</th>
          </tr>
        </thead>
        <tbody>
          {comps.map(c => (
            <tr key={c.ticker} className={c.is_target ? 'highlight' : ''}>
              <td>
                <span style={{cursor:'pointer'}} onClick={() => onTickerClick(c.ticker)} title={c.name}>
                  {c.ticker}
                  {c.is_target && <span style={{color:'var(--amber)',fontSize:9, marginLeft:4}}>◄</span>}
                </span>
              </td>
              <td>{c.market_cap_fmt || fmtN(c.market_cap)}</td>
              <td style={{color:'var(--white)'}}>${Number(c.last).toFixed(2)}</td>
              <td>
                <span style={{color:'var(--white)'}}>{fmtX(c.pe_ratio)}</span>
                <MetricBar val={c.pe_ratio} min={peMin} max={peMax} positive={false} />
              </td>
              <td style={{color:'var(--dim)'}}>{fmtX(c.fwd_pe)}</td>
              <td>
                <span style={{color:'var(--white)'}}>{fmtX(c.ev_ebitda)}</span>
                <MetricBar val={c.ev_ebitda} min={evMin} max={evMax} positive={false} />
              </td>
              <td>
                <span style={{color:'var(--white)'}}>{fmtX(c.ps_ratio)}</span>
                <MetricBar val={c.ps_ratio} min={psMin} max={psMax} positive={false} />
              </td>
              <td style={{color:'var(--dim)'}}>{fmtX(c.pb_ratio)}</td>
              <td>
                <span style={{color: c.gross_margin >= 50 ? 'var(--green)' : 'var(--white)'}}>{fmtPct(c.gross_margin)}</span>
                <MetricBar val={c.gross_margin} min={gmMin} max={gmMax} />
              </td>
              <td>
                <span style={{color: c.op_margin > 0 ? 'var(--white)' : 'var(--red)'}}>{fmtPct(c.op_margin)}</span>
                <MetricBar val={c.op_margin} min={omMin} max={omMax} />
              </td>
              <td style={{color: c.rev_growth > 0 ? 'var(--green)' : c.rev_growth < 0 ? 'var(--red)' : 'var(--dim)'}}>
                {c.rev_growth != null ? `${c.rev_growth >= 0 ? '+' : ''}${Number(c.rev_growth).toFixed(1)}%` : '—'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Averages */}
      <div className="sec-head" style={{marginTop:16}}>PEER AVERAGES</div>
      <div style={{display:'flex', gap:24, fontSize:12}}>
        {[
          ['Avg P/E', 'pe_ratio', fmtX],
          ['Avg EV/EBITDA', 'ev_ebitda', fmtX],
          ['Avg P/S', 'ps_ratio', fmtX],
          ['Avg Gross Mgn', 'gross_margin', fmtPct],
          ['Avg Op Mgn', 'op_margin', fmtPct],
        ].map(([label, key, fmt]) => {
          const vals = valid(key)
          const avg = vals.length ? vals.reduce((a,b) => a+b, 0) / vals.length : null
          return (
            <div key={key}>
              <div className="dim" style={{fontSize:10}}>{label}</div>
              <div style={{color:'var(--amber)'}}>{fmt(avg)}</div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
