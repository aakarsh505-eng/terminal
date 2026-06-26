import { useState, useEffect, useCallback } from 'react'
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ReferenceLine, Cell } from 'recharts'

const DEFAULTS = {
  bull_growth: 20, bull_margin: 30, bull_mult: 30,
  base_growth: 10, base_margin: 20, base_mult: 22,
  bear_growth:  2, bear_margin: 10, bear_mult: 15,
}

function CaseSliders({ prefix, label, color, state, setState }) {
  const g = `${prefix}_growth`, m = `${prefix}_margin`, mu = `${prefix}_mult`
  return (
    <div style={{border:`1px solid ${color}`, padding:10, background:'var(--bg2)'}}>
      <div style={{color, fontSize:13, fontWeight:'bold', marginBottom:8}}>{label} CASE</div>
      {[
        [g,  'Rev Growth',   -10, 50, '%'],
        [m,  'EBIT Margin',    0, 60, '%'],
        [mu, 'Exit P/E Multiple', 5, 60, 'x'],
      ].map(([k, lbl, mn, mx, suf]) => (
        <div key={k} className="form-row">
          <span style={{color:'var(--dim)', width:130, fontSize:11, flexShrink:0}}>{lbl}</span>
          <input type="range" min={mn} max={mx} step={0.5} value={state[k]}
            onChange={e => setState(s => ({...s, [k]: +e.target.value}))}
            style={{width:100, accentColor:color}} />
          <input type="number" min={mn} max={mx} step={0.5} value={state[k]}
            onChange={e => setState(s => ({...s, [k]: +e.target.value}))}
            className="num-input" style={{width:60}} />
          <span style={{color:'var(--dim)', fontSize:11}}>{suf}</span>
        </div>
      ))}
    </div>
  )
}

export default function ScenarioScreen({ ticker, setDataTime }) {
  const [inputs,  setInputs]  = useState({...DEFAULTS})
  const [result,  setResult]  = useState(null)
  const [loading, setLoading] = useState(false)

  const run = useCallback(() => {
    setLoading(true)
    fetch('/api/scenario', {
      method: 'POST',
      headers: {'Content-Type':'application/json'},
      body: JSON.stringify({ticker, ...inputs})
    })
      .then(r => r.json())
      .then(d => { setResult(d); setLoading(false); setDataTime(new Date()) })
      .catch(() => setLoading(false))
  }, [ticker, inputs])

  useEffect(() => { run() }, [ticker])

  const COLORS  = {Bull:'#00FF00', Base:'#FFA500', Bear:'#FF4444'}
  const cur = result?.current_price

  const chartData = result?.scenarios?.map(s => ({
    name: s.name,
    price: s.price_target,
    upside: s.upside_pct,
    fill: COLORS[s.name],
  })) || []

  return (
    <div>
      <div className="ticker-header">
        <div>
          <div className="th-name">{ticker} — SCENARIO ANALYSIS</div>
          <div className="th-sym">SCEN — BULL / BASE / BEAR PRICE TARGETS</div>
        </div>
        {result && <div style={{marginLeft:'auto', fontSize:12}}>
          <span className="dim">Current: </span>
          <span className="white">${cur?.toFixed(2)}</span>
        </div>}
      </div>

      {/* Assumption sliders */}
      <div style={{display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:10, marginBottom:12}}>
        <CaseSliders prefix="bull" label="BULL" color="var(--green)" state={inputs} setState={setInputs} />
        <CaseSliders prefix="base" label="BASE" color="var(--amber)" state={inputs} setState={setInputs} />
        <CaseSliders prefix="bear" label="BEAR" color="var(--red)"   state={inputs} setState={setInputs} />
      </div>

      <button className="btn primary" onClick={run} disabled={loading} style={{marginBottom:12}}>
        {loading ? 'CALCULATING...' : '▶ RUN SCENARIOS'}
      </button>

      {result?.error && <div className="error-box">{result.error}</div>}

      {result?.scenarios && (
        <>
          {/* Price target cards */}
          <div className="scenario-cards">
            {result.scenarios.map(s => {
              const clr = COLORS[s.name]
              const pos = s.upside_pct >= 0
              return (
                <div key={s.name} className={`s-card ${s.name.toLowerCase()}`}>
                  <div className="s-card-title" style={{color: clr}}>{s.name.toUpperCase()} CASE</div>
                  <div style={{fontSize:24, fontWeight:'bold', color:clr}}>${s.price_target?.toFixed(2)}</div>
                  <div style={{fontSize:12, color: pos ? 'var(--green)' : 'var(--red)', marginBottom:8}}>
                    {pos ? '+' : ''}{s.upside_pct?.toFixed(1)}% {pos ? 'UPSIDE' : 'DOWNSIDE'}
                  </div>
                  <div style={{fontSize:11, color:'var(--dim)'}}>
                    <div>Rev Growth: {s.revenue_growth}%</div>
                    <div>EBIT Margin: {s.margin}%</div>
                    <div>Exit P/E: {s.multiple}x</div>
                    <div>1yr Revenue: ${(s.revenue_1yr/1e9).toFixed(1)}B</div>
                    <div>Earnings: ${(s.earnings/1e9).toFixed(1)}B</div>
                  </div>
                </div>
              )
            })}
          </div>

          {/* Chart */}
          <div className="sec-head" style={{marginTop:16}}>PRICE TARGET COMPARISON</div>
          <ResponsiveContainer width="100%" height={160}>
            <BarChart data={chartData} margin={{top:4,right:8,bottom:4,left:8}}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1a1a1a" />
              <XAxis dataKey="name" stroke="#444" tick={{fill:'#888',fontSize:10,fontFamily:'Courier New'}} />
              <YAxis stroke="#444" tick={{fill:'#888',fontSize:10,fontFamily:'Courier New'}} tickFormatter={v=>`$${v}`} />
              <Tooltip formatter={(v) => [`$${Number(v).toFixed(2)}`]} contentStyle={{background:'#111',border:'1px solid #FFA500',fontFamily:'Courier New',fontSize:11}} />
              {cur && <ReferenceLine yAxisId={undefined} y={cur} stroke="#888" strokeDasharray="4 2" label={{value:'Current', fill:'#888',fontSize:9}} />}
              <Bar dataKey="price" name="Price Target">
                {chartData.map((d,i) => <Cell key={i} fill={d.fill} opacity={0.8} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </>
      )}
    </div>
  )
}
