// Keep our own copies of the Wikimedia Commons photos the trips use, with their
// credits. Wikimedia limits how often other sites may load its images, so photos
// linked directly sometimes come up blank. Run after adding a Commons photo:
//   npm run photos
// Safe to stop and re-run: it skips photos it already has and removes unused ones.
// Writes public/commons/*.webp and src/data/commons.json. Commit both.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import sharp from 'sharp';
import { parse } from 'yaml';

const API = process.env.COMMONS_API || 'https://commons.wikimedia.org/w/api.php';
const GAP = Number(process.env.COMMONS_GAP_MS ?? 1500);          // be polite: one download at a time
const HEADERS = { 'User-Agent': 'get-out-of-torbay/1.0 (https://github.com/OlavJo/get_out_of_torbay)' };
const OUT = 'public/commons', DATA = 'src/data/commons.json', TRIPS = 'src/content/trips';
// authors named only in the photo page's free text, which the API doesn't report
const AUTHORS = {
  'Kai-Iwi.JPG': 'Steffen Hillebrand', 'Karekare.jpg': 'Gadfium',
  'Maungatautari_Morning_Scene.JPG': 'Maungatautari Ecological Island Trust', 'Waitomo_Cave_Entrance_n.jpg': 'James Shook',
};
const wait = ms => new Promise(r => setTimeout(r, ms));

async function get(url) {
  for (let i = 0; ; i++) {
    const res = await fetch(url, { headers: HEADERS });
    if (res.ok) return res;
    if ((res.status !== 429 && res.status < 500) || i === 5) throw new Error(`HTTP ${res.status}`);
    const s = Math.min(300, Number(res.headers.get('retry-after')) || 10 * 2 ** i);
    console.log(`  asked to slow down (${res.status}), waiting ${s}s`);
    await wait(process.env.COMMONS_API ? 10 : s * 1000);
  }
}
const isCommons = r => r && !r.includes('/');
const spaced = r => r.replace(/_/g, ' ').normalize('NFC');
const text = html => (html || '').replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&nbsp;|&#160;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').replace(/ (?=[.,)])/g, '').trim();
const slug = r => r.replace(/\.\w+$/, '').normalize('NFD').replace(/[^\w]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase().slice(0, 60) + '-' + crypto.createHash('sha1').update(r).digest('hex').slice(0, 6);

// every Commons photo in use; big ones are shown full width
const big = new Set([JSON.parse(fs.readFileSync('src/data/site.json', 'utf8')).HERO]), used = new Set(big);
for (const f of fs.readdirSync(TRIPS).filter(f => f.endsWith('.yaml'))) {
  const t = parse(fs.readFileSync(path.join(TRIPS, f), 'utf8'));
  if (isCommons(t.hero)) big.add(t.hero);
  [t.hero, ...(t.gallery ?? []), ...t.stops.map(s => s.img), ...(t.lookFor ?? []).map(l => l.img)].filter(isCommons).forEach(r => used.add(r));
}

fs.mkdirSync(OUT, { recursive: true });
const data = fs.existsSync(DATA) ? JSON.parse(fs.readFileSync(DATA, 'utf8')) : {};
const save = () => fs.writeFileSync(DATA, JSON.stringify(Object.fromEntries(Object.entries(data).sort(([a], [b]) => (a < b ? -1 : 1))), null, 1) + '\n');
const file = (d, w) => path.join(OUT, `${d.slug}-${w}.webp`);
const have = r => data[r] && data[r].widths.every(w => fs.existsSync(file(data[r], w))) && (!big.has(r) || data[r].big);
for (const r of Object.keys(data)) if (!used.has(r)) delete data[r];

const todo = [...used].filter(r => !have(r)), problems = [];
console.log(`${used.size} photos in use, ${todo.length} to fetch`);
for (let i = 0; i < todo.length; i += 40) {
  const batch = todo.slice(i, i + 40), info = new Map();
  for (const width of [1280, 1920]) {
    const refs = batch.filter(r => big.has(r) === (width === 1920));
    if (!refs.length) continue;
    const q = new URLSearchParams({
      action: 'query', format: 'json', formatversion: '2', redirects: '1', prop: 'imageinfo', titles: refs.map(r => 'File:' + spaced(r)).join('|'),
      iiprop: 'url|size|extmetadata', iiurlwidth: String(width), iiextmetadatafilter: 'Artist|Attribution|LicenseShortName|LicenseUrl',
    });
    const { query } = await (await get(`${API}?${q}`)).json();
    const to = new Map([...(query.normalized ?? []), ...(query.redirects ?? [])].map(x => [x.from, x.to]));
    const pages = new Map(query.pages.map(p => [p.title, p.imageinfo?.[0]]));
    for (const r of refs) { let t = 'File:' + spaced(r); for (let n = 0; to.has(t) && n < 5; n++) t = to.get(t); info.set(r, pages.get(t)); }
  }
  for (const r of batch) {
    try {
      const ii = info.get(r); if (!ii) throw new Error('not found on Commons');
      const m = ii.extmetadata ?? {}, licence = text(m.LicenseShortName?.value);
      if (!licence) throw new Error('no licence given');
      const src = Buffer.from(await (await get(ii.thumburl || ii.url)).arrayBuffer());
      const w0 = (await sharp(src).rotate().toBuffer({ resolveWithObject: true })).info.width;
      const d = { slug: slug(r), widths: [...new Set((big.has(r) ? [480, 1280, 1920] : [480, 1280]).map(w => Math.min(w, w0)))], big: big.has(r) || undefined,
        author: text(m.Attribution?.value) || text(m.Artist?.value) || AUTHORS[r] || 'Unknown author', licence, licenceUrl: m.LicenseUrl?.value || undefined };
      for (const w of d.widths) await sharp(src).rotate().resize({ width: w }).webp({ quality: 74 }).toFile(file(d, w));
      data[r] = d; save();
      console.log(`  ok  ${r}`);
    } catch (e) { problems.push(`${r}: ${e.message}`); console.log(`  --  ${r}: ${e.message}`); }
    await wait(GAP);
  }
}
save();
const keep = new Set(Object.values(data).flatMap(d => d.widths.map(w => path.basename(file(d, w)))));
for (const f of fs.readdirSync(OUT)) if (!keep.has(f)) fs.unlinkSync(path.join(OUT, f));
console.log(`\n${Object.keys(data).length} of ${used.size} photos saved.`);
if (problems.length) { console.log(`${problems.length} still load from Wikimedia:\n  ${problems.join('\n  ')}`); process.exitCode = 1; }
