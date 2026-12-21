/* Leaflet maps. Each map element carries its data as JSON in data-json, and is
   only created when it scrolls near the screen, so phones don't download
   tiles for maps nobody looks at. */
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

type Stop = { name: string; ll: [number, number]; type: string; walk?: string; note?: string; side?: boolean; approx?: boolean; img?: string; thumb?: string; dir: string; typeLabel: string };
type TripData = { id: string; col: string; home: [number, number]; stops: Stop[]; legs?: [number, number][]; route?: [number, number][][] | null; names: string[] };
type OvTrip = { id: string; n: number; title: string; tagline: string; col: string; ll: [number, number]; thumb: string; kind: string; region: string; first: string };

const MUSTARD = '#d4a72c';
const TILES = {
  dark: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
  darkLabels: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
  topo: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
  sat: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
};
const ESRI = 'Basemap &copy; Esri, HERE, Garmin, &copy; OpenStreetMap contributors';
const layer = (k: 'dark' | 'topo' | 'sat') =>
  k === 'dark' ? L.layerGroup([L.tileLayer(TILES.dark, { maxZoom: 16, attribution: ESRI }), L.tileLayer(TILES.darkLabels, { maxZoom: 16 })])
  : k === 'topo' ? L.tileLayer(TILES.topo, { subdomains: 'abc', maxZoom: 17, attribution: '&copy; OpenStreetMap, <a href="https://opentopomap.org">OpenTopoMap</a> (CC-BY-SA)' })
  : L.tileLayer(TILES.sat, { maxZoom: 19, attribution: 'Imagery &copy; Esri, Maxar, Earthstar Geographics' });

const esc = (s = '') => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const numIcon = (n: number, col: string, s: Partial<Stop> = {}, hot = false) =>
  L.divIcon({ className: '', html: `<div class="mk ${s.side ? 'side' : ''} ${s.approx ? 'approx' : ''} ${hot ? 'hot' : ''}" style="background:${col};color:${s.side ? col : '#04110f'}">${n}</div>`, iconSize: [26, 26], iconAnchor: [13, 13] });
const homeIcon = () => L.divIcon({ className: '', html: '<div class="home-mk"></div>', iconSize: [16, 16], iconAnchor: [8, 8] });
const fmtDur = (s: number) => { const m = Math.round(s / 60); if (m < 60) return m + ' min'; const h = Math.floor(m / 60), r = m % 60; return r ? `${h} h ${String(r).padStart(2, '0')}` : `${h} h`; };

function stopPopup(s: Stop, i: number) {
  return `<div class="pop">${s.thumb ? `<div class="pimg" style="background-image:url('${s.thumb}')"></div>` : ''}
    <div class="pb"><b>${i + 1}. ${esc(s.name)}</b><div class="w">${esc(s.typeLabel)}${s.walk ? ' · ' + esc(s.walk) : ''}</div>
    ${s.note ? `<div>${esc(s.note)}</div>` : ''}<a href="${s.dir}" target="_blank" rel="noopener">Directions ↗</a></div></div>`;
}

function whenVisible(el: Element, fn: () => void) {
  if (!('IntersectionObserver' in window)) return fn();
  const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); fn(); } }, { rootMargin: '300px' });
  io.observe(el);
}

function fullscreenToggle(box: HTMLElement, m: L.Map) {
  const b = box.querySelector<HTMLButtonElement>('.fullbtn');
  if (!b) return;
  const set = (on: boolean) => { box.classList.toggle('full', on); b.textContent = on ? 'Close map' : 'Full screen'; document.body.style.overflow = on ? 'hidden' : ''; setTimeout(() => m.invalidateSize(), 60); };
  b.addEventListener('click', () => set(!box.classList.contains('full')));
  addEventListener('keydown', e => { if (e.key === 'Escape' && box.classList.contains('full')) set(false); });
}

/* ---------- driving route via OSRM, cached per browser ---------- */
async function fetchRoute(pts: [number, number][]): Promise<[number, number][][]> {
  const coords = pts.map(p => p[1].toFixed(5) + ',' + p[0].toFixed(5)).join(';');
  const key = 'route3:' + coords;
  try { const c = localStorage.getItem(key); if (c) return JSON.parse(c); } catch {}
  const r = await fetch(`https://router.project-osrm.org/route/v1/driving/${coords}?overview=full&geometries=geojson&steps=false&annotations=false`);
  const j = await r.json();
  // OSRM returns one line; split it at each waypoint so every leg can be styled
  const g: [number, number][] = j.routes[0].geometry.coordinates;
  const cuts = [0]; let from = 0;
  for (const w of j.waypoints.slice(1)) {
    let best = from, bd = Infinity;
    for (let i = from; i < g.length; i++) { const d = (g[i][0] - w.location[0]) ** 2 + (g[i][1] - w.location[1]) ** 2; if (d < bd) { bd = d; best = i; } }
    cuts.push(best); from = best;
  }
  const step = Math.max(1, Math.floor(g.length / 1500));
  const legs = cuts.slice(1).map((c, k) => g.slice(cuts[k], c + 1).filter((_, i, a) => i % step === 0 || i === a.length - 1).map(p => [+p[1].toFixed(5), +p[0].toFixed(5)] as [number, number]));
  try { localStorage.setItem(key, JSON.stringify(legs)); } catch {}
  return legs;
}

