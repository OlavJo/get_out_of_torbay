/* Search uses Pagefind: `pagefind --site dist` runs after `astro build` and
   writes a static index to /pagefind/. Nothing runs on a server. */
let loaded = false;
async function load() {
  if (loaded) return; loaded = true;
  const css = document.createElement('link');
  css.rel = 'stylesheet'; css.href = '/pagefind/pagefind-ui.css';
  document.head.append(css);
  try {
    // @ts-ignore: generated at build time
    await import(/* @vite-ignore */ '/pagefind/pagefind-ui.js');
    const el = document.getElementById('pf')!; el.innerHTML = '';
    // @ts-ignore
    new window.PagefindUI({ element: '#pf', showSubResults: true, showImages: true, resetStyles: false, autofocus: true,
      translations: { placeholder: 'Waterfalls, glowworms, hot pools, kauri…' } });
  } catch { loaded = false; }
}
export function initSearch() {
  const dlg = document.getElementById('search') as HTMLDialogElement | null;
  if (!dlg) return;
  const open = () => { dlg.showModal(); load().then(() => (dlg.querySelector('input') as HTMLInputElement | null)?.focus()); };
  document.getElementById('open-search')?.addEventListener('click', open);
  document.querySelectorAll('[data-open-search]').forEach(b => b.addEventListener('click', open));
  dlg.querySelector('[data-close]')?.addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
  // close when a result is followed, so back-navigation is clean
  dlg.addEventListener('click', e => { if ((e.target as HTMLElement).closest('a')) dlg.close(); });
  addEventListener('keydown', e => {
    const tag = (e.target as HTMLElement).tagName;
    if (e.key === '/' && !dlg.open && tag !== 'INPUT' && tag !== 'TEXTAREA') { e.preventDefault(); open(); }
  });
}
