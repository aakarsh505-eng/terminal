import { useState, useEffect, useCallback, useRef } from 'react'
import TopBar from './components/TopBar'
import Sidebar from './components/Sidebar'
import StatusBar from './components/StatusBar'
import HelpScreen       from './components/screens/HelpScreen'
import DescriptionScreen from './components/screens/DescriptionScreen'
import PriceChartScreen  from './components/screens/PriceChartScreen'
import FinancialScreen   from './components/screens/FinancialScreen'
import DCFScreen         from './components/screens/DCFScreen'
import CompScreen        from './components/screens/CompScreen'
import WACCScreen        from './components/screens/WACCScreen'
import ScenarioScreen    from './components/screens/ScenarioScreen'
import RefreshScreen     from './components/screens/RefreshScreen'
import NewsScreen        from './components/screens/NewsScreen'
import PortfolioScreen   from './components/screens/PortfolioScreen'
import BondsScreen       from './components/screens/BondsScreen'
import CommoditiesScreen from './components/screens/CommoditiesScreen'
import FXScreen          from './components/screens/FXScreen'
import MacroScreen       from './components/screens/MacroScreen'
import SearchScreen      from './components/screens/SearchScreen'

const CMD_MAP = {
  HELP:1,H:1,
  DES:2,DESC:2,DESCRIPTION:2,
  GP:3,CHART:3,PRICE:3,
  FA:4,FIN:4,FINANCIALS:4,
  DCF:5,
  COMP:6,COMPS:6,PEER:6,PEERS:6,
  WACC:7,
  SCEN:8,SCENARIO:8,SCENARIOS:8,
  RSCH:9,REFRESH:9,
  N:10,NEWS:10,
  PORT:11,PORTFOLIO:11,TRADE:11,
  BOND:12,BONDS:12,RATES:12,YIELD:12,YIELDS:12,
  CMDTY:13,COMD:13,COMM:13,COMMODITY:13,COMMODITIES:13,
  FX:14,FOREX:14,CCY:14,CURRENCY:14,
  MACRO:15,WEI:15,ECO:15,WORLD:15,GLOBAL:15,
  SEARCH:16,SRCH:16,SECF:16,FIND:16,LOOKUP:16,
}

const FN_TABS = [
  {f:1,  label:'HELP',  cmd:'HELP'},
  {f:2,  label:'DES',   cmd:'DES'},
  {f:3,  label:'GP',    cmd:'GP'},
  {f:4,  label:'FA',    cmd:'FA'},
  {f:5,  label:'DCF',   cmd:'DCF'},
  {f:6,  label:'COMP',  cmd:'COMP'},
  {f:7,  label:'WACC',  cmd:'WACC'},
  {f:8,  label:'SCEN',  cmd:'SCEN'},
  {f:9,  label:'RSCH',  cmd:'RSCH'},
  {f:10, label:'N',     cmd:'NEWS'},
  {f:11, label:'PORT',  cmd:'PORT'},
  {f:12, label:'BOND',  cmd:'BOND'},
  {f:13, label:'CMDTY', cmd:'CMDTY'},
  {f:14, label:'FX',    cmd:'FX'},
  {f:15, label:'MACRO', cmd:'MACRO'},
  {f:16, label:'SRCH',  cmd:'SEARCH'},
]

// Screens that are market-wide (not tied to the selected ticker)
const GLOBAL_SCREENS = new Set([1, 12, 13, 14, 15, 16])

