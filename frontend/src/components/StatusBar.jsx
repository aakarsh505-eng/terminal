export default function StatusBar({ lastCommand, dataTime, screen, tabs }) {
  const label = tabs.find(t => t.f === screen)
  const ts = dataTime
    ? dataTime.toUTCString().slice(17,25) + ' UTC'
    : '---'

  return (
    <div className="status-bar">
      <span>
        <span style={{color:'var(--amber)'}}>CMD: </span>
        {lastCommand || '—'}
      </span>
      <span style={{display:'flex',gap:16}}>
        {label && (
          <span>
            <span style={{color:'var(--amber)'}}>SCREEN: </span>
            F{label.f} {label.label}
          </span>
        )}
        <span>
          <span style={{color:'var(--amber)'}}>DATA: </span>
          {ts}
        </span>
        <span style={{color:'var(--amber)'}}>SRC: YAHOO FINANCE / ALPACA</span>
      </span>
    </div>
  )
}
