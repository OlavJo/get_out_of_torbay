/* Any element with data-lb="<group>" and data-src opens the shared photo viewer.
   Photos in the same group (in page order, duplicates removed) can be swiped
   or arrowed through. */
type Pic = { src: string; cap: string; credit: string; by: string; video?: string };
export function initLightbox() {
  const dlg = document.getElementById('lightbox') as HTMLDialogElement | null;
  if (!dlg) return;
  const img = dlg.querySelector('img')!, vid = dlg.querySelector('video')!, cap = dlg.querySelector('.cap')!, pos = dlg.querySelector('.pos')!, link = dlg.querySelector('figcaption a') as HTMLAnchorElement;
  let list: Pic[] = [], k = 0;
  const stopVideo = () => { vid.pause(); vid.removeAttribute('src'); vid.load(); };
  const show = () => {
    const p = list[k];
    if (vid.hasAttribute('src')) stopVideo();
    vid.hidden = !p.video; img.hidden = !!p.video;
    if (p.video) { vid.poster = p.src; vid.src = p.video; vid.setAttribute('aria-label', p.cap); vid.play().catch(() => {}); }
    img.src = p.src; img.alt = p.cap; cap.textContent = p.cap; pos.textContent = `${k + 1} / ${list.length}`; link.href = p.credit || '#'; link.textContent = p.by; link.parentElement!.hidden = !p.credit;
    // warm the neighbours
    [k - 1, k + 1].forEach(i => { const q = list[(i + list.length) % list.length]; if (q) new Image().src = q.src; });
  };
  const step = (d: number) => { k = (k + d + list.length) % list.length; show(); };
  document.addEventListener('click', e => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-lb]');
    if (!el) return;
    e.preventDefault();
    const seen = new Set<string>();
    list = [];
    document.querySelectorAll<HTMLElement>(`[data-lb="${el.dataset.lb}"]`).forEach(b => {
      if (seen.has(b.dataset.src!)) return; seen.add(b.dataset.src!);
      list.push({ src: b.dataset.src!, cap: b.dataset.cap || '', credit: b.dataset.credit || '', by: b.dataset.by || '', video: b.dataset.video });
    });
    k = Math.max(0, list.findIndex(p => p.src === el.dataset.src));
    show(); dlg.showModal();
  });
  dlg.querySelectorAll<HTMLElement>('[data-step]').forEach(b => b.addEventListener('click', () => step(+b.dataset.step!)));
  dlg.querySelector('[data-close]')!.addEventListener('click', () => dlg.close());
  dlg.addEventListener('keydown', e => { if (e.target === vid) return; if (e.key === 'ArrowRight') step(1); if (e.key === 'ArrowLeft') step(-1); });
  let x0: number | null = null;
  // swipes that start on a video belong to its own controls
  dlg.addEventListener('touchstart', e => { x0 = e.target === vid ? null : e.touches[0].clientX; }, { passive: true });
  dlg.addEventListener('touchend', e => {
    if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; x0 = null;
    if (Math.abs(dx) > 50) step(dx < 0 ? 1 : -1);
  });
  dlg.addEventListener('close', () => { stopVideo(); img.removeAttribute('src'); });
}
