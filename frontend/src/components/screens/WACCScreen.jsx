import { useState, useEffect, useCallback } from 'react'

function Row({ label, value, color, bold }) {
  return (
    <div className="data-row">
      <span className="data-label">{label}</span>
      <span className="data-val" style={{color: color||'var(--white)', fontWeight: bold?'bold':'normal'}}>{value}</span>
    </div>
  )
}

function Slider({ label, k, state, setState, min, max, step=0.1, hint }) {
  return (
    <div className="form-row">
      <span className="form-label">{label}</span>
      <input type="range" min={min} max={max} step={step}
        value={state[k]} onChange={e => setState(s => ({...s, [k]: +e.target.value}))}
        style={{width:120}} />
      <input type="number" min={min} max={max} step={step}
        value={state[k]} onChange={e => setState(s => ({...s, [k]: +e.target.value}))}
        className="num-input" style={{width:70}} />
      <span className="dim" style={{fontSize:11}}>%{hint ? ` — ${hint}` : ''}</span>
    </div>
  )
}

export default function WACCScreen({ ticker, setDataTime }) {
  const [inputs, setInputs] = useState({
    risk_free_rate: 4.5,
    equity_risk_premium: 5.5,
    tax_rate: 21.0,
  })
  const [result,  setResult]  = useState(null)
  const [loading, setLoading] = useState(false)

  const run = useCallback(() => {
    setLoading(true)
    fetch('/api/wacc', {
      method: 'POST',
      headers: {'Content-Type':'application/json'},
      body: JSON.stringify({ticker, ...inputs})
    })
      .then(r => r.json())
      .then(d => { setResult(d); setLoading(false); setDataTime(new Date()) })
      .catch(() => setLoading(false))
  }, [ticker, inputs])

  useEffect(() => { run() }, [ticker])

  const capm = result
    ? `${result.risk_free_rate}% + ${result.beta?.toFixed(2)} × ${result.equity_risk_premium}% = ${result.cost_of_equity}%`
    : '—'

  return (
    <div>
      <div className="ticker-header">
        <div>
          <div className="th-name">{ticker} — WACC CALCULATOR</div>
          <div className="th-sym">F7 WACC — WEIGHTED AVERAGE COST OF CAPITAL</div>
        </div>
      </div>

      <div style={{display:'grid', gridTemplateColumns:'1fr 1fr', gap:'0 40px'}}>
        {/* Inputs */}
        <div>
          <div className="sec-head">INPUTS</div>
          <Slider label="Risk-Free Rate (Rf)"       k="risk_free_rate"       state={inputs} setState={setInputs} min={0} max={8} hint="10Y Treasury" />
          <Slider label="Equity Risk Premium (ERP)"  k="equity_risk_premium"  state={inputs} setState={setInputs} min={3} max={10} hint="Market premium" />
          <Slider label="Tax Rate"                   k="tax_rate"             state={inputs} setState={setInputs} min={0} max={40} step={1} />

          <div style={{marginTop:12}}>
            <button className="btn primary" onClick={run} disabled={loading}>
              {loading ? 'CALCULATING...' : '▶ CALCULATE WACC'}
            </button>
          </div>

          {result && !result.error && (
            <>
              <div className="sec-head">COST OF EQUITY — CAPM</div>
              <div style={{fontSize:12,color:'var(--dim)',marginBottom:4}}>
                Ke = Rf + β × ERP
              </div>
              <div style={{fontFamily:'Courier New', fontSize:12, color:'var(--white)', background:'var(--bg3)', padding:'6px 8px', marginBottom:8}}>
                {capm}
              </div>
              <Row label="Beta (5Y Monthly)"    value={result.beta?.toFixed(2)} />
              <Row label="Risk-Free Rate"        value={`${result.risk_free_rate}%`} />
              <Row label="Equity Risk Premium"   value={`${result.equity_risk_premium}%`} />
              <Row label="Cost of Equity (Ke)"   value={`${result.cost_of_equity}%`} color="var(--amber)" bold />

              <div className="sec-head">COST OF DEBT</div>
              <div style={{fontSize:11,color:'var(--dim)',marginBottom:4}}>
                Kd = Interest Expense / Total Debt × (1 − Tax Rate)
              </div>
              <Row label="Pre-Tax Cost of Debt"  value={`${result.cost_of_debt_pretax}%`} />
              <Row label="Tax Shield"            value={`(1 − ${result.tax_rate}%)`} />
              <Row label="After-Tax Cost (Kd)"   value={`${result.cost_of_debt_aftertax}%`} color="var(--amber)" bold />
            </>
          )}
        </div>

        {/* Output */}
        {result && !result.error && (
          <div>
            <div className="sec-head">CAPITAL STRUCTURE</div>
            <Row label="Market Cap (Equity)"  value={result.market_cap_fmt} />
            <Row label="Total Debt"           value={result.total_debt_fmt} />
            <div style={{height:1, background:'var(--border)', margin:'4px 0'}} />
            <Row label="Equity Weight (E/V)"  value={`${result.equity_weight}%`} />
            <Row label="Debt Weight (D/V)"    value={`${result.debt_weight}%`} />

            {/* Visual weight bar */}
            <div style={{marginTop:8, marginBottom:12}}>
              <div style={{height:14, display:'flex', borderRadius:0}}>
                <div style={{width:`${result.equity_weight}%`, background:'#FFA500', display:'flex', alignItems:'center', justifyContent:'center', fontSize:9}}>E</div>
                <div style={{width:`${result.debt_weight}%`,   background:'#444444', display:'flex', alignItems:'center', justifyContent:'center', fontSize:9}}>D</div>
              </div>
              <div style={{display:'flex', justifyContent:'space-between', fontSize:9, color:'var(--dim)', marginTop:2}}>
                <span>Equity {result.equity_weight}%</span>
                <span>Debt {result.debt_weight}%</span>
              </div>
            </div>

            <div className="sec-head">WACC FORMULA</div>
            <div style={{fontSize:11, color:'var(--dim)', marginBottom:4}}>
              WACC = (E/V)×Ke + (D/V)×Kd×(1−T)
            </div>
            <div style={{fontSize:11, color:'var(--dim)', marginBottom:8, fontFamily:'Courier New'}}>
              = {result.equity_weight}%×{result.cost_of_equity}% + {result.debt_weight}%×{result.cost_of_debt_aftertax}%
            </div>

            <div className="wacc-box">
              <div style={{fontSize:11, color:'var(--dim)', marginBottom:4}}>WEIGHTED AVERAGE COST OF CAPITAL</div>
              <div className="wacc-num">{result.wacc}%</div>
              <div style={{fontSize:11, color:'var(--dim)', marginTop:6}}>
                Discount rate for DCF valuation
              </div>
            </div>

            <div className="sec-head" style={{marginTop:12}}>INTERPRETATION</div>
            <div style={{fontSize:11, color:'var(--dim)', lineHeight:1.7}}>
              <div>• Hurdle rate for new investments</div>
              <div>• Higher WACC → lower DCF valuation</div>
              <div>• Terminal growth must be &lt; WACC</div>
              <div>• Cost of equity reflects equity risk premium</div>
              <div>• Debt cheaper due to tax shield</div>
            </div>
          </div>
        )}
        {result?.error && <div className="error-box">{result.error}</div>}
      </div>
    </div>
  )
}
