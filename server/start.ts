import { createServer } from 'node:http'
import { createBridge } from './bridge.ts'

const handle = createBridge()
const port = Number(process.env.PORT || process.env.CONNECTOR_PORT || 8787)
const host = process.env.PORT ? '0.0.0.0' : '127.0.0.1'
createServer((req, res) => {
  if ((req.method === 'GET' || req.method === 'HEAD') && req.url === '/healthz') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
    res.end('{"status":"ok"}')
    return
  }
  void handle(req, res, () => {
    res.writeHead(404)
    res.end()
  })
}).listen(port, host, () =>
  console.log('Koritsu connector service listening on ' + host + ':' + port),
)
