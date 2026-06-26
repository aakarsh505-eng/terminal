import { useState, useEffect, useCallback } from 'react'
import {
  ResponsiveContainer, ComposedChart, Line, Bar,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend
} from 'recharts'

const PERIODS = ['1D','1W','1M','3M','1Y','5Y']

function fmtDate(str, period) {
  try {
    const d = new Date(str)
    if (period === '1D') return d.toUTCString().slice(17,22)
    if (period === '1W') return `${d.getMonth()+1}/${d.getDate()} ${d.toUTCString().slice(17,22)}`
    if (period === '5Y') return `${d.getFullYear()}`
    return `${d.getMonth()+1}/${d.getDate()}`
  } catch { return str }
}

function CustomTooltip({ active, payload, label, period }) {
  if (!active || !payload?.length) return null
  const d = payload[0]?.payload
  return (
    <div style={{background:'#111',border:'1px solid #FFA500',padding:'6px 10px',fontSize:11,fontFamily:'Courier New'}}>
      <div style={{color:'#FFA500',marginBottom:4}}>{fmtDate(label, period)}</div>
      {d && <>
        <div>O: <span style={{color:'#fff'}}>${d.open?.toFixed(2)}</span></div>
        <div>H: <span style={{color:'#00FF00'}}>${d.high?.toFixed(2)}</span></div>
        <div>L: <span style={{color:'#FF4444'}}>${d.low?.toFixed(2)}</span></div>
        <div>C: <span style={{color:'#fff'}}>${d.close?.toFixed(2)}</span></div>
        <div style={{color:'#666',marginTop:2}}>Vol: {(d.volume/1e6).toFixed(1)}M</div>
      </>}
    </div>
  )
}

export default function PriceChartScreen({ ticker, setDataTime }) {
  const [period, setPeriod] = useState('1M')
  const [data,   setData]   = useState([])
  const [loading, setLoading] = useState(true)
  const [stats,  setStats]   = useState(null)

  const fetchData = useCallback(() => {
    setLoading(true)
    fetch(`/api/price-history/${ticker}?period=${period}`)
      .then(r => r.json())
      .then(res => {
        const pts = res.data || []
        setData(pts)
        if (pts.length >= 2) {
          const first = pts[0].close, last = pts[pts.length-1].close
          const chg = last - first, pct = chg/first*100
          const hi = Math.max(...pts.map(p => p.high))
          const lo = Math.min(...pts.map(p => p.low))
          setStats({ first, last, chg, pct, hi, lo })
        }
        setLoading(false)
        setDataTime(new Date())
      })
      .catch(() => setLoading(false))
  }, [ticker, period])

  useEffect(() => { fetchData() }, [fetchData])

  const pos  = stats ? stats.pct >= 0 : true
  const lclr = pos ? '#00FF00' : '#FF4444'
  const sign = pos ? '+' : ''

  const minClose = data.length ? Math.min(...data.map(d=>d.close)) : 0
  const maxClose = data.length ? Math.max(...data.map(d=>d.close)) : 100
  const pad = (maxClose - minClose) * 0.05

  return (
    <div>
      <div className="ticker-header">
        <div>
          <div className="th-name">{ticker} — PRICE CHART</div>
          <div className="th-sym">GP — HISTORICAL PRICES</div>
        </div>
        {stats && (
          <div style={{marginLeft:'auto', textAlign:'right'}}>
            <div className="th-price">${stats.last.toFixed(2)}</div>
            <div style={{color: lclr, fontSize:12}}>
              {sign}${Math.abs(stats.chg).toFixed(2)} ({sign}{stats.pct.toFixed(2)}%) {period}
            </div>
          </div>
        )}
      </div>

      {/* Period toggles */}
      <div className="period-row">
        {PERIODS.map(p => (
          <button key={p} className={`period-btn${period===p?' active':''}`}
            onClick={() => setPeriod(p)}>{p}</button>
        ))}
        <button className="period-btn" onClick={fetchData} style={{marginLeft:'auto'}}>↻ REFRESH</button>
      </div>

      {loading && <div className="loading">LOADING PRICE DATA...</div>}
      {!loading && data.length > 0 && (
        <>
          {/* Summary stats */}
          {stats && (
            <div style={{display:'flex', gap:20, marginBottom:10, fontSize:12}}>
              <span><span className="dim">OPEN: </span>${stats.first.toFixed(2)}</span>
              <span><span className="dim">HIGH: </span><span className="green">${stats.hi.toFixed(2)}</span></span>
              <span><span className="dim">LOW: </span><span className="red">${stats.lo.toFixed(2)}</span></span>
              <span><span className="dim">LAST: </span>${stats.last.toFixed(2)}</span>
              <span><span className="dim">CHNG: </span><span style={{color:lclr}}>{sign}{stats.pct.toFixed(2)}%</span></span>
              <span><span className="dim">BARS: </span>{data.length}</span>
            </div>
          )}

          {/* Price chart */}
          <ResponsiveContainer width="100%" height={280}>
            <ComposedChart data={data} margin={{top:4,right:8,bottom:4,left:8}}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1a1a1a" />
              <XAxis
                dataKey="date" stroke="#444"
                tick={{fill:'#555',fontSize:9,fontFamily:'Courier New'}}
                tickFormatter={s => fmtDate(s, period)}
                interval="preserveStartEnd"
              />
              <YAxis
                yAxisId="price" orientation="right" stroke="#444"
                tick={{fill:'#888',fontSize:9,fontFamily:'Courier New'}}
                domain={[minClose - pad, maxClose + pad]}
                tickFormatter={v => `$${v.toFixed(0)}`}
              />
              <YAxis
                yAxisId="vol" orientation="left" stroke="#333"
                tick={{fill:'#444',fontSize:9,fontFamily:'Courier New'}}
                tickFormatter={v => `${(v/1e6).toFixed(0)}M`}
                width={40}
              />
              <Tooltip content={<CustomTooltip period={period} />} />
              <Bar yAxisId="vol" dataKey="volume" fill="#1a3300" opacity={0.6} />
              <Line yAxisId="price" type="monotone" dataKey="close"
                    stroke={lclr} dot={false} strokeWidth={1.5}
                    activeDot={{r:3, fill:lclr}} />
            </ComposedChart>
          </ResponsiveContainer>
        </>
      )}
      {!loading && data.length === 0 && (
        <div className="error-box">No price data available for {ticker}</div>
      )}
    </div>
  )
}
