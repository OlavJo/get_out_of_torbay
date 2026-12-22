// @ts-check
import { defineConfig } from 'astro/config';

export default defineConfig({
  // Set this to the site's public address so share previews get absolute links.
  site: process.env.SITE_URL || 'https://get-out-of-torbay-astro.olav-jordens.workers.dev',
  trailingSlash: 'always',
  build: { format: 'directory' },
});
