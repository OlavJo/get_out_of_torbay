/* Runs only for videos (see run_worker_first in wrangler.jsonc). Everything else
   is served as plain static files. iPhones and Safari ask for videos in pieces
   and won't play them otherwise; Cloudflare's static files always send the whole
   file, so this cuts out the piece that was asked for. */
export default {
  async fetch(request, env) {
    const range = request.headers.get('Range');
    const headers = new Headers(request.headers);
    ['Range', 'If-Range'].forEach(h => headers.delete(h));
    if (range) ['If-None-Match', 'If-Modified-Since'].forEach(h => headers.delete(h));
    const file = await env.ASSETS.fetch(new Request(request.url, { method: request.method, headers }));
    const out = new Headers(file.headers);
    out.set('Accept-Ranges', 'bytes');
    const whole = () => new Response(file.body, { status: file.status, headers: out });

    const m = /^bytes=(\d*)-(\d*)$/.exec(range ?? '');
    const ifRange = request.headers.get('If-Range');
    if (request.method !== 'GET' || file.status !== 200 || !m || (!m[1] && !m[2]) || (ifRange && ifRange !== file.headers.get('ETag'))) return whole();

    const bytes = await file.arrayBuffer(), size = bytes.byteLength;
    const start = m[1] ? +m[1] : Math.max(0, size - +m[2]);
    const end = m[1] && m[2] ? Math.min(+m[2], size - 1) : size - 1;
    if (start > end) {
      out.delete('Content-Length');
      out.set('Content-Range', `bytes */${size}`);
      return new Response(null, { status: 416, headers: out });
    }
    out.set('Content-Range', `bytes ${start}-${end}/${size}`);
    out.set('Content-Length', String(end - start + 1));
    return new Response(bytes.slice(start, end + 1), { status: 206, headers: out });
  },
};
