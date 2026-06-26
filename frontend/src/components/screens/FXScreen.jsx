import { useState, useEffect, useCallback } from 'react'

const clr = v => v > 0 ? 'var(--green)' : v < 0 ? 'var(--red)' : 'var(--dim)'
const sgn = v => v > 0 ? '+' : ''

function PairTable({ title, rows }) {
  return (
    <div>
      <div className="sec-head">{title}</div>
      <table>
        <thead><tr><th>PAIR</th><th>RATE</th><th>CHG</th><th>CHG %</th></tr></thead>
        <tbody>
          {rows.map(r => (
            <tr key={r.symbol}>
              <td>{r.pair}</td>
              <td style={{color:'var(--white)'}}>{r.rate.toLocaleString()}</td>
              <td style={{color: clr(r.change)}}>{sgn(r.change)}{r.change}</td>
              <td style={{color: clr(r.change_pct)}}>{sgn(r.change_pct)}{r.change_pct.toFixed(2)}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default function FXScreen({ setDataTime }) {
  const [data, setData]       = useState(null)
  const [loading, setLoading] = useState(true)

  const fetchData = useCallback(() => {
    setLoading(true)
    fetch('/api/fx')
      .then(r => r.json())
      .then(d => { setData(d); setLoading(false); setDataTime(new Date()) })
      .catch(() => setLoading(false))
  }, [])

  useEffect(() => { fetchData() }, [fetchData])

  if (loading) return <div className="loading">LOADING FX DATA...</div>
  if (!data)   return <div className="error-box">No data</div>

  const dxy = data.dollar_index
  const dxyPos = dxy.change_pct >= 0

  return (
    <div>
      <div className="ticker-header">
        <div>
          <div className="th-name">FOREIGN EXCHANGE</div>
          <div className="th-sym">FX — MAJORS · EMERGING MARKETS · CRYPTO</div>
        </div>
        <button className="btn" onClick={fetchData} style={{marginLeft:'auto'}}>↻ REFRESH</button>
      </div>

      {/* Dollar index banner */}
      <div style={{display:'flex', alignItems:'center', gap:16, border:'1px solid var(--amber)',
                   background:'var(--bg2)', padding:'8px 14px', marginBottom:12}}>
        <span style={{color:'var(--amber)', fontSize:13, fontWeight:'bold'}}>US DOLLAR INDEX (DXY)</span>
        <span style={{color:'var(--white)', fontSize:20, fontWeight:'bold'}}>{dxy.last.toFixed(3)}</span>
        <span style={{color: clr(dxy.change_pct), fontSize:14}}>
          {sgn(dxy.change_pct)}{dxy.change_pct.toFixed(2)}%
        </span>
        <span className="dim" style={{fontSize:10, marginLeft:'auto'}}>
          {dxyPos ? 'Dollar strengthening vs basket' : 'Dollar weakening vs basket'}
        </span>
      </div>

      <div style={{display:'grid', gridTemplateColumns:'1fr 1fr', gap:'0 32px'}}>
        <PairTable title="G10 MAJORS"        rows={data.majors} />
        <PairTable title="EMERGING MARKETS"  rows={data.emerging} />
      </div>

      <div style={{maxWidth:'50%'}}>
        <PairTable title="CRYPTO" rows={data.crypto} />
      </div>
    </div>
  )
}
