import { useState, useEffect, useRef } from 'react'

export default function SearchScreen({ setDataTime, onTickerClick }) {
  const [q, setQ]             = useState('')
  const [results, setResults] = useState([])
  const [loading, setLoading] = useState(false)
  const [searched, setSearched] = useState(false)
  const inputRef = useRef(null)

  useEffect(() => { inputRef.current?.focus() }, [])

  useEffect(() => {
    if (!q.trim()) { setResults([]); setSearched(false); return }
    setLoading(true)
    const id = setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(q)}&limit=25`, { cache: 'no-store' })
        .then(r => r.json())
        .then(d => { setResults(d.results || []); setLoading(false); setSearched(true); setDataTime(new Date()) })
        .catch(() => setLoading(false))
    }, 200)
    return () => clearTimeout(id)
  }, [q])

  return (
    <div>
      <div className="ticker-header">
        <div>
          <div className="th-name">SECURITY SEARCH</div>
          <div className="th-sym">SECF — FIND EQUITIES, ETFs &amp; CRYPTO BY NAME OR SYMBOL</div>
        </div>
      </div>

      <div style={{marginBottom:12}}>
        <input
          ref={inputRef}
          className="cmd-input"
          style={{maxWidth:440, width:'100%', fontSize:14, padding:'6px 10px'}}
          placeholder="Search company name or ticker — e.g. apple, micro, NVDA, bitcoin"
          value={q}
          onChange={e => setQ(e.target.value)}
          autoComplete="off" spellCheck={false}
        />
      </div>

      {loading && <div className="dim" style={{fontSize:12}}>SEARCHING...</div>}
      {searched && !loading && results.length === 0 && (
        <div className="dim" style={{fontSize:12}}>No matches for "{q}"</div>
      )}

      {results.length > 0 && (
        <>
          <div style={{fontSize:11, color:'var(--dim)', marginBottom:6}}>
            {results.length} result{results.length !== 1 ? 's' : ''} — click any row to open its DES
          </div>
          <table>
            <thead>
              <tr>
                <th>SYMBOL</th>
                <th style={{textAlign:'left'}}>NAME</th>
                <th style={{textAlign:'left'}}>EXCHANGE</th>
                <th>TYPE</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {results.map(r => (
                <tr key={r.symbol} style={{cursor:'pointer'}} onClick={() => onTickerClick(r.symbol)}>
                  <td style={{color:'var(--amber)', fontWeight:'bold'}}>{r.symbol}</td>
                  <td style={{textAlign:'left', color:'var(--white)'}}>{r.name}</td>
                  <td style={{textAlign:'left', color:'var(--dim)'}}>{r.exchange}</td>
                  <td style={{color:'var(--dim)', fontSize:10}}>{r.class === 'crypto' ? 'CRYPTO' : 'EQUITY'}</td>
                  <td style={{color:'var(--amber)', fontSize:10}}>DES ▸</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      {!searched && !loading && (
        <div style={{fontSize:11, color:'var(--dim)', lineHeight:1.9, marginTop:8}}>
          <div>• Type a company name (apple, microsoft, tesla) or a ticker (AAPL, NVDA)</div>
          <div>• Click any result to open its DES (security description) screen</div>
          <div>• Covers all US equities, ETFs, and crypto in the Alpaca universe</div>
          <div>• Tip: the command bar at the top also has live autocomplete as you type</div>
        </div>
      )}
    </div>
  )
}
