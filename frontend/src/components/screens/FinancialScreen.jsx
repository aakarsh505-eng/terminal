import { useState, useEffect } from 'react'

function fmtV(v, billions=true) {
  if (v == null) return 'N/A'
  const f = Number(v)
  if (isNaN(f)) return 'N/A'
  if (billions) {
    if (Math.abs(f) >= 1e12) return `${(f/1e12).toFixed(2)}T`
    if (Math.abs(f) >= 1e9)  return `${(f/1e9).toFixed(2)}B`
    if (Math.abs(f) >= 1e6)  return `${(f/1e6).toFixed(1)}M`
    return f.toFixed(0)
  }
  return f.toFixed(2)
}

// Extract specific rows from the financial dict
function extractRows(obj, keys) {
  if (!obj) return {}
  const dates = Object.keys(obj).sort().reverse().slice(0,4)
  const rows = {}
  for (const k of keys) {
    // Try to find this key in the data (case-insensitive partial match)
    const actualKey = Object.keys(obj[dates[0]] || {}).find(
      ak => ak.toLowerCase().includes(k.search.toLowerCase())
    )
    rows[k.label] = dates.map(d => obj[d]?.[actualKey] ?? null)
  }
  return { dates, rows }
}

// INCOME STATEMENT key mappings
const IS_KEYS = [
  {label:'Revenue',         search:'Total Revenue'},
  {label:'Gross Profit',    search:'Gross Profit'},
  {label:'EBIT',            search:'EBIT'},
  {label:'Operating Income',search:'Operating Income'},
  {label:'EBITDA',          search:'EBITDA'},
  {label:'Net Income',      search:'Net Income'},
  {label:'Basic EPS',       search:'Basic EPS'},
  {label:'Diluted EPS',     search:'Diluted EPS'},
]
const BS_KEYS = [
  {label:'Total Assets',      search:'Total Assets'},
  {label:'Cash & Equiv',      search:'Cash And Cash Equivalents'},
  {label:'Current Assets',    search:'Current Assets'},
  {label:'Current Liabilities',search:'Current Liabilities'},
  {label:'Total Debt',        search:'Total Debt'},
  {label:'Long-Term Debt',    search:'Long Term Debt'},
  {label:'Stockholder Equity',search:'Stockholder'},
]
const CF_KEYS = [
  {label:'Operating CF',   search:'Operating Cash Flow'},
  {label:'CapEx',          search:'Capital Expenditure'},
  {label:'Free Cash Flow', search:'Free Cash Flow'},
  {label:'Investing CF',   search:'Investing Cash Flow'},
  {label:'Financing CF',   search:'Financing Cash Flow'},
  {label:'Net Change Cash',search:'Changes In Cash'},
]

function FinTable({ data, keys, isEPS=false }) {
  if (!data || !data.dates) return <div className="dim" style={{fontSize:12}}>No data</div>
  const { dates, rows } = data
  return (
    <table>
      <thead>
        <tr>
          <th>ITEM</th>
          {dates.map(d => <th key={d}>{d}</th>)}
        </tr>
      </thead>
      <tbody>
        {Object.entries(rows).map(([label, vals]) => (
          <tr key={label}>
            <td>{label}</td>
            {vals.map((v, i) => (
              <td key={i} style={{color: v != null && v < 0 ? 'var(--red)' : 'var(--white)'}}>
                {v != null ? (isEPS && label.includes('EPS') ? `$${Number(v).toFixed(2)}` : fmtV(v)) : 'N/A'}
              </td>
            ))}
            {/* Pad if fewer than 4 dates */}
            {Array(Math.max(0, 4 - vals.length)).fill(null).map((_,i)=><td key={'p'+i}>—</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export default function FinancialScreen({ ticker, setDataTime }) {
  const [data,    setData]    = useState(null)
  const [loading, setLoading] = useState(true)
  const [stmt,    setStmt]    = useState('income')  // income | balance | cashflow
  const [freq,    setFreq]    = useState('annual')  // annual | quarterly

  useEffect(() => {
    setLoading(true)
    fetch(`/api/financials/${ticker}`)
      .then(r => r.json())
      .then(d => { setData(d); setLoading(false); setDataTime(new Date()) })
      .catch(() => setLoading(false))
  }, [ticker])

  if (loading) return <div className="loading">LOADING FINANCIALS...</div>
  if (!data)   return <div className="error-box">No data</div>

  const suffix = freq === 'annual' ? 'annual' : 'quarterly'
  const isKeys = extractRows(data[`income_${suffix}`], IS_KEYS)
  const bsKeys = extractRows(data[`balance_${suffix}`], BS_KEYS)
  const cfKeys = extractRows(data[`cashflow_${suffix}`], CF_KEYS)

  return (
    <div>
      <div className="ticker-header">
        <div>
          <div className="th-name">{ticker} — FINANCIAL ANALYSIS</div>
          <div className="th-sym">FA — INCOME · BALANCE SHEET · CASH FLOW</div>
        </div>
      </div>

      {/* Statement tabs */}
      <div style={{display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:8}}>
        <div className="tab-row">
          {[['income','INCOME STMT'],['balance','BALANCE SHEET'],['cashflow','CASH FLOW']].map(([k,l])=>(
            <button key={k} className={`tab-btn${stmt===k?' active':''}`} onClick={()=>setStmt(k)}>{l}</button>
          ))}
        </div>
        <div className="tab-row">
          {[['annual','ANNUAL'],['quarterly','QUARTERLY']].map(([k,l])=>(
            <button key={k} className={`tab-btn${freq===k?' active':''}`} onClick={()=>setFreq(k)}>{l}</button>
          ))}
        </div>
      </div>

      <div style={{fontSize:11,color:'var(--dim)',marginBottom:6}}>Values in USD (millions / billions)</div>

      {stmt === 'income'   && <FinTable data={isKeys} keys={IS_KEYS} isEPS={true} />}
      {stmt === 'balance'  && <FinTable data={bsKeys} keys={BS_KEYS} />}
      {stmt === 'cashflow' && <FinTable data={cfKeys} keys={CF_KEYS} />}
    </div>
  )
}
