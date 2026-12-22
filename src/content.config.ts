import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import site from './data/site.json';

/* One YAML file per trip in src/content/trips/. The file name is the trip's
   address: piha-anawhata.yaml becomes /trips/piha-anawhata/.
   Every field is checked here at build time, so a typo or missing field
   stops the build instead of shipping a broken page. */

const regionKeys = Object.keys(site.REGIONS) as [string, ...string[]];
const latLng = z.tuple([z.number().min(-48).max(-34), z.number().min(165).max(179)]);

const stop = z.object({
  name: z.string(),
  img: z.string().optional(),
  ll: latLng,
  type: z.enum(['walk', 'falls', 'beach', 'view', 'culture', 'food', 'cave', 'hot', 'garden', 'ride', 'animals', 'town']),
  walk: z.string().optional(),
  note: z.string().optional(),
  approx: z.boolean().optional(),   // position is rough
  side: z.boolean().optional(),     // detour, not on the main drive
});

const trips = defineCollection({
  loader: glob({ pattern: '*.yaml', base: './src/content/trips' }),
  schema: z.object({
    order: z.number().int(),
    region: z.enum(regionKeys),
    kind: z.enum(['day', 'overnight', 'stretch']),
    title: z.string(),
    tagline: z.string(),
    blurb: z.string(),
    hero: z.string(),
    gallery: z.array(z.string()).default([]),
    legs: z.array(z.tuple([z.number(), z.number()])).optional(), // [seconds, metres] per driving leg
    best: z.string().optional(),
    updated: z.object({ on: z.coerce.date(), what: z.string() }).optional(), // the newest one is linked from the home page
    stops: z.array(stop).min(1),
    lookFor: z.array(z.object({
      k: z.enum(['Culture', 'Geology', 'Nature', 'Story', 'Tip']),
      t: z.string(),
      img: z.string().optional(),
      d: z.string(),
      more: z.string().optional(),
    })).default([]),
    heads: z.array(z.string()).default([]),
    tips: z.array(z.string()).default([]),
    links: z.array(z.object({ label: z.string(), url: z.url() })).default([]),
  }).refine(t => !t.legs || t.legs.length === t.stops.filter(s => !s.side).length,
    { message: 'legs must have one entry per non-side stop (Torbay to stop 1, stop 1 to stop 2, ...)' }),
});

export const collections = { trips };
