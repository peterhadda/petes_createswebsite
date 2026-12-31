// Serves the site, plus /api/stats: live Instagram numbers, refreshed every hour and kept in KV.
// Needs one secret, IG_TOKEN (a long-lived Instagram token). Without it the site shows stats.json.
const G = 'https://graph.instagram.com';
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Toronto' });
const seed = async env => (await env.ASSETS.fetch('https://x/stats.json')).json();

async function get(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error('Instagram answered ' + r.status);
  return r.json();
}

async function refresh(env) {
  let token = await env.STATS.get('token') || env.IG_TOKEN;
  if (!token) return null;
  const old = await env.STATS.get('stats', 'json') || await seed(env);
  let me;
  try { me = await get(`${G}/me?fields=followers_count&access_token=${token}`); }
  catch (e) { // a newly pasted secret replaces an expired saved token
    if (!env.IG_TOKEN || token === env.IG_TOKEN) throw e;
    token = env.IG_TOKEN; await env.STATS.delete('token');
    me = await get(`${G}/me?fields=followers_count&access_token=${token}`);
  }
  let views = 0, posts = 0, videos = { ...old.videos };
  let next = `${G}/me/media?limit=100&fields=id,like_count,insights.metric(views)&access_token=${token}`;
  for (let i = 0; next && i < 30; i++) {
    const p = await get(next);
    for (const m of p.data || []) {
      const v = m.insights?.data?.[0]?.values?.[0]?.value || 0;
      views += v; posts++;
      if (videos[m.id]) videos[m.id] = { views: v || videos[m.id].views, likes: m.like_count ?? videos[m.id].likes };
    }
    next = p.paging?.next;
  }
  const d = today(), history = old.history.filter(h => h[0] !== d);
  history.push([d, me.followers_count]);
  const s = { updated: new Date().toISOString(), live: true, followers: me.followers_count, posts, views: views || old.views, videos, history };
  await env.STATS.put('stats', JSON.stringify(s));
  return s;
}

// Instagram tokens last 60 days. Renew weekly so it never runs out.
async function renew(env) {
  const token = await env.STATS.get('token') || env.IG_TOKEN;
  if (!token) return;
  const r = await get(`${G}/refresh_access_token?grant_type=ig_refresh_token&access_token=${token}`);
  if (r.access_token) await env.STATS.put('token', r.access_token);
}

export default {
  async fetch(req, env) {
    if (new URL(req.url).pathname !== '/api/stats') return env.ASSETS.fetch(req);
    const s = await env.STATS.get('stats', 'json') || await seed(env);
    // Only call it live while the hourly update is really working.
    s.live = !!s.live && Date.now() - Date.parse(s.updated) < 3 * 3600e3;
    return Response.json(s, { headers: { 'Cache-Control': 'public, max-age=60' } });
  },
  async scheduled(ev, env) {
    if (ev.cron === '23 7 * * 1') await renew(env);
    await refresh(env);
  }
};
