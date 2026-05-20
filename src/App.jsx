import React, { useState, useRef, useEffect } from 'react'
import ItineraryList from './components/ItineraryList'
import { buildGraph } from './lib/buildGraph'
import { findEarliestArrivals } from './lib/search'

export default function App() {
  const [from, setFrom] = useState('Zurich')
  const [to, setTo] = useState('Bern')
  const [fromSuggestions, setFromSuggestions] = useState([])
  const [toSuggestions, setToSuggestions] = useState([])
  const fromTimerRef = useRef(null)
  const toTimerRef = useRef(null)
  const [fromSelectedIndex, setFromSelectedIndex] = useState(-1)
  const [toSelectedIndex, setToSelectedIndex] = useState(-1)
    // prefill date with today in dd/mm/yyyy for visible input
    function todayDdMmYyyy() {
      const d = new Date()
      const dd = String(d.getDate()).padStart(2, '0')
      const mm = String(d.getMonth() + 1).padStart(2, '0')
      const yyyy = d.getFullYear()
      return `${dd}/${mm}/${yyyy}`
    }

    const [date, setDate] = useState(todayDdMmYyyy())
    // time as HH:MM (24h) string, prefilled with current time
    function nowHHMM() { const d=new Date(); return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0') }
    const [time, setTime] = useState(nowHHMM())
  const [minTransferInput, setMinTransferInput] = useState('0')
  const minTransferSeconds = parseInt(minTransferInput, 10) || 0
  const [results, setResults] = useState(null)
  const [loading, setLoading] = useState(false)

  function toIsoDate(val) {
    // if already ISO YYYY-MM-DD
    if (!val) return ''
    if (/^\d{4}-\d{2}-\d{2}$/.test(val)) return val
    const m = val.match(/^(\d{2})\/(\d{2})\/(\d{4})$/)
    if (!m) return ''
    const [, dd, mm, yyyy] = m
    return `${yyyy}-${mm}-${dd}`
  }

  const hiddenDateRef = useRef(null)
  function openNativeDatePicker() {
    try {
      if (hiddenDateRef.current) {
        // preferred where available
        if (typeof hiddenDateRef.current.showPicker === 'function') hiddenDateRef.current.showPicker()
        else hiddenDateRef.current.click()
      }
    } catch (e) { /* ignore */ }
  }

  // fetch station suggestions (debounced)
  async function fetchStationSuggestions(query, setter) {
    if (!query || query.length < 2) { setter([]); return }
    try {
      // simple localStorage cache to avoid repeated network calls
      const cacheKey = 'station_suggestions_v1:' + query.toLowerCase()
      const cached = localStorage.getItem(cacheKey)
      if (cached) {
        try {
          const parsed = JSON.parse(cached)
          const age = Date.now() - (parsed.ts || 0)
          if (age < 24 * 3600 * 1000 && Array.isArray(parsed.names)) { setter(parsed.names); return }
        } catch (e) { /* ignore parse errors */ }
      }
      const url = `https://transport.opendata.ch/v1/locations?query=${encodeURIComponent(query)}`
      const resp = await fetch(url)
      const data = await resp.json()
      const items = data.stations || data.locations || []
      // filter to likely transport stops: station/stop/products containing train/bus and avoid POIs/addresses
      const filtered = (items || []).filter(it => {
        // transport.opendata.ch stations often include an `icon` (train/bus/tram)
        if (it.icon && ['train','bus','tram','coach','bus-stop'].includes(String(it.icon).toLowerCase())) return true
        // numeric station ids are usually official stops (e.g. 8503000)
        if (it.id && String(it.id).match(/^\d{4,}$/)) return true
        // fallback: include if name exists and coordinate present
        if (it.name && it.coordinate) return true
        return false
      })
      const names = filtered.map(s => s.name).filter(Boolean)
      const unique = Array.from(new Set(names)).slice(0, 10)
      try { localStorage.setItem(cacheKey, JSON.stringify({ ts: Date.now(), names: unique })) } catch (e) {}
      setter(unique)
    } catch (err) {
      setter([])
    }
  }

  function scheduleFetchFrom(query) {
    if (fromTimerRef.current) clearTimeout(fromTimerRef.current)
    fromTimerRef.current = setTimeout(()=>fetchStationSuggestions(query, setFromSuggestions), 250)
  }
  function scheduleFetchTo(query) {
    if (toTimerRef.current) clearTimeout(toTimerRef.current)
    toTimerRef.current = setTimeout(()=>fetchStationSuggestions(query, setToSuggestions), 250)
  }

  function chooseFromSuggestion(name) { setFrom(name); setFromSuggestions([]); setFromSelectedIndex(-1) }
  function chooseToSuggestion(name) { setTo(name); setToSuggestions([]); setToSelectedIndex(-1) }

  function handleFromKeyDown(e) {
    if (!fromSuggestions || fromSuggestions.length === 0) return
    if (e.key === 'ArrowDown') { e.preventDefault(); setFromSelectedIndex(i => Math.min((i<0?0:i+1), fromSuggestions.length-1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setFromSelectedIndex(i => Math.max((i<0?fromSuggestions.length-1:i-1), 0)) }
    else if (e.key === 'Enter') { e.preventDefault(); if (fromSelectedIndex >= 0) chooseFromSuggestion(fromSuggestions[fromSelectedIndex]) }
    else if (e.key === 'Escape') { setFromSuggestions([]); setFromSelectedIndex(-1) }
  }

  function handleToKeyDown(e) {
    if (!toSuggestions || toSuggestions.length === 0) return
    if (e.key === 'ArrowDown') { e.preventDefault(); setToSelectedIndex(i => Math.min((i<0?0:i+1), toSuggestions.length-1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setToSelectedIndex(i => Math.max((i<0?toSuggestions.length-1:i-1), 0)) }
    else if (e.key === 'Enter') { e.preventDefault(); if (toSelectedIndex >= 0) chooseToSuggestion(toSuggestions[toSelectedIndex]) }
    else if (e.key === 'Escape') { setToSuggestions([]); setToSelectedIndex(-1) }
  }

  async function handleSearch(e) {
    e.preventDefault()
    setLoading(true)
    try {
      // compute earliestTimeMs from date+time or now
      const iso = toIsoDate(date)
      let earliestTimeMs = Date.now()
      if (iso && time) {
        const t = Date.parse(iso + 'T' + time)
        if (!Number.isNaN(t)) earliestTimeMs = t
      } else if (time) {
        const today = new Date()
        const parts = time.split(':')
        if (parts.length >= 2) {
          today.setHours(parseInt(parts[0], 10))
          today.setMinutes(parseInt(parts[1], 10))
          today.setSeconds(0)
          earliestTimeMs = today.getTime()
        }
      }
      // when minTransferSeconds is negative, shift query window earlier to fetch "run for it" connections
      const fetchShift = Math.min(0, minTransferSeconds * 1000)
      const fetchDate = new Date(earliestTimeMs + fetchShift)
      const fetchIso = fetchDate.toISOString().slice(0, 10)
      const fetchHHMM = String(fetchDate.getHours()).padStart(2, '0') + ':' + String(fetchDate.getMinutes()).padStart(2, '0')
      const params = new URLSearchParams({ from, to, limit: '16' })
      params.set('date', fetchIso)
      params.set('time', fetchHHMM)

      // fetch upstream connections directly from transport.opendata.ch
      const upstreamUrl = `https://transport.opendata.ch/v1/connections?${params.toString()}`
      const resp = await fetch(upstreamUrl)
      const data = await resp.json()

      // build graph client-side and run search locally
      const connections = data.connections || []

      // enrich: also fetch connections from each intermediate transfer station to the destination
      // so the graph contains all legs available at those stations (not just what the end-to-end planner returns)
      const midStations = new Set()
      for (const conn of connections) {
        const secs = conn.sections || []
        for (let i = 0; i + 1 < secs.length; i++) {
          const arrName = secs[i].arrival?.station?.name
          if (arrName) midStations.add(arrName)
        }
      }
      const enriched = await Promise.all(Array.from(midStations).map(async station => {
        let arrMs = Infinity
        for (const conn of connections) {
          for (const sec of conn.sections || []) {
            if (sec.arrival?.station?.name === station) {
              const pt = Date.parse(sec.arrival.arrival || sec.arrival.time || '')
              if (!isNaN(pt) && pt < arrMs) arrMs = pt
            }
          }
        }
        const t = (arrMs === Infinity ? earliestTimeMs : arrMs) + fetchShift
        const ed = new Date(t)
        const ep = new URLSearchParams({ from: station, to, limit: '8' })
        ep.set('date', ed.toISOString().slice(0, 10))
        ep.set('time', String(ed.getHours()).padStart(2, '0') + ':' + String(ed.getMinutes()).padStart(2, '0'))
        try {
          const er = await fetch(`https://transport.opendata.ch/v1/connections?${ep.toString()}`)
          const ej = await er.json()
          return ej.connections || []
        } catch { return [] }
      }))
      const allConnections = [...connections, ...enriched.flat()]
      const graph = buildGraph(allConnections, minTransferSeconds * 1000)

      let resultsLocal = findEarliestArrivals(graph, from, to, earliestTimeMs, parseInt(16,10) || 5, minTransferSeconds)
      // keep only the 3 fastest (shortest duration)
      resultsLocal = (resultsLocal || []).slice().sort((a,b) => (a.durationMs || 0) - (b.durationMs || 0)).slice(0,3)
      setResults({ source: 'transport.opendata.ch', searchResults: resultsLocal })
    } catch (err) {
      console.error(err)
      setResults({ error: String(err) })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="container">
      <h1 className="app-title">schnaellSBB<span className="app-subtitle">run-for-it train transfers</span></h1>
      <form onSubmit={handleSearch} className="searchForm">
        <label>
          <span className="field-label">From</span>
          <input aria-controls="from-suggestions" aria-expanded={fromSuggestions.length>0} value={from} onKeyDown={handleFromKeyDown} onChange={e=>{ setFrom(e.target.value); scheduleFetchFrom(e.target.value) }} autoComplete="off" />
          {fromSuggestions.length>0 && (
            <ul id="from-suggestions" role="listbox" className="suggestions">
              {fromSuggestions.map((s,idx)=> (
                <li id={`from-sugg-${idx}`} role="option" aria-selected={fromSelectedIndex===idx} key={idx} className={fromSelectedIndex===idx? 'selected':''} onMouseDown={(ev)=>{ ev.preventDefault(); chooseFromSuggestion(s) }}>{s}</li>
              ))}
            </ul>
          )}
        </label>
        <label>
          <span className="field-label">To</span>
          <input aria-controls="to-suggestions" aria-expanded={toSuggestions.length>0} value={to} onKeyDown={handleToKeyDown} onChange={e=>{ setTo(e.target.value); scheduleFetchTo(e.target.value) }} autoComplete="off" />
          {toSuggestions.length>0 && (
            <ul id="to-suggestions" role="listbox" className="suggestions">
              {toSuggestions.map((s,idx)=> (
                <li id={`to-sugg-${idx}`} role="option" aria-selected={toSelectedIndex===idx} key={idx} className={toSelectedIndex===idx? 'selected':''} onMouseDown={(ev)=>{ ev.preventDefault(); chooseToSuggestion(s) }}>{s}</li>
              ))}
            </ul>
          )}
        </label>
        <label>
          <span className="field-label">Date</span>
          <input placeholder="DD/MM/YYYY" value={date} onChange={e=>setDate(e.target.value)} onClick={openNativeDatePicker} />
          <input ref={hiddenDateRef} type="date" value={toIsoDate(date) || ''} onChange={e=>{ const iso=e.target.value; if (iso) { const d=new Date(iso); setDate(String(d.getDate()).padStart(2,'0')+'/'+ String(d.getMonth()+1).padStart(2,'0') + '/' + d.getFullYear()) }}} style={{position:'absolute',left:'-9999px',width:1,height:1}} />
        </label>
        <label>
          <span className="field-label">Time</span>
          <div className="time-row">
            <input placeholder="HH:MM" value={time} onChange={e=>setTime(e.target.value)} />
            <button type="button" className="now-btn" onClick={()=>{ const d=new Date(); setTime(String(d.getHours()).padStart(2,'0')+':' + String(d.getMinutes()).padStart(2,'0')) }}>Now</button>
          </div>
        </label>
        <label>
          <span className="field-label">Min transfer (s)</span>
          <input type="text" inputMode="numeric" value={minTransferInput} onChange={e=>setMinTransferInput(e.target.value)} />
        </label>
        <div className="actions"><button type="submit" disabled={loading}>{loading? 'Searching...':'Search'}</button></div>
      </form>

      <div className="results">
        {results && results.error && <div className="error">Error: {String(results.error)}</div>}
        {results && results.searchResults && <ItineraryList results={results.searchResults} minTransferSeconds={minTransferSeconds} />}
      </div>
      <footer className="app-footer">
        <a href="https://github.com/bluuas/schnaellsbb" target="_blank" rel="noopener noreferrer" aria-label="GitHub repository">
          <svg height="20" width="20" viewBox="0 0 16 16" aria-hidden="true" fill="currentColor">
            <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/>
          </svg>
        </a>
      </footer>
    </div>
  )
}
