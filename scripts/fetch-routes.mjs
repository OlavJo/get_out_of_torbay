// Optional: fetch every trip's driving route from OSRM once and save it to
// src/data/routes.json, so pages draw real roads instantly instead of asking
// OSRM from each visitor's phone. Run with `npm run routes` and commit the file.
// Re-run after changing a trip's stops.
import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'yaml';

const dir = 'src/content/trips';
const { HOME } = JSON.parse(fs.readFileSync('src/data/site.json', 'utf8'));
const out = {};
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.yaml')).sort()) {
  const id = path.basename(f, '.yaml');
  const t = parse(fs.readFileSync(path.join(dir, f), 'utf8'));
  const pts = [HOME.ll, ...t.stops.filter(s => !s.side).map(s => s.ll)];
  const coords = pts.map(p => `${p[1].toFixed(5)},${p[0].toFixed(5)}`).join(';');
  const url = `https://router.project-osrm.org/route/v1/driving/${coords}?overview=full&geometries=geojson`;
  try {
    const j = await (await fetch(url)).json();
    const g = j.routes[0].geometry.coordinates;
    const cuts = [0]; let from = 0;
    for (const w of j.waypoints.slice(1)) {
      let best = from, bd = Infinity;
      for (let i = from; i < g.length; i++) { const d = (g[i][0] - w.location[0]) ** 2 + (g[i][1] - w.location[1]) ** 2; if (d < bd) { bd = d; best = i; } }
      cuts.push(best); from = best;
    }
    const step = Math.max(1, Math.floor(g.length / 1200));
    out[id] = cuts.slice(1).map((c, k) => g.slice(cuts[k], c + 1)
      .filter((_, i, a) => i % step === 0 || i === a.length - 1)
      .map(p => [+p[1].toFixed(5), +p[0].toFixed(5)]));
    console.log('ok   ', id, j.routes[0].legs.map(l => Math.round(l.duration / 60) + 'm').join(' '));
  } catch (e) { console.log('fail ', id, e.message); }
  await new Promise(r => setTimeout(r, 1100)); // be polite to the free OSRM server
}
fs.writeFileSync('src/data/routes.json', JSON.stringify(out));
console.log(`wrote src/data/routes.json (${Object.keys(out).length} trips)`);
