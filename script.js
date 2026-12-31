{
const $ = s => document.querySelector(s), $$ = s => document.querySelectorAll(s);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const full = n => Number(n).toLocaleString('en-CA');
const short = n => n >= 1e6 ? Math.floor(n / 1e5) / 10 + 'M' : n >= 1e4 ? Math.floor(n / 1e3) + 'K' : full(n);
const day = (s, o) => new Date(s + 'T12:00:00').toLocaleDateString('en-CA', o || { month: 'short', day: 'numeric' });
$('#y').textContent = new Date().getFullYear();

// Hero clips play only while they are on screen.
if (!calm && 'IntersectionObserver' in window) {
  const io = new IntersectionObserver(es => es.forEach(e => e.isIntersecting ? e.target.play().catch(() => {}) : e.target.pause()), { threshold: .3 });
  $$('video.loop').forEach(v => io.observe(v));
}

// Numbers: /api/stats is the live feed (see worker.js); stats.json is the saved copy used if it is down.
let S = null;
async function load() {
  for (const u of ['api/stats', 'stats.json']) {
    try {
      const r = await fetch(u, { cache: 'no-store' });
      if (!r.ok) continue;
      const d = await r.json();
      if (!Number.isFinite(d.followers) || !Array.isArray(d.history) || d.history.length < 2) continue;
      S = d; paint(); return;
    } catch (e) {}
  }
}
function paint() {
  const vids = S.videos || {}, tops = Object.values(vids).map(v => v.views || 0);
  const n = { followers: S.followers, views: S.views, top: Math.max(0, ...tops) };
  $$('[data-n]').forEach(e => { const v = n[e.dataset.n]; if (v) e.textContent = 'short' in e.dataset ? short(v) : full(v); });
  $$('[data-v]').forEach(e => { const v = vids[e.dataset.v]; if (v && v.views) e.textContent = full(v.views); });
  $$('[data-l]').forEach(e => { const v = vids[e.dataset.l]; if (v && v.likes) e.textContent = full(v.likes); });
  $('#g0').textContent = full(S.history[0][1]);
  const t = new Date(S.updated), st = $('#stamp');
  st.classList.toggle('live', !!S.live);
  st.textContent = (S.live ? 'Live from Instagram, updated ' : 'Updated ') + t.toLocaleString('en-CA', S.live ? { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' } : { month: 'long', day: 'numeric', year: 'numeric' });
  const tb = $('#tb'); tb.textContent = '';
  S.history.filter((_, i, a) => (a.length - 1 - i) % 7 === 0).reverse().forEach(([d, v]) => {
    const r = tb.insertRow(); r.insertCell().textContent = day(d); r.insertCell().textContent = full(v);
  });
  $('#chart').setAttribute('aria-label', `Line chart: Instagram followers grew from ${full(S.history[0][1])} on ${day(S.history[0][0])} to ${full(S.followers)} now.`);
  draw();
}
const NS = 'http://www.w3.org/2000/svg';
function el(p, t, a, txt) { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); if (txt != null) e.textContent = txt; p.append(e); return e; }
function draw() {
  if (!S) return;
  const box = $('#chart'), W = box.clientWidth, H = box.clientHeight; if (!W) return;
  box.textContent = '';
  const h = S.history, svg = el(box, 'svg', { viewBox: `0 0 ${W} ${H}` });
  const T = h.map(p => Date.parse(p[0])), t0 = T[0], t1 = T.at(-1), mx = Math.max(...h.map(p => p[1]));
  const mag = 10 ** Math.floor(Math.log10(mx / 3)), step = [1, 2, 2.5, 5, 10].map(k => k * mag).find(k => mx / k <= 4), top = Math.ceil(mx * 1.04 / step) * step;
  const L = 46, R = 8, B = 30, U = 14;
  const x = t => L + (t - t0) / (t1 - t0) * (W - L - R), y = v => U + (1 - v / top) * (H - U - B);
  for (let v = 0; v <= top; v += step) {
    el(svg, 'line', { x1: L, x2: W - R, y1: y(v), y2: y(v), stroke: '#1b2320', 'stroke-opacity': v ? .18 : .7 });
    el(svg, 'text', { x: L - 10, y: y(v) + 5, 'text-anchor': 'end' }, full(v));
  }
  const k = W < 560 ? 3 : 5;
  for (let i = 0; i < k; i++) { const p = h[Math.round(i * (h.length - 1) / (k - 1))]; el(svg, 'text', { x: x(Date.parse(p[0])), y: H - 6, 'text-anchor': i ? i === k - 1 ? 'end' : 'middle' : 'start' }, day(p[0])); }
  const line = h.map((p, i) => `${i ? 'L' : 'M'}${x(T[i]).toFixed(1)} ${y(p[1]).toFixed(1)}`).join('');
  el(svg, 'path', { d: `${line}L${x(t1)} ${y(0)}L${x(t0)} ${y(0)}Z`, fill: '#1b2320', 'fill-opacity': .1 });
  el(svg, 'path', { d: line, fill: 'none', stroke: '#1b2320', 'stroke-width': 3, 'stroke-linejoin': 'round' });
  const j = h.findIndex(p => p[0] === '2026-12-23');
  if (j > 0) { // the day "Pulling Away" was posted
    const X = x(T[j - 1]), Y = y(h[j - 1][1]);
    el(svg, 'circle', { cx: X, cy: Y, r: 5, fill: '#f8c022', stroke: '#1b2320', 'stroke-width': 2.5 });
    el(svg, 'text', { x: X - 10, y: Y - 34, 'text-anchor': 'end' }, 'Pulling Away');
    el(svg, 'text', { x: X - 10, y: Y - 16, 'text-anchor': 'end' }, 'goes out');
  }
  el(svg, 'circle', { cx: x(t1), cy: y(h.at(-1)[1]), r: 6, fill: '#1b2320' });
  el(svg, 'text', { x: x(t1) - 14, y: y(h.at(-1)[1]) - 16, 'text-anchor': 'end', class: 'end' }, full(h.at(-1)[1]));
  const cur = el(svg, 'line', { y1: U, y2: H - B, stroke: '#1b2320', visibility: 'hidden' }), dot = el(svg, 'circle', { r: 6, fill: '#1b2320', stroke: '#f8c022', 'stroke-width': 2, visibility: 'hidden' });
  const tip = document.createElement('div'); tip.id = 'tip'; tip.hidden = true; box.append(tip);
  box.onpointermove = box.onpointerdown = e => {
    const t = t0 + (e.clientX - box.getBoundingClientRect().left - L) / (W - L - R) * (t1 - t0);
    let i = 0; T.forEach((v, q) => { if (Math.abs(v - t) < Math.abs(T[i] - t)) i = q; });
    const X = x(T[i]);
    cur.setAttribute('x1', X); cur.setAttribute('x2', X); dot.setAttribute('cx', X); dot.setAttribute('cy', y(h[i][1]));
    cur.setAttribute('visibility', 'visible'); dot.setAttribute('visibility', 'visible');
    const b = document.createElement('b'); b.textContent = full(h[i][1]); tip.replaceChildren(b, day(h[i][0])); tip.hidden = false;
    tip.style.left = Math.min(W - tip.offsetWidth, Math.max(0, X - tip.offsetWidth / 2)) + 'px';
    tip.style.top = Math.max(0, y(h[i][1]) - tip.offsetHeight - 16) + 'px';
  };
  box.onpointerleave = () => { tip.hidden = true; cur.setAttribute('visibility', 'hidden'); dot.setAttribute('visibility', 'hidden'); };
}
const ro = new ResizeObserver(draw); ro.observe($('#chart'));
load();
setInterval(() => { if (!document.hidden) load(); }, 5 * 60 * 1000);

// Contact form, sent through Formspree.
const form = $('#contact-form'), status = $('#form-status');
const say = t => { status.textContent = t; status.hidden = false; };
form.addEventListener('submit', async e => {
  e.preventDefault();
  const f = form.elements, name = f.name.value.trim(), email = f.email.value.trim(), message = f.message.value.trim();
  if (!name || !message || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return say('Please add your name, a valid email and a few words about your project.');
  const btn = form.querySelector('button'); btn.disabled = true; say('Sending...');
  try {
    const r = await fetch('https://formspree.io/f/mdegkwql', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ name, email, message }) });
    if (!r.ok) throw 0;
    form.reset(); say(`Sent. Thanks, ${name}. I will reply by email.`);
  } catch (x) { say('That did not send. Please try again, or message @petes.creates on Instagram.'); }
  btn.disabled = false;
});
}
