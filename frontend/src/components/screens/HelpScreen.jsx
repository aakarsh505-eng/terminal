import { Fragment } from 'react'

const CMDS = [
  ['AAPL DES',    'Security description — price, metrics, business summary'],
  ['AAPL GP',     'Price chart — 1D / 1W / 1M / 1Y / 5Y with volume'],
  ['AAPL FA',     'Financial analysis — income, balance sheet, cash flow'],
  ['AAPL DCF',    'DCF model — editable assumptions, intrinsic value'],
  ['AAPL COMP',   'Comparable companies — P/E, EV/EBITDA, P/S, margins'],
  ['AAPL WACC',   'WACC calculator — CAPM cost of equity, capital structure'],
  ['AAPL SCEN',   'Scenario analysis — bull / base / bear price targets'],
  ['AAPL RSCH',   'Refresh — pull latest price, financials, and news'],
  ['AAPL N',      'News feed — latest headlines for the selected ticker'],
  ['PORT',        'Portfolio — holdings, P&L, order placement (Alpaca)'],
  ['BOND',        'Global rates — US Treasury curve, spreads, bond markets'],
  ['CMDTY',       'Commodities — energy, metals, agriculture'],
  ['FX',          'Foreign exchange — G10 majors, EM, dollar index, crypto'],
  ['MACRO',       'Global macro — world indices, barometers, econ indicators'],
  ['SEARCH',      'Security finder — search any stock, ETF, or crypto by name'],
  ['F1 … F16',   'Press function keys to switch screens directly'],
  ['apple<type>', 'Type a name in the command bar for live search autocomplete'],
  ['NVDA<enter>', 'Type any ticker and press Enter to change the active symbol'],
]

const SHORTCUTS = [
  ['F1',  'HELP — this screen'],
  ['F2',  'DES  — security description'],
  ['F3',  'GP   — price chart'],
  ['F4',  'FA   — financials'],
  ['F5',  'DCF  — discounted cash flow'],
  ['F6',  'COMP — comparables'],
  ['F7',  'WACC — cost of capital'],
  ['F8',  'SCEN — scenario analysis'],
  ['F9',  'RSCH — refresh data'],
  ['F10', 'N    — news'],
  ['F11', 'PORT — portfolio & trading'],
  ['F12', 'BOND — global rates (click/type; F12 = devtools)'],
  ['F13', 'CMDTY — commodities'],
  ['F14', 'FX   — foreign exchange'],
  ['F15', 'MACRO — global macro'],
  ['F16', 'SRCH — security search'],
]

export default function HelpScreen() {
  return (
    <div>
      <div className="screen-title">TERMINAL — COMMAND REFERENCE</div>

      <div className="sec-head">COMMAND SYNTAX</div>
      <div style={{fontSize:12,color:'var(--dim)',marginBottom:8}}>
        Type in the command bar: &nbsp;<span className="amber">TICKER FUNCTION</span>&nbsp;  then press Enter
      </div>
      <div className="help-grid">
        {CMDS.map(([cmd, desc]) => (
          <Fragment key={cmd}>
            <span className="help-cmd">{cmd}</span>
            <span className="help-desc">{desc}</span>
          </Fragment>
        ))}
      </div>

      <div className="sec-head" style={{marginTop:20}}>FUNCTION KEYS</div>
      <div style={{display:'grid', gridTemplateColumns:'repeat(2,1fr)', gap:'2px 24px'}}>
        {SHORTCUTS.map(([k, d]) => (
          <Fragment key={k}>
            <span className="amber" style={{fontSize:12}}>{k}</span>
            <span className="dim"   style={{fontSize:12}}>{d}</span>
          </Fragment>
        ))}
      </div>

      <div className="sec-head" style={{marginTop:20}}>DATA SOURCES</div>
      <div className="help-grid">
        <span className="help-cmd">PRICES</span>
        <span className="help-desc">Yahoo Finance (yfinance) · Alpaca Markets data API</span>
        <span className="help-cmd">FUNDAMENTALS</span>
        <span className="help-desc">Yahoo Finance — P/E, EV, EPS, financials, margins</span>
        <span className="help-cmd">TRADING</span>
        <span className="help-desc">Alpaca Paper Trading API — orders, positions, P&amp;L</span>
        <span className="help-cmd">NEWS</span>
        <span className="help-desc">Yahoo Finance news feed</span>
      </div>

      <div style={{marginTop:20, color:'#444', fontSize:10}}>
        TERMINAL v2.0 · FastAPI + React · Not affiliated with Bloomberg L.P.
      </div>
    </div>
  )
}
