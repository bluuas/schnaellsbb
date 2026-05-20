import React, { useState } from 'react'

function fmtTime(ms) {
  try {
    return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })
  } catch (e) { return '-' }
}

function fmtDuration(ms) {
  if (ms == null) return '-'
  const sign = ms < 0 ? '-' : ''
  const totalSec = Math.round(Math.abs(ms) / 1000)
  const h = Math.floor(totalSec / 3600)
  const m = Math.floor((totalSec % 3600) / 60)
  const s = totalSec % 60
  let res
  if (h > 0) res = [h + 'h', m > 0 ? m + "'" : null, s > 0 ? s + '"' : null].filter(Boolean).join(' ')
  else if (m > 0) res = [m + "'", s > 0 ? s + '"' : null].filter(Boolean).join(' ')
  else res = s + '"'
  return sign + res
}

function transferClass(dt) {
  if (dt < 0) return 'trf-neg'
  if (dt < 3 * 60 * 1000) return 'trf-short'
  return 'trf-ok'
}

function platform(node) {
  return node && node.meta && node.meta.platform ? `Pl.\u00a0${node.meta.platform}` : ''
}

export default function ItineraryList({ results, minTransferSeconds }) {
  const [expandedMap, setExpandedMap] = useState({})
  if (!results || results.length === 0) return <div className="no-results">No results found.</div>

  return (
    <div className="itinerary-list">
      {results.map((r, i) => {
        const expanded = !!expandedMap[i]
        const first = r.path[0]
        const last = r.path[r.path.length - 1]
        let transfers = 0
        let anyRisk = false
        const legs = []

        for (let idx = 0; idx + 1 < r.path.length; idx++) {
          const cur = r.path[idx]
          const nxt = r.path[idx + 1]
          if (cur.station === nxt.station) {
            const dt = nxt.time - cur.time
            transfers++
            legs.push({ type: 'transfer', dt, depNode: cur, arrNode: nxt })
            if (dt < minTransferSeconds * 1000) anyRisk = true
          } else {
            legs.push({ type: 'ride', depNode: cur, arrNode: nxt })
          }
        }

        return (
          <div key={i} className={`itin-card${anyRisk ? ' risky' : ''}`}>

            {/* header: badges + chevron */}
            <div className="itin-header">
              <span className="itin-duration">{fmtDuration(r.durationMs)}</span>
              <span className="itin-transfers">{transfers} transfer{transfers !== 1 ? 's' : ''}</span>
              {anyRisk && <span className="itin-risky">RISKY</span>}
              <span className="itin-timerange">{fmtTime(first.time)} → {fmtTime(last.time)}</span>
              <button
                className={`itin-chevron${expanded ? ' open' : ''}`}
                aria-expanded={expanded}
                aria-label={expanded ? 'Collapse' : 'Expand'}
                onClick={() => setExpandedMap(prev => ({ ...prev, [i]: !prev[i] }))}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="M6 9l6 6 6-6" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              </button>
            </div>

            {/* collapsed: inline legs summary */}
            {!expanded && (
              <div className="itin-summary">
                {legs.map((l, idx) =>
                  l.type === 'ride' ? (
                    <span key={idx} className="itin-leg-ride">
                      {l.depNode.station} → {l.arrNode.station}
                      <span className="itin-leg-times"> ({fmtTime(l.depNode.time)}–{fmtTime(l.arrNode.time)})</span>
                    </span>
                  ) : (
                    <span key={idx} className={`itin-leg-transfer ${transferClass(l.dt)}`}>⇄ ({fmtDuration(l.dt)})</span>
                  )
                )}
              </div>
            )}

            {/* expanded: one line per stop */}
            {expanded && (
              <div className="itin-expanded">
                {legs.map((l, idx) =>
                  l.type === 'ride' ? (
                    <div key={idx} className="itin-ride-block">
                      <div className="itin-stop itin-stop-dep">
                        <span className="itin-stop-time">{fmtTime(l.depNode.time)}</span>
                        <span className="itin-stop-platform">{platform(l.depNode)}</span>
                        <span className="itin-stop-station">{l.depNode.station}</span>
                      </div>
                      <div className="itin-stop itin-stop-arr">
                        <span className="itin-stop-time">{fmtTime(l.arrNode.time)}</span>
                        <span className="itin-stop-platform">{platform(l.arrNode)}</span>
                        <span className="itin-stop-station">{l.arrNode.station}</span>
                      </div>
                    </div>
                  ) : (
                    <div key={idx} className={`itin-transfer-row ${transferClass(l.dt)}`}>⇄ {fmtDuration(l.dt)}</div>
                  )
                )}
              </div>
            )}

          </div>
        )
      })}
    </div>
  )
}
