import { useState, useEffect, useCallback } from 'react'
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Cell } from 'recharts'

const clr = v => v > 0 ? 'var(--green)' : v < 0 ? 'var(--red)' : 'var(--dim)'
const sgn = v => v > 0 ? '+' : ''

function Group({ title, rows }) {
  return (
    <div>
      <div className="sec-head">{title}</div>
      <table>
        <thead><tr><th>COMMODITY</th><th>LAST</th><th>CHG</th><th>CHG %</th></tr></thead>
        <tbody>
          {rows.map(r => (
            <tr key={r.symbol}>
              <td>{r.name}<span className="dim" style={{fontSize:9,marginLeft:4}}>/{r.unit}</span></td>
              <td style={{color:'var(--white)'}}>{r.last.toLocaleString()}</td>
              <td style={{color: clr(r.change)}}>{sgn(r.change)}{r.change.toFixed(2)}</td>
              <td style={{color: clr(r.change_pct)}}>{sgn(r.change_pct)}{r.change_pct.toFixed(2)}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default function CommoditiesScreen({ setDataTime }) {
  const [data, setData]       = useState(null)
  const [loading, setLoading] = useState(true)

  const fetchData = useCallback(() => {
    setLoading(true)
    fetch('/api/commodities')
      .then(r => r.json())
      .then(d => { setData(d); setLoading(false); setDataTime(new Date()) })
      .catch(() => setLoading(false))
  }, [])

  useEffect(() => { fetchData() }, [fetchData])

  if (loading) return <div className="loading">LOADING COMMODITY DATA...</div>
  if (!data?.groups) return <div className="error-box">No data</div>

  // Flatten for the % change bar chart
  const allRows = Object.values(data.groups).flat()
  const chartData = allRows.map(r => ({ name: r.name, pct: r.change_pct }))

  return (
    <div>
      <div className="ticker-header">
        <div>
          <div className="th-name">COMMODITIES</div>
          <div className="th-sym">CMDTY — ENERGY · METALS · AGRICULTURE</div>
        </div>
        <button className="btn" onClick={fetchData} style={{marginLeft:'auto'}}>↻ REFRESH</button>
      </div>

      <div style={{display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:'0 24px'}}>
        <Group title="ENERGY"      rows={data.groups.ENERGY || []} />
        <Group title="METALS"      rows={data.groups.METALS || []} />
        <Group title="AGRICULTURE" rows={data.groups.AGRICULTURE || []} />
      </div>

      <div className="sec-head">DAILY % CHANGE</div>
      <ResponsiveContainer width="100%" height={200}>
        <BarChart data={chartData} margin={{top:4,right:8,bottom:30,left:8}}>
          <CartesianGrid strokeDasharray="3 3" stroke="#1a1a1a" />
          <XAxis dataKey="name" stroke="#444" angle={-40} textAnchor="end" height={50}
                 tick={{fill:'#888',fontSize:9,fontFamily:'Courier New'}} interval={0} />
          <YAxis stroke="#444" tick={{fill:'#888',fontSize:10,fontFamily:'Courier New'}} tickFormatter={v=>`${v}%`} />
          <Tooltip formatter={(v)=>[`${Number(v).toFixed(2)}%`,'Change']}
                   contentStyle={{background:'#111',border:'1px solid #FFA500',fontFamily:'Courier New',fontSize:11}} />
          <Bar dataKey="pct">
            {chartData.map((d,i)=><Cell key={i} fill={d.pct>=0?'#00FF00':'#FF4444'} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
