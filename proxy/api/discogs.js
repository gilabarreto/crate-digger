// Discogs proxy on Vercel. Discogs answers every call from Cloudflare Workers
// with 429, so this one route lives here and adds the app's key.
// Env: DISCOGS_KEY, DISCOGS_SECRET (vercel env add).
const ORIGINS = ['https://gilabarreto.github.io', 'http://127.0.0.1:5500'];
const PATHS = /^\/(database\/search|releases\/\d+)$/;

export async function GET(req) {
  const origin = req.headers.get('origin');
  const cors = ORIGINS.includes(origin) ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } : {};
  const { searchParams } = new URL(req.url);
  const path = searchParams.get('path') || '';
  if (!PATHS.test(path)) return Response.json({ error: 'Not found' }, { status: 404, headers: cors });
  searchParams.delete('path');
  const r = await fetch(`https://api.discogs.com${path}?${searchParams}`, {
    headers: {
      'User-Agent': 'CrateDigger/1.0 +https://gilabarreto.github.io/crate-digger/',
      Authorization: `Discogs key=${process.env.DISCOGS_KEY}, secret=${process.env.DISCOGS_SECRET}`,
    },
  });
  // 429 and 5xx pass through; the page already waits and retries
  return new Response(await r.text(), { status: r.status, headers: { ...cors, 'Content-Type': 'application/json' } });
}

export function OPTIONS(req) {
  const origin = req.headers.get('origin');
  return new Response(null, { headers: ORIGINS.includes(origin) ? { 'Access-Control-Allow-Origin': origin } : {} });
}
