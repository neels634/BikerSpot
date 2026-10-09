// Single-origin front for PostgREST (/rest/v1) and Supabase Auth (/auth/v1), like a hosted Supabase project URL.
import http from 'node:http'
const targets = { '/rest/v1': 3000, '/auth/v1': 9999 }
http.createServer((req, res) => {
  const cors = { 'access-control-allow-origin': req.headers.origin ?? '*', 'access-control-allow-headers': req.headers['access-control-request-headers'] ?? '*', 'access-control-allow-methods': 'GET,POST,PATCH,PUT,DELETE,OPTIONS', 'access-control-expose-headers': 'content-range, x-supabase-api-version', 'access-control-allow-credentials': 'true' }
  if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end() }
  const prefix = Object.keys(targets).find((p) => req.url.startsWith(p))
  if (!prefix) { res.writeHead(404, cors); return res.end('no route') }
  const p = http.request({ host: '127.0.0.1', port: targets[prefix], path: req.url.slice(prefix.length) || '/', method: req.method, headers: { ...req.headers, host: '127.0.0.1' } }, (up) => {
    const h = { ...up.headers }; for (const k of Object.keys(h)) if (k.startsWith('access-control-')) delete h[k]
    res.writeHead(up.statusCode, { ...h, ...cors }); up.pipe(res)
  })
  p.on('error', (e) => { res.writeHead(502, cors); res.end(String(e)) })
  req.pipe(p)
}).listen(54321, () => console.log('proxy on 54321'))