function routeMap(box: HTMLElement, t: TripData) {
  const el = box.querySelector<HTMLElement>('.m')!, state = box.querySelector('.state');
  const m = L.map(el, { zoomControl: true, scrollWheelZoom: false, zoomSnap: 0.25 });
  layer('dark').addTo(m);
  const route = t.stops.filter(s => !s.side);
  const pts: [number, number][] = [t.home, ...route.map(s => s.ll)];
  const fit = () => m.fitBounds(L.latLngBounds(pts).pad(0.12));
  fit();
  L.marker(t.home, { icon: homeIcon(), zIndexOffset: 500 }).addTo(m).bindTooltip('<b>Torbay</b> · start of every trip', { className: 'tl', direction: 'top', offset: [0, -10] });
  t.stops.forEach((s, i) => L.marker(s.ll, { icon: numIcon(i + 1, t.col, s) }).addTo(m).bindPopup(stopPopup(s, i), { maxWidth: 260 }));

  const group = L.layerGroup().addTo(m);
  const lines: L.Polyline[] = [];
  const rows = document.querySelectorAll<HTMLElement>(`[data-legs="${t.id}"] .leg`);
  const hot = (k: number, on: boolean) => {
    const l = lines[k]; if (!l) return;
    l.setStyle({ weight: on ? 7.5 : 4.5 }); if (on) l.bringToFront();
    rows[k]?.classList.toggle('hot', on);
  };
  const draw = (legs: [number, number][][], dashed: boolean) => {
    group.clearLayers(); lines.length = 0;
    legs.forEach((ll, k) => {
      const first = k === 0;
      group.addLayer(L.polyline(ll, { color: '#000', weight: 8, opacity: 0.3, interactive: false }));
      const line = L.polyline(ll, { color: first ? MUSTARD : t.col, weight: 4.5, opacity: 0.95, dashArray: dashed ? '6 8' : first ? '10 6' : undefined });
      const lg = t.legs?.[k];
      line.bindTooltip(`<b>Leg ${k + 1}</b> · ${esc(t.names[k])} → ${esc(t.names[k + 1])}${lg ? '<br>' + fmtDur(lg[0]) + ' · ' + Math.round(lg[1] / 1000) + ' km' : ''}`, { className: 'tl', sticky: true });
      line.on('mouseover', () => hot(k, true)).on('mouseout', () => hot(k, false));
      group.addLayer(line); lines.push(line);
    });
  };
  draw(pts.slice(1).map((p, k) => [pts[k], p]), true);
  rows.forEach((r, k) => {
    r.addEventListener('mouseenter', () => hot(k, true));
    r.addEventListener('mouseleave', () => hot(k, false));
    r.addEventListener('click', () => { const l = lines[k]; if (l) { box.scrollIntoView({ behavior: 'smooth', block: 'center' }); m.flyToBounds(l.getBounds().pad(0.2), { duration: 0.8 }); } });
  });
  const ok = (legs: [number, number][][]) => { if (legs.length !== pts.length - 1) throw new Error('mismatch'); draw(legs, false); if (state) state.textContent = 'Route: OSRM / OpenStreetMap'; };
  if (t.route) ok(t.route);
  else fetchRoute(pts).then(ok).catch(() => { if (state) state.textContent = 'Straight lines: road route unavailable'; });
  fullscreenToggle(box, m);
  box.querySelector('[data-reset]')?.addEventListener('click', fit);
}

