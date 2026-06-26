import { useState, useEffect, useCallback } from 'react'
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts'

function fmtB(v) {
  if (v == null) return 'N/A'
  const f = Number(v)
  if (Math.abs(f) >= 1e12) return `$${(f/1e12).toFixed(2)}T`
  if (Math.abs(f) >= 1e9)  return `$${(f/1e9).toFixed(2)}B`
  if (Math.abs(f) >= 1e6)  return `$${(f/1e6).toFixed(2)}M`
  return `$${f.toFixed(2)}`
}

const DEFAULT = {
  revenue_growth: 10, ebit_margin: 20, tax_rate: 21,
  wacc: 10, terminal_growth: 2.5, reinvestment_rate: 20, years: 5
}

function Slider({ label, k, state, setState, min, max, step=0.5, suffix='%' }) {
  return (
    <div className="form-row">
      <span className="form-label">{label}</span>
      <input type="range" min={min} max={max} step={step}
        value={state[k]} onChange={e => setState(s => ({...s, [k]: +e.target.value}))}
        style={{width:140}} />
      <input type="number" min={min} max={max} step={step}
        value={state[k]} onChange={e => setState(s => ({...s, [k]: +e.target.value}))}
        className="num-input" style={{width:70}} />
      <span className="dim" style={{fontSize:11}}>{suffix}</span>
    </div>
  )
}

