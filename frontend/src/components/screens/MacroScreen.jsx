import { useState, useEffect, useCallback } from 'react'

const clr = v => v > 0 ? 'var(--green)' : v < 0 ? 'var(--red)' : 'var(--dim)'
const sgn = v => v > 0 ? '+' : ''

export default function MacroScreen({ setDataTime }) {
  const [data, setData]       = useState(null)
  const [loading, setLoading] = useState(true)

  const fetchData = useCallback(() => {
    setLoading(true)
    fetch('/api/macro')
      .then(r => r.json())
      .then(d => { setData(d); setLoading(false); setDataTime(new Date()) })
      .catch(() => setLoading(false))
  }, [])

  useEffect(() => { fetchData() }, [fetchData])

  if (loading) return <div className="loading">LOADING GLOBAL MACRO DATA...</div>
  if (!data)   return <div className="error-box">No data</div>

  // group indices by region for display order (Americas / Europe / Asia-Pac)
  const REGION_ORDER = ['US','CA','BR','UK','DE','FR','EU','JP','HK','CN','IN','AU']
  const indices = [...data.indices].sort(
    (a,b) => REGION_ORDER.indexOf(a.region) - REGION_ORDER.indexOf(b.region)
  )

  return (
    <div>
      <div className="ticker-header">
        <div>
          <div className="th-name">GLOBAL MACRO &amp; WORLD MARKETS</div>
          <div className="th-sym">MACRO — INDICES · BAROMETERS · ECONOMIC INDICATORS</div>
        </div>
        <button className="btn" onClick={fetchData} style={{marginLeft:'auto'}}>↻ REFRESH</button>
      </div>

      {/* Live barometers */}
      <div className="sec-head">MARKET BAROMETERS (LIVE)</div>
      <div style={{display:'grid', gridTemplateColumns:'repeat(6,1fr)', gap:8, marginBottom:12}}>
        {data.barometers.map(b => (
          <div key={b.symbol} className="port-card">
            <div className="port-card-label">{b.label}</div>
            <div className="port-card-value" style={{fontSize:14}}>{b.last.toLocaleString()}</div>
            <div style={{color: clr(b.change_pct), fontSize:11}}>{sgn(b.change_pct)}{b.change_pct.toFixed(2)}%</div>
          </div>
        ))}
      </div>

      <div style={{display:'grid', gridTemplateColumns:'1fr 1fr', gap:'0 32px'}}>
        {/* World indices */}
        <div>
          <div className="sec-head">WORLD EQUITY INDICES (LIVE)</div>
          <table>
            <thead><tr><th>INDEX</th><th>REGION</th><th>LAST</th><th>CHG %</th></tr></thead>
            <tbody>
              {indices.map(i => (
                <tr key={i.symbol}>
                  <td>{i.name}</td>
                  <td style={{textAlign:'left', color:'var(--dim)'}}>{i.region}</td>
                  <td style={{color:'var(--white)'}}>{i.last.toLocaleString()}</td>
                  <td style={{color: clr(i.change_pct)}}>{sgn(i.change_pct)}{i.change_pct.toFixed(2)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Economic indicators */}
        <div>
          <div className="sec-head">ECONOMIC INDICATORS — {data.indicators_note?.toUpperCase()}</div>
          <table>
            <thead>
              <tr><th>COUNTRY</th><th>GDP</th><th>CPI</th><th>UNEMP</th><th>RATE</th></tr>
            </thead>
            <tbody>
              {data.indicators.map(m => (
                <tr key={m.country}>
                  <td title={m.country}>{m.flag} {m.country}</td>
                  <td style={{color: clr(m.gdp_growth)}}>{m.gdp_growth.toFixed(1)}%</td>
                  <td style={{color: m.inflation > 3 ? 'var(--red)' : 'var(--white)'}}>{m.inflation.toFixed(1)}%</td>
                  <td style={{color:'var(--white)'}}>{m.unemployment.toFixed(1)}%</td>
                  <td style={{color:'var(--amber)'}}>{m.policy_rate.toFixed(2)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div style={{fontSize:10, color:'var(--dim)', marginTop:6, lineHeight:1.5}}>
            GDP = real growth YoY · CPI = headline inflation · RATE = central bank policy rate.
            <br/>Reference figures — add a FRED/World Bank API key to make these live.
          </div>
        </div>
      </div>
    </div>
  )
}
