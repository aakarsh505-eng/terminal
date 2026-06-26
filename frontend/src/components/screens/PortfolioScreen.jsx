import { useState, useEffect, useCallback } from 'react'
import { PieChart, Pie, Cell, Tooltip } from 'recharts'

const PIE_COLORS = ['#FFA500','#00FF00','#FF4444','#00BFFF','#FF69B4','#ADFF2F','#FF8C00','#7B68EE']

function fmtD(v) { return v != null ? `$${Number(v).toFixed(2)}` : 'N/A' }

export default function PortfolioScreen({ setDataTime }) {
  const [account,   setAccount]   = useState(null)
  const [positions, setPositions] = useState([])
  const [orders,    setOrders]    = useState([])
  const [loading,   setLoading]   = useState(true)
  const [orderForm, setOrderForm] = useState({ ticker:'', qty:'1', side:'buy', order_type:'market', limit_price:'' })
  const [orderMsg,  setOrderMsg]  = useState(null)
  const [activeTab, setActiveTab] = useState('positions')

  const fetchAll = useCallback(() => {
    setLoading(true)
    Promise.all([
      fetch('/api/portfolio/account').then(r=>r.json()),
      fetch('/api/portfolio/positions').then(r=>r.json()),
      fetch('/api/portfolio/orders').then(r=>r.json()),
    ]).then(([acc, pos, ord]) => {
      setAccount(acc)
      setPositions(Array.isArray(pos) ? pos : [])
      setOrders(Array.isArray(ord) ? ord : [])
      setLoading(false)
      setDataTime(new Date())
    }).catch(() => setLoading(false))
  }, [])

  useEffect(() => { fetchAll() }, [])

  const submitOrder = async () => {
    if (!orderForm.ticker) { setOrderMsg({type:'error', text:'Enter a ticker symbol'}); return }
    try {
      const body = {
        ticker: orderForm.ticker.toUpperCase(),
        qty: Number(orderForm.qty),
        side: orderForm.side,
        order_type: orderForm.order_type,
        ...(orderForm.order_type === 'limit' && orderForm.limit_price
          ? {limit_price: Number(orderForm.limit_price)} : {}),
      }
      const res = await fetch('/api/portfolio/order', {
        method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify(body)
      })
      const data = await res.json()
      if (data.error) {
        setOrderMsg({type:'error', text: data.error})
      } else {
        setOrderMsg({type:'ok', text: `Order submitted: ${body.side.toUpperCase()} ${body.qty} ${body.ticker}${data.demo ? ' (DEMO MODE)' : ''}`})
        setTimeout(() => { fetchAll(); setOrderMsg(null) }, 2000)
      }
    } catch(e) {
      setOrderMsg({type:'error', text: e.message})
    }
  }

  if (loading) return <div className="loading">LOADING PORTFOLIO...</div>

  const totalMV = positions.reduce((s, p) => s + Number(p.market_value||0), 0)
  const totalPL = positions.reduce((s, p) => s + Number(p.unrealized_pl||0), 0)
  const pieData = positions.map(p => ({name: p.symbol, value: Number(p.market_value||0)}))

  return (
    <div>
      <div className="ticker-header">
        <div>
          <div className="th-name">PORTFOLIO TRACKER</div>
          <div className="th-sym">PORT — HOLDINGS · P&amp;L · TRADING</div>
        </div>
        <button className="btn" onClick={fetchAll} style={{marginLeft:'auto'}}>↻ REFRESH</button>
      </div>

      {/* Account summary */}
      {account && (
        <div className="port-summary">
          {[
            ['PORTFOLIO VALUE', `$${Number(account.portfolio_value||0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})}`],
            ['CASH',           `$${Number(account.cash||0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})}`],
            ['BUYING POWER',   `$${Number(account.buying_power||0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})}`],
            ['STATUS',          account.status || '---'],
          ].map(([lbl, val]) => (
            <div key={lbl} className="port-card">
              <div className="port-card-label">{lbl}</div>
              <div className="port-card-value">{val}</div>
            </div>
          ))}
        </div>
      )}
      {account?.demo && (
        <div style={{fontSize:10,color:'var(--dim)',marginBottom:8}}>
          ⚠ DEMO MODE — Add ALPACA_API_KEY &amp; ALPACA_SECRET_KEY env vars for live paper trading
        </div>
      )}

      {/* Tabs */}
      <div className="tab-row">
        {[['positions','POSITIONS'],['allocation','ALLOCATION'],['orders','ORDERS'],['trade','PLACE ORDER']].map(([k,l])=>(
          <button key={k} className={`tab-btn${activeTab===k?' active':''}`} onClick={()=>setActiveTab(k)}>{l}</button>
        ))}
      </div>

      {/* POSITIONS */}
      {activeTab === 'positions' && (
        <>
          <div style={{display:'flex', gap:16, marginBottom:8, fontSize:12}}>
            <span><span className="dim">POSITIONS: </span>{positions.length}</span>
            <span><span className="dim">MARKET VALUE: </span>${totalMV.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})}</span>
            <span>
              <span className="dim">TOTAL P&amp;L: </span>
              <span style={{color: totalPL >= 0 ? 'var(--green)' : 'var(--red)'}}>
                {totalPL >= 0 ? '+' : ''}${Math.abs(totalPL).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})}
              </span>
            </span>
          </div>
          <table>
            <thead>
              <tr><th>SYMBOL</th><th>QTY</th><th>AVG COST</th><th>CUR PRICE</th><th>MKT VALUE</th><th>P&amp;L $</th><th>P&amp;L %</th></tr>
            </thead>
            <tbody>
              {positions.length === 0 ? (
                <tr><td colSpan={7} style={{textAlign:'center',color:'var(--dim)',padding:16}}>No positions</td></tr>
              ) : positions.map(p => {
                const pl  = Number(p.unrealized_pl||0)
                const plp = Number(p.unrealized_plpc||0) * 100
                const clr = pl >= 0 ? 'var(--green)' : 'var(--red)'
                return (
                  <tr key={p.symbol}>
                    <td style={{color:'var(--amber)',fontWeight:'bold'}}>{p.symbol}</td>
                    <td style={{color:'var(--white)'}}>{Number(p.qty||0).toFixed(0)}</td>
                    <td>{fmtD(p.avg_entry_price)}</td>
                    <td style={{color:'var(--white)'}}>{fmtD(p.current_price)}</td>
                    <td style={{color:'var(--white)'}}>${Number(p.market_value||0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})}</td>
                    <td style={{color:clr}}>{pl>=0?'+':''}${Math.abs(pl).toFixed(2)}</td>
                    <td style={{color:clr}}>{plp>=0?'+':''}{plp.toFixed(2)}%</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </>
      )}

      {/* ALLOCATION PIE */}
      {activeTab === 'allocation' && (
        <div style={{display:'flex', gap:24, alignItems:'flex-start'}}>
          <PieChart width={320} height={240}>
            <Pie data={pieData} cx={155} cy={110} outerRadius={90} dataKey="value" label={({name,percent})=>`${name} ${(percent*100).toFixed(0)}%`} labelLine={false}>
              {pieData.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
            </Pie>
            <Tooltip formatter={(v) => [`$${Number(v).toFixed(2)}`]} contentStyle={{background:'#111',border:'1px solid #FFA500',fontFamily:'Courier New',fontSize:11}} />
          </PieChart>
          <div style={{flex:1}}>
            <div className="sec-head">ALLOCATION BREAKDOWN</div>
            {positions.map((p, i) => {
              const pct = totalMV > 0 ? (Number(p.market_value||0)/totalMV*100) : 0
              return (
                <div key={p.symbol} style={{display:'flex', alignItems:'center', gap:8, marginBottom:4, fontSize:12}}>
                  <div style={{width:10,height:10,background:PIE_COLORS[i%PIE_COLORS.length],flexShrink:0}} />
                  <span style={{color:'var(--amber)',width:60}}>{p.symbol}</span>
                  <div style={{flex:1,background:'#1a1a1a',height:8}}>
                    <div style={{width:`${pct}%`,height:'100%',background:PIE_COLORS[i%PIE_COLORS.length]}} />
                  </div>
                  <span style={{color:'var(--dim)',width:50,textAlign:'right'}}>{pct.toFixed(1)}%</span>
                  <span style={{color:'var(--white)',width:80,textAlign:'right'}}>${Number(p.market_value||0).toFixed(0)}</span>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* ORDERS */}
      {activeTab === 'orders' && (
        <table>
          <thead>
            <tr><th>ID</th><th>SYMBOL</th><th>SIDE</th><th>QTY</th><th>TYPE</th><th>STATUS</th><th>SUBMITTED</th></tr>
          </thead>
          <tbody>
            {orders.length === 0 ? (
              <tr><td colSpan={7} style={{textAlign:'center',color:'var(--dim)',padding:16}}>No order history</td></tr>
            ) : orders.slice(0,20).map(o => (
              <tr key={o.id}>
                <td style={{color:'var(--dim)',fontSize:10}}>{(o.id||'').slice(0,8)}…</td>
                <td style={{color:'var(--amber)'}}>{o.symbol}</td>
                <td style={{color: o.side==='buy' ? 'var(--green)' : 'var(--red)'}}>{(o.side||'').toUpperCase()}</td>
                <td>{o.qty}</td>
                <td style={{color:'var(--dim)'}}>{(o.type||'').toUpperCase()}</td>
                <td style={{color:'var(--amber)'}}>{(o.status||'').toUpperCase()}</td>
                <td style={{color:'var(--dim)',fontSize:10}}>{o.submitted_at ? new Date(o.submitted_at).toLocaleString() : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {/* PLACE ORDER */}
      {activeTab === 'trade' && (
        <div>
          <div className="sec-head">PLACE ORDER — ALPACA PAPER TRADING</div>
          <div className="order-form">
            {[
              ['SYMBOL', <input key="sym" type="text" className="num-input" style={{width:90,textTransform:'uppercase'}} placeholder="AAPL" value={orderForm.ticker} onChange={e=>setOrderForm(s=>({...s,ticker:e.target.value.toUpperCase()}))} />],
              ['QTY',    <input key="qty" type="number" className="num-input" min={1} step={1} value={orderForm.qty} onChange={e=>setOrderForm(s=>({...s,qty:e.target.value}))} />],
              ['SIDE',   <select key="side" className="num-input" value={orderForm.side} onChange={e=>setOrderForm(s=>({...s,side:e.target.value}))}>
                           <option value="buy">BUY</option>
                           <option value="sell">SELL</option>
                         </select>],
              ['TYPE',   <select key="type" className="num-input" value={orderForm.order_type} onChange={e=>setOrderForm(s=>({...s,order_type:e.target.value}))}>
                           <option value="market">MARKET</option>
                           <option value="limit">LIMIT</option>
                         </select>],
            ].map(([lbl, el]) => (
              <div key={lbl} style={{display:'flex',flexDirection:'column',gap:3}}>
                <span style={{fontSize:10,color:'var(--dim)'}}>{lbl}</span>
                {el}
              </div>
            ))}
            {orderForm.order_type === 'limit' && (
              <div style={{display:'flex',flexDirection:'column',gap:3}}>
                <span style={{fontSize:10,color:'var(--dim)'}}>LIMIT PRICE</span>
                <input type="number" step={0.01} className="num-input" placeholder="0.00" value={orderForm.limit_price} onChange={e=>setOrderForm(s=>({...s,limit_price:e.target.value}))} />
              </div>
            )}
            <div style={{display:'flex', flexDirection:'column', gap:4, alignSelf:'flex-end'}}>
              <button className={`btn ${orderForm.side==='buy' ? 'green-btn' : 'red-btn'}`} onClick={submitOrder} style={{padding:'6px 20px',fontSize:13}}>
                {orderForm.side.toUpperCase()} {orderForm.qty} {orderForm.ticker||'—'}
              </button>
            </div>
          </div>
          {orderMsg && (
            <div style={{marginTop:8, padding:'6px 10px', border:`1px solid ${orderMsg.type==='ok'?'var(--green)':'var(--red)'}`, color:orderMsg.type==='ok'?'var(--green)':'var(--red)', fontSize:12}}>
              {orderMsg.text}
            </div>
          )}
          <div style={{marginTop:16, fontSize:11, color:'var(--dim)', lineHeight:1.8}}>
            <div>• All orders execute on Alpaca Paper Trading (simulated, no real money)</div>
            <div>• Market orders fill at next available price</div>
            <div>• Limit orders fill only at specified price or better</div>
            <div>• Orders are logged and viewable in the ORDERS tab</div>
          </div>
        </div>
      )}
    </div>
  )
}
