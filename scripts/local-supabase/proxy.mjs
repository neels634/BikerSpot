// Single-origin front for PostgREST (/rest/v1), Supabase Auth (/auth/v1) and Storage (/storage/v1), like a hosted project URL.
import http from 'node:http'
const targets = { '/rest/v1': 3000, '/auth/v1': 9999, '/storage/v1': 5000 }
// The standalone Auth server writes email links as <host>/verify (without /auth/v1); hosted Supabase includes it.
const passThrough = { '/verify': 9999 }
http.createServer((req, res) => {
  const cors = { 'access-control-allow-origin': req.headers.origin ?? '*', 'access-control-allow-headers': req.headers['access-control-request-headers'] ?? '*', 'access-control-allow-methods': 'GET,POST,PATCH,PUT,DELETE,OPTIONS', 'access-control-expose-headers': 'content-range, x-supabase-api-version', 'access-control-allow-credentials': 'true' }
  if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end() }
  const keep = Object.keys(passThrough).find((p) => req.url.startsWith(p))
  const prefix = keep ? '' : Object.keys(targets).find((p) => req.url.startsWith(p))
  if (!keep && !prefix) { res.writeHead(404, cors); return res.end('no route') }
  const port = keep ? passThrough[keep] : targets[prefix]
  const p = http.request({ host: '127.0.0.1', port, path: req.url.slice(prefix.length) || '/', method: req.method, headers: { ...req.headers, host: '127.0.0.1' } }, (up) => {
    const h = { ...up.headers }; for (const k of Object.keys(h)) if (k.startsWith('access-control-')) delete h[k]
    res.writeHead(up.statusCode, { ...h, ...cors }); up.pipe(res)
  })
  p.on('error', (e) => { res.writeHead(502, cors); res.end(String(e)) })
  req.pipe(p)
}).listen(54321, () => console.log('proxy on 54321'))
