// buildGraph: convert upstream connections into a time-expanded graph
export function parseTime(t) {
  if (!t) return null;
  const ms = Date.parse(t);
  if (Number.isNaN(ms)) return null;
  return ms;
}

function normalizeStationName(s) {
  if (!s) return '';
  // normalize and strip diacritics
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

export function buildGraph(connections, minTransferMs = 0) {
  const nodes = [];
  const nodesById = new Map();
  const edges = new Map();
  const stationIndex = new Map();

  let idCounter = 0;
  function newId() { return String(idCounter++); }

  function addNode(station, time, meta) {
    const id = newId();
    const stationNormalized = normalizeStationName(station);
    const node = { id, station, stationNormalized, time, meta };
    nodes.push(node);
    nodesById.set(id, node);
    edges.set(id, []);
    const list = stationIndex.get(stationNormalized) || [];
    list.push(id);
    stationIndex.set(stationNormalized, list);
    return id;
  }

  connections.forEach((conn, ci) => {
    const sections = conn.sections || [];
    sections.forEach((sec, si) => {
      const dep = sec.departure;
      const arr = sec.arrival;
      if (!dep || !arr) return;
      const depStation = (dep.station && dep.station.name) || dep.station || '';
      const arrStation = (arr.station && arr.station.name) || arr.station || '';
      const depTime = parseTime(dep.departure || dep.time || dep.date);
      const arrTime = parseTime(arr.arrival || arr.time || arr.date);
      if (depTime == null || arrTime == null) return;

      const trainInfo = sec.journey ? {
        name: sec.journey.name || null,
        number: sec.journey.number || null,
        category: sec.journey.category || null,
        id: sec.journey.id || null
      } : null;

      const depPlatform = dep.platform || dep.platformName || null;
      const arrPlatform = arr.platform || arr.platformName || null;

      const depNode = addNode(depStation, depTime, { connectionIndex: ci, sectionIndex: si, kind: 'dep', trainInfo, platform: depPlatform });
      const arrNode = addNode(arrStation, arrTime, { connectionIndex: ci, sectionIndex: si, kind: 'arr', trainInfo, platform: arrPlatform });

      // ride edge
      edges.get(depNode).push({ to: arrNode, weight: arrTime - depTime, type: 'ride', trainInfo });
    });
  });

  // transfers at same station
  for (const [station, ids] of stationIndex.entries()) {
    const stationNodes = ids.map(id => nodesById.get(id)).sort((a, b) => a.time - b.time);
    for (let i = 0; i < stationNodes.length; i++) {
      const a = stationNodes[i];
      for (let j = 0; j < stationNodes.length; j++) {
        if (i === j) continue;
        const b = stationNodes[j];
        const timeDiff = b.time - a.time;
        if (timeDiff >= minTransferMs) {
          edges.get(a.id).push({ to: b.id, weight: timeDiff, type: 'transfer' });
        }
      }
    }
  }

  return { nodes, nodesById, edges, stationIndex };
}
