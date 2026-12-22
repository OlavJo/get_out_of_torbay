export function initTripPage() {
  // highlight the section you're reading in the sticky nav
  const links = [...document.querySelectorAll<HTMLAnchorElement>('.toc a[data-sec]')];
  const secs = links.map(a => document.getElementById(a.dataset.sec!)).filter(Boolean) as HTMLElement[];
  const setOn = (id: string) => links.forEach(a => {
    const on = a.dataset.sec === id; a.classList.toggle('on', on);
    // scroll only the pill bar sideways; scrollIntoView here would also stop the page's own smooth scroll
    if (on) { const bar = a.parentElement!; bar.scrollTo({ left: a.offsetLeft - (bar.clientWidth - a.offsetWidth) / 2, behavior: 'smooth' }); }
  });
  const io = new IntersectionObserver(es => {
    const vis = es.filter(e => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
    if (vis) setOn(vis.target.id);
  }, { rootMargin: '-120px 0px -55% 0px' });
  secs.forEach(s => io.observe(s));

  // share: the phone's share sheet, or copy the link
  document.querySelectorAll<HTMLButtonElement>('[data-share]').forEach(b => b.addEventListener('click', async () => {
    const data = { title: document.title, url: location.href.split('#')[0] };
    try {
      if (navigator.share) await navigator.share(data);
      else { await navigator.clipboard.writeText(data.url); b.lastChild!.textContent = ' Link copied'; }
    } catch {}
  }));

  // save for offline: ask the service worker to cache this page and its photos
  document.querySelectorAll<HTMLButtonElement>('[data-offline]').forEach(b => {
    const st = b.nextElementSibling as HTMLElement;
    const urls: string[] = JSON.parse(b.dataset.offline!);
    const key = 'saved:' + location.pathname;
    try { if (localStorage.getItem(key)) st.textContent = 'Saved ✓'; } catch {}
    b.addEventListener('click', async () => {
      const reg = await navigator.serviceWorker?.ready.catch(() => null);
      if (!reg?.active) { st.textContent = 'Offline saving needs the live site (not available here).'; return; }
      st.textContent = 'Saving…'; b.disabled = true;
      const ch = new MessageChannel();
      ch.port1.onmessage = e => {
        const { done, total, failed, finished } = e.data;
        st.textContent = finished ? (failed ? `Saved ${done - failed} of ${total} (some photos failed)` : 'Saved ✓') : `Saving ${done} / ${total}…`;
        if (finished) { b.disabled = false; try { localStorage.setItem(key, '1'); } catch {} }
      };
      reg.active.postMessage({ type: 'save', urls }, [ch.port2]);
    });
  });
}
