// client-side search (Dijkstra) for earliest arrivals
export function dijkstra(nodesById, edges, startMap, isGoal, maxResults = 5) {
  const dist = new Map();
  const prev = new Map();
  const visited = new Set();

  // priority queue as array
  const pq = [];
  function push(id, priority) { pq.push({ id, priority }); pq.sort((a, b) => a.priority - b.priority); }
  function pop() { return pq.shift(); }

  for (const id of nodesById.keys()) dist.set(id, Infinity);
  for (const [id, initial] of startMap.entries()) {
    dist.set(id, initial);
    push(id, initial);
  }

  const results = [];

  while (pq.length > 0 && results.length < maxResults) {
    const { id: uId } = pop();
    if (visited.has(uId)) continue;
    visited.add(uId);
    const uDist = dist.get(uId);
    const uNode = nodesById.get(uId);
    if (!uNode) continue;
    if (isGoal(uNode)) {
      // reconstruct path
      const path = [];
      let cur = uId;
      while (cur) {
        const node = nodesById.get(cur);
        if (!node) break;
        path.push(node);
        const p = prev.get(cur);
        cur = p && p.from;
      }
      path.reverse();
      results.push({ arrivalTime: uNode.time, durationMs: uDist, path });
    }

    const neigh = edges.get(uId) || [];
    for (const e of neigh) {
      const v = e.to;
      const alt = uDist + e.weight;
      if (alt < (dist.get(v) || Infinity)) {
        dist.set(v, alt);
        prev.set(v, { from: uId, edge: e });
        push(v, alt);
      }
    }
  }

  return results;
}

export function findEarliestArrivals(graph, fromStation, toStation, earliestTimeMs, maxResults = 5, minTransferSeconds = 0) {
  const { nodes, nodesById, edges, stationIndex } = graph;
  function normalize(s){ return (s||'').normalize ? s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase() : (s||'').toLowerCase(); }
  const fromNorm = normalize(fromStation);
  const toNorm = normalize(toStation);

  const startMap = new Map();
  // fuzzy match station keys
  const matchingFromKeys = Array.from(stationIndex.keys()).filter(k => k.includes(fromNorm));
  const fetchShift = Math.min(0, minTransferSeconds * 1000);
  const starts = matchingFromKeys.flatMap(k => (stationIndex.get(k) || [])).map(id => nodesById.get(id)).filter(n => n.time >= earliestTimeMs + fetchShift);
  for (const s of starts) startMap.set(s.id, s.time - earliestTimeMs);

  function isGoal(node){ return node.stationNormalized && node.stationNormalized.includes(toNorm); }

  const raw = dijkstra(nodesById, edges, startMap, isGoal, maxResults*3);
  const filtered = [];
  for (const r of raw) {
    let ok = true;
    for (let i=0;i+1<r.path.length;i++){
      const u = r.path[i];
      const v = r.path[i+1];
      const edgesFromU = edges.get(u.id) || [];
      const e = edgesFromU.find(x => x.to === v.id && x.type === 'transfer');
      if (e && e.weight < (minTransferSeconds*1000)) { ok = false; break }
    }
    if (ok) filtered.push(r);
    if (filtered.length>=maxResults) break;
  }
  return filtered.slice(0, maxResults);
}
