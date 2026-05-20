# schnaellSBB

schnaellSBB — run-for-it train transfers.

A small prototype that surfaces short, risky, or run-for-it train transfers for Swiss public transport (SBB).

Quick overview

- Frontend: a static React + Vite app at the repo root that fetches connection data from `https://transport.opendata.ch` and runs the graph/search in the browser.
- No backend required — everything runs client-side.

Development

```bash
npm install
npm run dev
```

Build static site

```bash
npm ci && npm run build
# output in dist/ — serve as static files
```

Static hosting (Render.com)

A `render.yaml` is included. Render is configured to:

- Build command: `npm ci && npm run build`
- Publish directory: `dist`

To deploy manually, create a "Static Site" on Render pointing to this repository with the settings above.

How it works

1. The user enters origin, destination, date, and time. Station names are autocompleted via debounced calls to the `transport.opendata.ch` locations endpoint (results cached in `localStorage` for 24 h).
2. Up to 16 connections are fetched from `transport.opendata.ch`. Connections from each intermediate transfer station to the destination are fetched additionally to enrich the graph.
3. A time-expanded graph is built client-side (`src/lib/buildGraph.js`) and searched with Dijkstra (`src/lib/search.js`).
4. The 3 fastest results are displayed. Connections with a transfer below the `Min transfer` threshold are labelled **RISKY**.

Inputs

- **Date**: `dd/mm/yyyy` (the app converts to ISO `YYYY-MM-DD` for the API). Pre-filled with today.
- **Time**: 24-hour `HH:MM`. Pre-filled with the current time.
- **Min transfer (s)**: minimum transfer time in seconds. Set to a negative value to surface "run-for-it" connections that depart before you arrive.

Notes & limitations

- This is a prototype: the graph builder creates transfer edges between any earlier and later event at the same station, which can produce optimistic/unrealistic transfers when platform or walking-time data is missing.
- Transfer edge creation is O(n²) per station and may be slow for large result sets.
- The app calls `https://transport.opendata.ch` directly; verify CORS support periodically.
- Rate limits: each client counts toward upstream API limits.
- Short/risky transfers are not guaranteed by SBB.

Next steps

- Improve path reconstruction to include platform numbers and trip names.
- Add unit/integration tests for the graph builder and search.

