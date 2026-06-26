import { useState, useEffect, useCallback } from 'react'
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts'

const clr = v => v > 0 ? 'var(--green)' : v < 0 ? 'var(--red)' : 'var(--dim)'
const sgn = v => v > 0 ? '+' : ''

export default function BondsScreen({ setDataTime }) {
  const [data, setData]       = useState(null)
  const [loading, setLoading] = useState(true)

  const fetchData = useCallback(() => {
    setLoading(true)
    fetch('/api/bonds')
      .then(r => r.json())
      .then(d => { setData(d); setLoading(false); setDataTime(new Date()) })
      .catch(() => setLoading(false))
  }, [])

  useEffect(() => { fetchData() }, [fetchData])

  if (loading) return <div className="loading">LOADING FIXED INCOME DATA...</div>
  if (!data)   return <div className="error-box">No data</div>

  const inverted = data.spread_10y_3m < 0
  const curveChart = data.curve.map(c => ({ tenor: c.tenor.replace('US ',''), yield: c.yield }))

  return (
    <div>
      <div className="ticker-header">
        <div>
          <div className="th-name">GLOBAL RATES &amp; FIXED INCOME</div>
          <div className="th-sym">BOND — US TREASURY CURVE · BOND MARKETS</div>
        </div>
        <button className="btn" onClick={fetchData} style={{marginLeft:'auto'}}>↻ REFRESH</button>
      </div>

      <div style={{display:'grid', gridTemplateColumns:'1fr 1fr', gap:'0 32px'}}>
        {/* Yield curve table + spreads */}
        <div>
          <div className="sec-head">US TREASURY YIELD CURVE</div>
          <table>
            <thead><tr><th>TENOR</th><th>YIELD</th><th>Δ BPS</th></tr></thead>
            <tbody>
              {data.curve.map(c => (
                <tr key={c.symbol}>
                  <td>{c.tenor}</td>
                  <td style={{color:'var(--white)'}}>{c.yield.toFixed(3)}%</td>
                  <td style={{color: clr(c.change_bps)}}>{sgn(c.change_bps)}{c.change_bps.toFixed(1)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="sec-head">KEY SPREADS</div>
          <div className="data-row">
            <span className="data-label">10Y − 3M</span>
            <span className="data-val" style={{color: clr(data.spread_10y_3m)}}>{sgn(data.spread_10y_3m)}{data.spread_10y_3m.toFixed(2)}%</span>
          </div>
          <div className="data-row">
            <span className="data-label">10Y − 5Y</span>
            <span className="data-val" style={{color: clr(data.spread_10y_5y)}}>{sgn(data.spread_10y_5y)}{data.spread_10y_5y.toFixed(2)}%</span>
          </div>
          <div style={{marginTop:8, padding:'6px 10px', border:`1px solid ${inverted?'var(--red)':'var(--green)'}`,
                       color: inverted?'var(--red)':'var(--green)', fontSize:11}}>
            {inverted ? '⚠ INVERTED CURVE — historically a recession signal' : '✓ NORMAL CURVE — positive term premium'}
          </div>
        </div>

        {/* Yield curve chart */}
        <div>
          <div className="sec-head">CURVE SHAPE</div>
          <ResponsiveContainer width="100%" height={200}>
            <LineChart data={curveChart} margin={{top:8,right:12,bottom:4,left:0}}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1a1a1a" />
              <XAxis dataKey="tenor" stroke="#444" tick={{fill:'#888',fontSize:10,fontFamily:'Courier New'}} />
              <YAxis stroke="#444" tick={{fill:'#888',fontSize:10,fontFamily:'Courier New'}}
                     domain={['dataMin-0.3','dataMax+0.3']} tickFormatter={v=>`${v.toFixed(1)}%`} />
              <Tooltip formatter={(v)=>[`${v.toFixed(3)}%`,'Yield']}
                       contentStyle={{background:'#111',border:'1px solid #FFA500',fontFamily:'Courier New',fontSize:11}} />
              <Line type="monotone" dataKey="yield" stroke="#FFA500" strokeWidth={2}
                    dot={{r:4, fill:'#FFA500'}} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Bond ETFs */}
      <div className="sec-head">BOND MARKET (ETF PROXIES)</div>
      <table>
        <thead><tr><th>SYMBOL</th><th>SEGMENT</th><th>LAST</th><th>CHG %</th></tr></thead>
        <tbody>
          {data.etfs.map(e => (
            <tr key={e.symbol}>
              <td style={{color:'var(--amber)'}}>{e.symbol}</td>
              <td style={{textAlign:'left', color:'var(--dim)'}}>{e.name}</td>
              <td style={{color:'var(--white)'}}>${e.last.toFixed(2)}</td>
              <td style={{color: clr(e.change_pct)}}>{sgn(e.change_pct)}{e.change_pct.toFixed(2)}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
