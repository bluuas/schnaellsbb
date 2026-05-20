# schnaellSBB

schnaellSBB — run-for-it train transfers.

A small prototype that surfaces short, risky, or run-for-it train transfers for Swiss public transport (SBB).

Quick overview

- Frontend: a static React + Vite app in `web/` that fetches connection data from `https://transport.opendata.ch` and runs the graph/search in the browser.

Static hosting (Render.com)

1. Build and publish the static app. On Render, create a "Static Site" and point it to this repository. Set the build command to:

```bash
cd web && npm ci && npm run build
```

and set the publish directory to `web/dist`.

2. Locally you can run the dev server:

```bash
cd web
npm install
npm run dev
```

Build output

```bash
cd web
npm install
npm run build
# output in web/dist — serve as static files
```

Frontend (static-only option)

- The frontend can run fully client-side and call the public `transport.opendata.ch` API directly to compute connections in the browser; no backend is required for this mode.
- Date input: use `dd/mm/yyyy` (the app converts to ISO `YYYY-MM-DD` for the API). Time uses 24-hour format.

Development

```bash
cd web
npm install
npm run dev
```

Build static site

```bash
cd web
npm install
npm run build
# output in web/dist — serve as static files (Netlify, GitHub Pages, Render static sites)
```

Notes when running fully client-side

- CORS: the app calls `https://transport.opendata.ch` directly; this API allows CORS today but you should verify periodically.
- Rate limits: each client counts toward upstream limits; heavy usage may hit API limits.
- Performance: building graphs in the browser is fine for small queries but may be slow for large windows or low-end devices.
- Security: any future private keys cannot be stored client-side. For private features, use a backend.

Notes & limitations

- This is a prototype: the local graph builder creates transfer edges between any earlier and later event at the same station, which can produce optimistic/unrealistic transfers when platform or walking-time data is missing.
- Transfer edge creation is currently O(n^2) per station and may be slow for large result sets; optimizations (event deduplication, proximity pruning) are planned.
- The app displays short/non-guaranteed transfers — these are not guaranteed by SBB. Use `minTransferSeconds` to filter out too-short transfers if desired.

Next steps

- Improve path reconstruction to include platform numbers and trip names.
- Optimize the graph builder and add unit/integration tests (currently TODO).

If you want, I can update the frontend to request `useGraph=1` by default and highlight risky transfers. 