function localMap(box: HTMLElement, t: TripData) {
  const el = box.querySelector<HTMLElement>('.m')!;
  const m = L.map(el, { zoomControl: true, scrollWheelZoom: false, zoomSnap: 0.25 });
  const layers = { topo: layer('topo'), sat: layer('sat'), dark: layer('dark') };
  layers.topo.addTo(m);
  let bad = 0, good = 0;
  (layers.topo as L.TileLayer).on('tileload', () => good++).on('tileerror', () => {
    if (++bad === 4 && good === 0 && m.hasLayer(layers.topo)) switchTo('sat'); // OpenTopoMap is sometimes slow; fall back to satellite
  });
  const markers = t.stops.map((s, i) => L.marker(s.ll, { icon: numIcon(i + 1, t.col, s) }).addTo(m).bindPopup(stopPopup(s, i), { maxWidth: 260 }));
  L.polyline(t.stops.filter(s => !s.side).map(s => s.ll), { color: t.col, weight: 2, opacity: 0.5, dashArray: '2 7', interactive: false }).addTo(m);
  const fit = () => m.fitBounds(L.latLngBounds(t.stops.map(s => s.ll)).pad(0.18), { maxZoom: 14 });
  fit();
  const btns = box.querySelectorAll<HTMLButtonElement>('[data-layer]');
  function switchTo(k: keyof typeof layers) {
    Object.values(layers).forEach(l => m.removeLayer(l)); layers[k].addTo(m);
    btns.forEach(b => b.classList.toggle('on', b.dataset.layer === k));
  }
  btns.forEach(b => b.addEventListener('click', () => switchTo(b.dataset.layer as keyof typeof layers)));
  // stop cards <-> markers
  document.querySelectorAll<HTMLElement>(`[data-stops="${t.id}"] .stop`).forEach(card => {
    const i = +card.dataset.i!, mk = markers[i], s = t.stops[i];
    card.addEventListener('mouseenter', () => mk.setIcon(numIcon(i + 1, t.col, s, true)));
    card.addEventListener('mouseleave', () => mk.setIcon(numIcon(i + 1, t.col, s)));
    card.querySelector('[data-show]')?.addEventListener('click', () => {
      box.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setTimeout(() => { m.flyTo(mk.getLatLng(), Math.max(m.getZoom(), 13), { duration: 0.8 }); mk.openPopup(); }, 350);
    });
  });
  fullscreenToggle(box, m);
  box.querySelector('[data-reset]')?.addEventListener('click', fit);
}

export function initTripMaps() {
  document.querySelectorAll<HTMLElement>('.mapbox[data-map]').forEach(box => {
    const t = JSON.parse(box.dataset.json!) as TripData;
    whenVisible(box, () => (box.dataset.map === 'route' ? routeMap : localMap)(box, t));
  });
}

export function initOverview() {
  const box = document.querySelector<HTMLElement>('.mapbox[data-map="overview"]');
  if (!box) return;
  const { home, trips } = JSON.parse(box.dataset.json!) as { home: [number, number]; trips: OvTrip[] };
  whenVisible(box, () => {
    const m = L.map(box.querySelector<HTMLElement>('.m')!, { zoomControl: true, scrollWheelZoom: false, zoomSnap: 0.25 });
    layer('dark').addTo(m);
    // straight-line rings from home, as in the deck
    [100, 200, 300].forEach(km => {
      L.circle(home, { radius: km * 1000, color: MUSTARD, weight: 1, opacity: 0.35, fill: false, dashArray: '3 6', interactive: false }).addTo(m);
      L.marker([home[0] - km / 111, home[1]], { icon: L.divIcon({ className: '', html: `<span style="font:11px var(--mono);color:${MUSTARD};opacity:.7;white-space:nowrap">${km} km</span>`, iconSize: [50, 14], iconAnchor: [25, 7] }), interactive: false }).addTo(m);
    });
    L.marker(home, { icon: homeIcon(), zIndexOffset: 1000 }).addTo(m).bindTooltip('<b>Torbay</b> · home', { className: 'tl', direction: 'top', offset: [0, -10] });
    const mk: Record<string, L.Marker> = {};
    trips.forEach(t => {
      mk[t.id] = L.marker(t.ll, { icon: numIcon(t.n, t.col), title: t.title }).addTo(m)
        .bindPopup(`<div class="pop"><div class="pimg" style="background-image:url('${t.thumb}')"></div><div class="pb"><b>${t.n}. ${esc(t.title)}</b><div class="w">${esc(t.kind)} · ${esc(t.first)} to the first stop</div><div>${esc(t.tagline)}</div><a href="/trips/${t.id}/">Open trip →</a></div></div>`, { maxWidth: 260 });
    });
    const all = L.latLngBounds([home, ...trips.map(t => t.ll)]);
    m.fitBounds(all.pad(0.08));
    fullscreenToggle(box, m);
    box.querySelector('[data-reset]')?.addEventListener('click', () => m.fitBounds(all.pad(0.08)));
    // filter chips also filter markers
    addEventListener('tripfilter', ((e: CustomEvent<Set<string>>) => {
      trips.forEach(t => { const on = e.detail.has(t.id); if (on && !m.hasLayer(mk[t.id])) mk[t.id].addTo(m); if (!on) m.removeLayer(mk[t.id]); });
    }) as EventListener);
  });
}
