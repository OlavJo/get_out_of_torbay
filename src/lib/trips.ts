import { getCollection, type CollectionEntry } from 'astro:content';
import site from '../data/site.json';
import commonsData from '../data/commons.json';
import { isOwn, ownPhotos, ownPhoto, ownSizes, ownCaption } from './own-photos';

export const HOME = site.HOME as { name: string; ll: [number, number] };
export const REGIONS = site.REGIONS as Record<string, { label: string; sub: string; color: string }>;

export type Trip = CollectionEntry<'trips'>['data'] & {
  id: string; n: number; col: string; route: CollectionEntry<'trips'>['data']['stops'];
  firstSec?: number; totSec?: number; totM?: number; pics: string[];
};

export const KIND: Record<string, string> = { day: 'Day trip', overnight: 'Overnight', stretch: 'Stretch trip' };
export const TYPE: Record<string, string> = {
  walk: 'Walk', falls: 'Waterfall', beach: 'Beach / swim', view: 'Lookout', culture: 'Culture & history',
  food: 'Food stop', cave: 'Cave', hot: 'Hot water', garden: 'Garden', ride: 'Ride', animals: 'Wildlife', town: 'Town',
};
export const CATCOL: Record<string, string> = { Culture: '#2dd4bf', Geology: '#4fc1ff', Nature: '#5eead4', Story: '#93c5fd', Tip: '#f5c26b' };

let cache: Trip[] | null = null;
export async function getTrips(): Promise<Trip[]> {
  if (cache) return cache;
  const entries = (await getCollection('trips')).sort((a, b) => a.data.order - b.data.order);
  cache = entries.map((e, i) => {
    const t = { ...e.data, gallery: [...new Set([...ownPhotos(e.id), ...e.data.gallery])] };
    const route = t.stops.filter(s => !s.side);
    const legs = t.legs ?? [];
    const pics = [...new Set([t.hero, ...t.gallery, ...t.stops.map(s => s.img), ...t.lookFor.map(l => l.img)].filter(Boolean) as string[])];
    return {
      ...t, id: e.id, n: i + 1, col: REGIONS[t.region]?.color ?? '#2dd4bf', route, pics,
      firstSec: legs[0]?.[0],
      totSec: legs.length ? legs.reduce((a, l) => a + l[0], 0) : undefined,
      totM: legs.length ? legs.reduce((a, l) => a + l[1], 0) : undefined,
    };
  });
  return cache;
}

/* ---------- photos: your own (trip/file.jpg), a Commons file name, or a full https URL ---------- */
type Commons = { slug: string; widths: number[]; author: string; licence: string; licenceUrl?: string };
export const COMMONS = commonsData as Record<string, Commons>;   // our own copies, made by `npm run photos`
const copy = (c: Commons, w: number) => `/commons/${c.slug}-${w}.webp`;
const isUrl = (r: string) => /^https?:/i.test(r);
export function photo(ref: string, w?: number) {
  if (isUrl(ref)) return ref;
  if (isOwn(ref)) return ownPhoto(ref, w);
  const c = COMMONS[ref];
  if (c) return copy(c, c.widths.find(x => x >= (w ?? Infinity) * 0.7) ?? c.widths[c.widths.length - 1]);
  // no copy yet: load it from Wikimedia
  return 'https://commons.wikimedia.org/wiki/Special:FilePath/' + encodeURIComponent(ref) + (w ? '?width=' + w : '');
}
export const srcset = (ref: string, widths = [480, 800, 1280]) =>
  isUrl(ref) ? undefined : isOwn(ref) ? ownSizes(ref).map(s => `${s.src} ${s.w}w`).join(', ')
    : COMMONS[ref] ? COMMONS[ref].widths.map(w => `${copy(COMMONS[ref], w)} ${w}w`).join(', ') : widths.map(w => `${photo(ref, w)} ${w}w`).join(', ');
export function credit(ref: string) {
  if (isUrl(ref)) return { who: 'web', href: ref };
  if (isOwn(ref)) return { who: 'Own photo', href: '' };
  const c = COMMONS[ref];
  return { who: c ? `${c.author}, ${c.licence}` : 'Wikimedia Commons', href: 'https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(ref) };
}
// where the Commons file name is misleading
const TITLES: Record<string, string> = { 'Waitomo_Cave_Entrance_n.jpg': 'Ruakuri Cave entrance' };
export function caption(f: string) {
  if (TITLES[f]) return TITLES[f];
  if (isUrl(f)) return '';
  if (isOwn(f)) return ownCaption(f);
  let c = decodeURIComponent(f).replace(/\.[a-z]{3,4}$/i, '').replace(/_/g, ' ');
  c = c.replace(/\((cropped|unsplash|\d+)\)/gi, '').replace(/^Flickr - \w+ - /i, '').replace(/ - Flickr - \w+$/i, '').replace(/\s*-\s*panoramio/i, '').trim()
    .replace(/\b(19|20)\d\d-\d\d-\d\d\b.*$/, '').replace(/,?\s*(\d{1,2}\s+)?(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+(19|20)\d\d\b/i, '')
    .replace(/\s+in\s+(19|20)\d\d\b/, '').replace(/\b\d{6,}\b/g, '').replace(/\bESL\d+\b/g, '').replace(/\b(IMG|DSC)\d+\b/g, '').replace(/^\d\d(\s\d{2,4})+\s+/, '')
    .replace(/\s+n$/, '').replace(/\s+(19|20)\d\d$/, '').replace(/\s+\d{1,3}$/, '').replace(/([a-z])\d$/, '$1').replace(/\s{2,}/g, ' ').replace(/[\s,.-]+$/, '').trim();
  return c;
}

/* ---------- formatting ---------- */
export const fmtDur = (s?: number) => {
  if (s == null) return '–';
  const m = Math.round(s / 60); if (m < 60) return m + ' min';
  const h = Math.floor(m / 60), r = m % 60; return r ? `${h} h ${String(r).padStart(2, '0')}` : `${h} h`;
};
export const fmtKm = (m?: number) => (m == null ? '–' : Math.round(m / 1000) + ' km');

/* ---------- directions links ---------- */
const ll = (p: number[]) => p.join(',');
export const gmapsPoint = (p: number[]) => `https://www.google.com/maps/search/?api=1&query=${ll(p)}`;
export const gmapsDir = (p: number[]) => `https://www.google.com/maps/dir/?api=1&destination=${ll(p)}`;
export function gmapsRoute(t: Trip) {
  const pts = t.route.map(s => s.ll);
  const dest = pts[pts.length - 1];
  const way = pts.slice(0, -1).slice(0, 9).map(ll).join('|');
  return `https://www.google.com/maps/dir/?api=1&origin=${ll(HOME.ll)}&destination=${ll(dest)}${way ? '&waypoints=' + encodeURIComponent(way) : ''}&travelmode=driving`;
}
export const appleDir = (p: number[], name: string) => `https://maps.apple.com/?daddr=${ll(p)}&q=${encodeURIComponent(name)}`;