export default function DCFScreen({ ticker, setDataTime }) {
  const [assum,   setAssum]   = useState({...DEFAULT})
  const [result,  setResult]  = useState(null)
  const [loading, setLoading] = useState(false)

  const run = useCallback(() => {
    setLoading(true)
    fetch('/api/dcf', {
      method: 'POST',
      headers: {'Content-Type':'application/json'},
      body: JSON.stringify({ticker, ...assum})
    })
      .then(r => r.json())
      .then(d => { setResult(d); setLoading(false); setDataTime(new Date()) })
      .catch(() => setLoading(false))
  }, [ticker, assum])

  useEffect(() => { run() }, [ticker])

  const upPos = result && result.upside_pct >= 0
  const upClr = upPos ? 'var(--green)' : 'var(--red)'
  const upSign = upPos ? '+' : ''

  const chartData = result?.projections?.map(p => ({
    year: `Y${p.year}`,
    fcf: +(p.fcf/1e9).toFixed(2),
    pv:  +(p.pv/1e9).toFixed(2),
  })) || []

  return (
    <div>
      <div className="ticker-header">
        <div>
          <div className="th-name">{ticker} — DISCOUNTED CASH FLOW</div>
          <div className="th-sym">DCF — INTRINSIC VALUE ANALYSIS</div>
        </div>
      </div>

      <div style={{display:'grid', gridTemplateColumns:'1fr 1fr', gap:'0 32px'}}>
        {/* Assumptions */}
        <div>
          <div className="sec-head">MODEL ASSUMPTIONS</div>
          <Slider label="Revenue Growth (YoY)" k="revenue_growth" state={assum} setState={setAssum} min={-20} max={60} />
          <Slider label="EBIT Margin"           k="ebit_margin"    state={assum} setState={setAssum} min={0}   max={60} />
          <Slider label="Tax Rate"              k="tax_rate"       state={assum} setState={setAssum} min={0}   max={40} />
          <Slider label="WACC"                  k="wacc"           state={assum} setState={setAssum} min={2}   max={20} />
          <Slider label="Terminal Growth Rate"  k="terminal_growth" state={assum} setState={setAssum} min={0} max={6} />
          <Slider label="Reinvestment Rate"     k="reinvestment_rate" state={assum} setState={setAssum} min={0} max={50} />
          <div className="form-row">
            <span className="form-label">Projection Years</span>
            <input type="number" min={3} max={10} step={1} value={assum.years}
              onChange={e => setAssum(s => ({...s, years: +e.target.value}))}
              className="num-input" />
          </div>
          <div style={{marginTop:10}}>
            <button className="btn primary" onClick={run} disabled={loading}>
              {loading ? 'CALCULATING...' : '▶ RUN DCF MODEL'}
            </button>
          </div>
        </div>

        {/* Output */}
        <div>
          <div className="sec-head">VALUATION OUTPUT</div>
          {result && !result.error && (
            <>
              <div className="dcf-output">
                <div style={{fontSize:11,color:'var(--dim)',marginBottom:4}}>INTRINSIC VALUE PER SHARE</div>
                <div className="dcf-value">${result.intrinsic_value?.toFixed(2)}</div>
                <div style={{marginTop:6, fontSize:12}}>
                  <span className="dim">Current Price: </span>
                  <span>${result.current_price?.toFixed(2)}</span>
                  <span style={{color: upClr, marginLeft:12}}>
                    {upSign}{result.upside_pct?.toFixed(1)}% {upPos ? 'UPSIDE' : 'DOWNSIDE'}
                  </span>
                </div>
              </div>
              <div style={{marginTop:10}}>
                <div className="data-row"><span className="data-label">PV of FCFs</span><span className="data-val">{fmtB(result.total_pv_fcf)}</span></div>
                <div className="data-row"><span className="data-label">Terminal Value</span><span className="data-val">{fmtB(result.terminal_value)}</span></div>
                <div className="data-row"><span className="data-label">PV Terminal Value</span><span className="data-val">{fmtB(result.terminal_pv)}</span></div>
                <div className="data-row"><span className="data-label">Enterprise Value</span><span className="data-val">{fmtB(result.enterprise_value)}</span></div>
                <div className="data-row"><span className="data-label">— Net Debt</span><span className="data-val">{fmtB((result.total_debt||0)-(result.total_cash||0))}</span></div>
                <div className="data-row"><span className="data-label">Equity Value</span><span className="data-val">{fmtB(result.equity_value)}</span></div>
                <div className="data-row"><span className="data-label">÷ Shares Out</span><span className="data-val">{result.shares_out ? (result.shares_out/1e9).toFixed(2)+'B' : 'N/A'}</span></div>
              </div>
            </>
          )}
          {result?.error && <div className="error-box">{result.error}</div>}
        </div>
      </div>

      {/* FCF bar chart */}
      {chartData.length > 0 && (
        <>
          <div className="sec-head">PROJECTED FREE CASH FLOW (USD BILLIONS)</div>
          <ResponsiveContainer width="100%" height={160}>
            <BarChart data={chartData} margin={{top:4,right:8,bottom:4,left:8}}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1a1a1a" />
              <XAxis dataKey="year" stroke="#444" tick={{fill:'#888',fontSize:10,fontFamily:'Courier New'}} />
              <YAxis stroke="#444" tick={{fill:'#888',fontSize:10,fontFamily:'Courier New'}} tickFormatter={v=>`$${v}B`} />
              <Tooltip formatter={(v) => [`$${v}B`]} contentStyle={{background:'#111',border:'1px solid #FFA500',fontFamily:'Courier New',fontSize:11}} />
              <Bar dataKey="fcf" fill="#FFA500" name="FCF" />
              <Bar dataKey="pv"  fill="#006600" name="PV of FCF" />
            </BarChart>
          </ResponsiveContainer>
        </>
      )}

      {/* Projection table */}
      {result?.projections && (
        <>
          <div className="sec-head">5-YEAR PROJECTION</div>
          <table>
            <thead>
              <tr>
                <th>YEAR</th><th>REVENUE</th><th>EBIT</th><th>NOPAT</th><th>FCF</th><th>PV OF FCF</th>
              </tr>
            </thead>
            <tbody>
              {result.projections.map(p => (
                <tr key={p.year}>
                  <td>Y{p.year}</td>
                  <td>{fmtB(p.revenue)}</td>
                  <td>{fmtB(p.ebit)}</td>
                  <td>{fmtB(p.nopat)}</td>
                  <td>{fmtB(p.fcf)}</td>
                  <td style={{color:'var(--amber)'}}>{fmtB(p.pv)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </div>
  )
}
