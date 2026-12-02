// Two read-only routes, each returning only what the page needs, so the app's
// keys and tokens never reach the browser.
// ponytail: no per-IP limit or cache; a YouTube import costs 2 of 10,000 daily units,
// add KV cache and a rate limit if quota runs out.
const ORIGINS = ['https://gilabarreto.github.io', 'http://127.0.0.1:5500'];

let spToken = null, spExpiry = 0;
async function spotifyToken(env) {
  if (spToken && Date.now() < spExpiry) return spToken;
  const r = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Authorization: 'Basic ' + btoa(env.SPOTIFY_CLIENT_ID + ':' + env.SPOTIFY_CLIENT_SECRET),
    },
    body: 'grant_type=client_credentials',
  });
  if (!r.ok) throw new Error('Spotify auth ' + r.status);
  const d = await r.json();
  spToken = d.access_token;
  spExpiry = Date.now() + (d.expires_in - 60) * 1000;
  return spToken;
}

async function playlist(id, env) {
  const h = { Authorization: 'Bearer ' + (await spotifyToken(env)) };
  const mr = await fetch(`https://api.spotify.com/v1/playlists/${id}?fields=name,owner.display_name,images`, { headers: h });
  if (!mr.ok) return [mr.status, { error: mr.status === 404 ? 'Playlist not found (private or made by Spotify)' : 'Spotify ' + mr.status }];
  const meta = await mr.json();
  const tracks = [];
  let next = `https://api.spotify.com/v1/playlists/${id}/items?limit=100`;
  while (next) {
    const r = await fetch(next, { headers: h });
    if (!r.ok) return [r.status, { error: 'Spotify ' + r.status }];
    const d = await r.json();
    for (const i of d.items || []) {
      const t = i.item || i.track;
      if (t && t.name) tracks.push({ title: t.name, artist: (t.artists || []).map(a => a.name).join(', ') });
    }
    next = d.next;
  }
  return [200, { name: meta.name, owner: meta.owner?.display_name || '', image: meta.images?.[0]?.url || '', tracks }];
}

// Which way round is a setlist? Searches a few "A - B" lines both ways with
// Spotify's field filters and counts the hits. Body: {pairs:[[a,b],...]} (a = first part).
async function setlistOrder(pairs, env) {
  const h = { Authorization: 'Bearer ' + (await spotifyToken(env)) };
  const hits = async (title, artist) => {
    const q = `track:${title.replace(/"/g, '')} artist:${artist.split(/[,&]/)[0]}`;
    const r = await fetch('https://api.spotify.com/v1/search?type=track&limit=1&q=' + encodeURIComponent(q), { headers: h });
    return r.ok && ((await r.json()).tracks?.items?.length || 0) > 0 ? 1 : 0;
  };
  let artistFirst = 0, titleFirst = 0;
  for (const [a, b] of pairs.slice(0, 6)) {
    if (typeof a !== 'string' || typeof b !== 'string') continue;
    artistFirst += await hits(b, a);
    titleFirst += await hits(a, b);
  }
  return [200, { artistFirst, titleFirst }];
}

// Discogs requires auth on every call since 2026-12-01. Only the two read
// endpoints the search uses are passed through, with the app's key added.
async function discogs(path, search, env) {
  const r = await fetch('https://api.discogs.com' + path + search, {
    headers: {
      'User-Agent': 'CrateDigger/1.0 +https://gilabarreto.github.io/crate-digger/',
      Authorization: `Discogs key=${env.DISCOGS_KEY}, secret=${env.DISCOGS_SECRET}`,
    },
  });
  // 429 and 5xx go back as they are; the page already waits and retries
  return new Response(r.body, { status: r.status, headers: { 'Content-Type': 'application/json' } });
}

async function youtube(id, env) {
  const key = encodeURIComponent(env.YOUTUBE_API_KEY);
  const v = await (await fetch(`https://www.googleapis.com/youtube/v3/videos?part=snippet&id=${id}&key=${key}`)).json();
  if (v.error) return [502, { error: 'YouTube: ' + v.error.message }];
  if (!v.items?.length) return [404, { error: 'Video not found' }];
  const c = await (await fetch(`https://www.googleapis.com/youtube/v3/commentThreads?part=snippet&videoId=${id}&maxResults=100&order=relevance&textFormat=plainText&key=${key}`)).json();
  const comments = (c.items || []).map(it => ({
    author: it.snippet.topLevelComment.snippet.authorDisplayName || '?',
    text: it.snippet.topLevelComment.snippet.textDisplay || '',
  }));
  return [200, { title: v.items[0].snippet.title, description: v.items[0].snippet.description || '', comments, music: await youtubeMusic(id) }];
}

// The "Music" section YouTube shows under the description (Content ID matches).
// The Data API does not expose it, so this reads the watch page's own data.
// Best effort: undocumented page format, and Google blocks a share of the calls
// (about half in tests on 2026-12-01). Returns [] whenever it changes or is blocked.
async function youtubeMusic(id, tries = 2) {
  try {
    const r = await fetch(`https://www.youtube.com/watch?v=${id}&hl=en&gl=US`, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
        'Accept-Language': 'en',
        Cookie: 'CONSENT=YES+1; SOCS=CAI', // skip the EU consent page
      },
    });
    const html = await r.text();
    const m = html.match(/ytInitialData"?\]? = (\{.*?\});<\/script>/s);
    // Google answers part of the calls from Cloudflare IPs with its bot check (429 /sorry)
    if (!m) { console.log('yt music: no data', r.status); return tries > 1 ? youtubeMusic(id, tries - 1) : []; }
    const out = [];
    for (const p of JSON.parse(m[1]).engagementPanels || []) {
      const items = p.engagementPanelSectionListRenderer?.content?.structuredDescriptionContentRenderer?.items || [];
      for (const it of items) {
        const list = it.horizontalCardListRenderer;
        if (list?.header?.richListHeaderRenderer?.title?.simpleText !== 'Music') continue;
        for (const c of list.cards || []) {
          const a = c.videoAttributeViewModel;
          if (a?.title) out.push({ title: a.title, artist: /^__/.test(a.subtitle || '') ? '' : a.subtitle || '' });
        }
      }
    }
    return out;
  } catch (e) {
    console.log('yt music error', e.message);
    return [];
  }
}

export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin');
    const cors = ORIGINS.includes(origin) ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } : {};
    if (req.method === 'OPTIONS') return new Response(null, { headers: { ...cors, 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Methods': 'GET, POST' } });
    const { pathname, search } = new URL(req.url);
    if (/^\/discogs\/(database\/search|releases\/\d+)$/.test(pathname)) {
      const res = await discogs(pathname.slice('/discogs'.length), search, env).catch(e => Response.json({ error: e.message }, { status: 502 }));
      for (const [k, v] of Object.entries(cors)) res.headers.set(k, v);
      return res;
    }
    let m, out;
    try {
      if ((m = pathname.match(/^\/spotify\/playlist\/([A-Za-z0-9]{22})$/))) out = await playlist(m[1], env);
      else if ((m = pathname.match(/^\/youtube\/([A-Za-z0-9_-]{11})$/))) out = await youtube(m[1], env);
      else if (pathname === '/setlist-order' && req.method === 'POST') out = await setlistOrder((await req.json()).pairs || [], env);
      else out = [404, { error: 'Not found' }];
    } catch (e) {
      out = [502, { error: e.message }];
    }
    return Response.json(out[1], { status: out[0], headers: cors });
  },
};
