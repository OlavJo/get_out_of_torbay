# Get out of Torbay

North Island day trips and weekends from Torbay, as a small static website: one page per trip, an overview map, search, and offline saving for places with no signal.

Built with [Astro](https://astro.build), [Leaflet](https://leafletjs.com) and [Pagefind](https://pagefind.app). It's hosted on Cloudflare Workers as static files, with no server code apart from a small helper (`worker/index.js`) that lets iPhones play the videos.

Live at https://get-out-of-torbay-astro.olav-jordens.workers.dev/. The project began as a reveal.js slide deck, which is kept in `archive/reveal-slides/`.

## Day to day

| Task | How |
|---|---|
| Change a trip | Edit `src/content/trips/<trip>.yaml` and push. Cloudflare rebuilds in about a minute. |
| Add a trip | Copy any YAML file, rename it (the file name becomes the URL), and set `order` to place it in the list. |
| Remove a trip | Delete its YAML file. |
| Change regions or home | `src/data/site.json` |
| Preview locally | `npm install`, then `npm run dev` and open http://localhost:4321 (search only works after `npm run build`, with `npm run preview`) |

The build checks every trip against `src/content.config.ts`. A missing field, a misspelt region, a coordinate outside New Zealand, or a `legs` list that doesn't match the stops stops the build, and the live site keeps the previous version.

### Trip fields

- `order`, `region` (a key from `site.json`), `kind` (`day` / `overnight` / `stretch`)
- `title`, `tagline`, `blurb`, `best`
- `hero`, `gallery`: Wikimedia Commons file names, full `https://` image URLs, or your own photos (below)
- `legs`: `[seconds, metres]` for each driving leg: Torbay to stop 1, stop 1 to stop 2, and so on (side trips excluded)
- `stops`: `name`, `ll: [lat, lng]`, `type`, plus optional `img`, `walk`, `note`, `approx`, `side`
- `updated`: optional `on` (date) and `what` (a few words). The trip with the newest date gets the "New" link on the home page
- `lookFor`: `k` (Culture / Geology / Nature / Story / Tip), `t`, `d`, optional `img` and `more`
- `heads` (warnings), `tips`, `links` (`label`, `url`)

## Your own photos

Put JPEGs in `src/photos/<trip>/`, for example `src/photos/birkenhead/03 Fitzpatrick Bay.jpg`.

- They appear first in that trip's gallery, in number order, ahead of the public photos listed under `gallery`.
- The caption is the file name without the number.
- To use one as a `hero`, a stop's `img` or a card's `img`, write its path from `src/photos`: `birkenhead/03 Fitzpatrick Bay.jpg`.
- This repo is public, so remove location data **before** committing. The build strips it from the site's copies, not from the originals here.
- Videos: add `<number> <caption>.mp4` and a still named `<number> <caption>.poster.jpg`. Keep each under 25 MB (Cloudflare's limit); 540p at about 1 Mbps works well. A number like `15b` slots one in after `15`.
- HEIC files stop the build. Save them as JPEG first.

## Public photos

Photos from Wikimedia Commons are copied into `public/commons/`, because Wikimedia limits how often other sites can load its images. After adding a Commons file name to a trip, run:

```bash
npm run photos      # fetches what's missing, removes what's unused
git add public/commons src/data/commons.json && git commit -m "Update public photos" && git push
```

Until you do, that photo loads straight from Wikimedia. The author and licence are saved too, shown with each photo and listed at `/credits/`.

## Optional: real road routes at build time

By default each visitor's phone asks the free OSRM server for the road route and caches it. To bake the routes into the site instead (faster, and works offline from the first visit):

```bash
npm run routes      # writes src/data/routes.json, about 30 seconds
git add src/data/routes.json && git commit -m "Update routes" && git push
```

Run it again after changing a trip's stops.

## How it's put together

```
src/
  content/trips/*.yaml     the trips (the only files you normally edit)
  content.config.ts        schema the trips are checked against
  data/site.json           home location and regions
  pages/index.astro        home: hero, overview map, trip list with filters
  pages/trips/[id].astro   one page per trip
  data/commons.json        credits for the public photos (written by npm run photos)
  pages/credits.astro      photo credits
  scripts/maps.ts          Leaflet maps (load only when scrolled into view)
  scripts/search.ts        Pagefind search dialog ( / opens it )
  scripts/lightbox.ts      photo viewer with swipe
  scripts/trip.ts          section highlighting, share, save-for-offline
  styles/global.css        all styling
public/sw.js               service worker for offline use
archive/reveal-slides/     the original slide deck, no longer updated
```

## Deploying on Cloudflare

The site is deployed as the Worker `get-out-of-torbay-astro` (see `wrangler.jsonc`) via Workers Builds:

- Production branch: `main`
- Root directory: `/`
- Build command: `npm run build`
- Deploy command: `npx wrangler deploy`

Photos are © their authors on Wikimedia Commons (listed at `/credits/`; copies are resized). Map tiles © Esri, OpenStreetMap contributors and OpenTopoMap. Routes from OSRM.
