import { useState, useEffect } from 'react'

function relTime(ts) {
  if (!ts) return ''
  const diff = Math.floor(Date.now() / 1000 - ts)
  if (diff < 60)   return `${diff}s ago`
  if (diff < 3600) return `${Math.floor(diff/60)}m ago`
  if (diff < 86400) return `${Math.floor(diff/3600)}h ago`
  return `${Math.floor(diff/86400)}d ago`
}

export default function NewsScreen({ ticker, setDataTime }) {
  const [news,    setNews]    = useState([])
  const [loading, setLoading] = useState(true)
  const [error,   setError]   = useState(null)

  useEffect(() => {
    setLoading(true); setError(null)
    fetch(`/api/news/${ticker}`)
      .then(r => r.json())
      .then(d => {
        setNews(d.news || [])
        setLoading(false)
        setDataTime(new Date())
      })
      .catch(e => { setError(e.message); setLoading(false) })
  }, [ticker])

  if (loading) return <div className="loading">LOADING NEWS FEED...</div>
  if (error)   return <div className="error-box">ERROR: {error}</div>

  return (
    <div>
      <div className="ticker-header">
        <div>
          <div className="th-name">{ticker} — NEWS FEED</div>
          <div className="th-sym">N — LATEST HEADLINES</div>
        </div>
        <div style={{marginLeft:'auto', fontSize:11, color:'var(--dim)'}}>
          {news.length} ARTICLES
        </div>
      </div>

      {news.length === 0 && (
        <div style={{color:'var(--dim)', padding:20, textAlign:'center', fontSize:12}}>
          No news available for {ticker}
        </div>
      )}

      {news.map((item, i) => (
        <div key={i} className="news-item">
          <div className="news-title">
            <span style={{color:'var(--amber)', fontSize:10, marginRight:6}}>[{String(i+1).padStart(2,'0')}]</span>
            {item.link ? (
              <a href={item.link} target="_blank" rel="noopener noreferrer">
                {item.title}
              </a>
            ) : item.title}
          </div>
          <div className="news-meta">
            <span style={{color:'var(--amber)'}}>{item.publisher}</span>
            {item.published_at > 0 && (
              <span style={{marginLeft:10}}>{relTime(item.published_at)}</span>
            )}
          </div>
        </div>
      ))}
    </div>
  )
}
