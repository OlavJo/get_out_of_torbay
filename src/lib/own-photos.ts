import { getImage } from 'astro:assets';
import type { ImageMetadata } from 'astro';

/* Your own photos: src/photos/<trip id>/<number> <caption>.jpg
   They're resized and stripped of location data at build time, and appear first
   in that trip's gallery in file-name order. To use one as a hero or a stop's
   img, write its path from src/photos, e.g. "birkenhead/03 Fitzpatrick Bay.jpg".
   Videos: "<number> <caption>.mp4" plus a still "<number> <caption>.poster.jpg". */
const files = import.meta.glob<{ default: ImageMetadata }>('../photos/**/*.{jpg,jpeg,png,webp,JPG,JPEG,PNG,WEBP}', { eager: true });
const unreadable = Object.keys(import.meta.glob('../photos/**/*.{heic,heif,HEIC,HEIF}'));
if (unreadable.length) throw new Error(`Save these photos as JPEG first: ${unreadable.join(', ')}`);

const videos = new Map(Object.entries(import.meta.glob<string>('../photos/**/*.mp4', { eager: true, query: '?url', import: 'default' }))
  .map(([path, src]) => [path.replace('../photos/', ''), src]));
export const isVideo = (ref: string) => videos.has(ref);
export const videoSrc = (ref: string) => videos.get(ref);
const poster = (ref: string) => ref.replace(/\.mp4$/, '.poster.jpg');

const WIDTHS = [480, 960, 1600];
const sizes = new Map<string, { w: number; src: string }[]>();
for (const [path, file] of Object.entries(files)) {
  const ref = path.replace('../photos/', '');
  const widths = [...new Set(WIDTHS.map(w => Math.min(w, file.default.width)))];
  sizes.set(ref, await Promise.all(widths.map(async w => ({ w, src: (await getImage({ src: file.default, width: w })).src }))));
}

export const isOwn = (ref: string) => ref.includes('/') && !/^https?:/i.test(ref);
export const ownPhotos = (tripId: string) =>
  [...sizes.keys(), ...videos.keys()].filter(r => r.startsWith(tripId + '/') && !r.endsWith('.poster.jpg')).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
export function ownSizes(ref: string) {
  const file = isVideo(ref) ? poster(ref) : ref;
  const s = sizes.get(file);
  if (!s) throw new Error(`No photo at src/photos/${file}`);
  return s;
}
/** The smallest copy at least w pixels wide, or the largest there is. */
export const ownPhoto = (ref: string, w = Infinity) => { const s = ownSizes(ref); return (s.find(x => x.w >= w) ?? s[s.length - 1]).src; };
export const ownCaption = (ref: string) => ref.split('/').pop()!.replace(/\.\w+$/, '').replace(/^\d+[a-z]?[\s._-]+/, '');