export default function App() {
  const [ticker,      setTicker]      = useState('AAPL')
  const [screen,      setScreen]      = useState(2)
  const [command,     setCommand]     = useState('')
  const [lastCommand, setLastCommand] = useState('AAPL DES')
  const [dataTime,    setDataTime]    = useState(new Date())
  const [quoteData,   setQuoteData]   = useState(null)
  const cmdRef = useRef(null)

  // fetch quick quote whenever ticker changes
  useEffect(() => {
    fetch(`/api/quote/${ticker}`)
      .then(r => r.json()).then(setQuoteData).catch(() => {})
  }, [ticker])

  const navigate = useCallback((scr, sym, raw) => {
    if (sym) setTicker(sym)
    if (scr) setScreen(scr)
    setLastCommand(raw || `${sym || ticker} ${FN_TABS.find(x=>x.f===scr)?.label||''}`)
    setDataTime(new Date())
  }, [ticker])

  const parseCommand = useCallback((raw) => {
    const parts = raw.trim().toUpperCase().split(/\s+/).filter(Boolean)
    if (!parts.length) return

    // "F2" style
    const fnm = parts[0].match(/^F(\d{1,2})$/)
    if (fnm) {
      const n = parseInt(fnm[1])
      if (n >= 1 && n <= 16) { navigate(n, null, raw); return }
    }

    // First word is a screen command ("DES", "DCF" …)
    if (CMD_MAP[parts[0]] !== undefined) {
      navigate(CMD_MAP[parts[0]], null, raw); return
    }

    // "AAPL DES" — ticker then command
    if (parts.length >= 2 && CMD_MAP[parts[1]] !== undefined) {
      navigate(CMD_MAP[parts[1]], parts[0], raw); return
    }

    // Just a ticker
    if (/^[A-Z.\^]{1,10}$/.test(parts[0])) {
      navigate(null, parts[0], raw)
    }
  }, [navigate])

  const handleSubmit = useCallback((e) => {
    e.preventDefault()
    if (command.trim()) { parseCommand(command); setCommand('') }
  }, [command, parseCommand])

  // Global F-key listener. Skip F12 (reserved for browser devtools) — BOND is
  // still reachable via the tab or by typing "BOND".
  useEffect(() => {
    const handler = (e) => {
      const m = e.key.match(/^F(\d{1,2})$/)
      if (!m) return
      const n = parseInt(m[1])
      if (n >= 1 && n <= 16 && n !== 12) {
        e.preventDefault()
        navigate(n, null, `F${n}`)
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [navigate])

  const props = { ticker, setDataTime }

  const SCREENS = {
    1:  <HelpScreen />,
    2:  <DescriptionScreen {...props} />,
    3:  <PriceChartScreen  {...props} />,
    4:  <FinancialScreen   {...props} />,
    5:  <DCFScreen         {...props} />,
    6:  <CompScreen        {...props} onTickerClick={(sym) => navigate(2, sym, `${sym} DES`)} />,
    7:  <WACCScreen        {...props} />,
    8:  <ScenarioScreen    {...props} />,
    9:  <RefreshScreen     {...props} />,
    10: <NewsScreen        {...props} />,
    11: <PortfolioScreen   {...props} />,
    12: <BondsScreen       {...props} />,
    13: <CommoditiesScreen {...props} />,
    14: <FXScreen          {...props} />,
    15: <MacroScreen       {...props} />,
    16: <SearchScreen      {...props} onTickerClick={(sym) => navigate(2, sym, `${sym} DES`)} />,
  }

  return (
    <div className="app">
      <TopBar
        command={command} setCommand={setCommand} onSubmit={handleSubmit}
        ticker={ticker} quoteData={quoteData}
        screen={screen} tabs={FN_TABS}
        onTab={(f) => navigate(f, null, `F${f}`)}
        cmdRef={cmdRef}
        onSearchSelect={(sym) => navigate(2, sym, `${sym} DES`)}
      />
      <div className="body-row">
        <Sidebar onTickerClick={(sym) => navigate(2, sym, `${sym} DES`)} />
        <div className="screen">
          {SCREENS[screen] || SCREENS[2]}
        </div>
      </div>
      <StatusBar lastCommand={lastCommand} dataTime={dataTime} screen={screen} tabs={FN_TABS} />
    </div>
  )
}
