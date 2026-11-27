import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { stat } from 'node:fs/promises'
import { createReadStream } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { extname, resolve, sep } from 'node:path'
import { apps } from './model.js'

const root = fileURLToPath(new URL('.', import.meta.url))
const pages = apps.map(app=>app.id)
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp', '.txt': 'text/plain', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.svg': 'image/svg+xml' }
const portArg = process.argv.indexOf('--port')
const port = Number(process.env.PORT || (portArg >= 0 && process.argv[portArg + 1]) || 5173)
createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname)
    const route = pathname.replace(/^\/|\/$/g, '')
    const file = resolve(root, !route || pages.includes(route) ? 'index.html' : '.' + pathname)
    if (!file.startsWith(resolve(root) + sep)) throw Error()
    if(['.mp4','.webm'].includes(extname(file))){
      const {size}=await stat(file)
      const range=req.headers.range
      const match=range && /^bytes=(\d+)-(\d*)$/.exec(range)
      const start=match?Number(match[1]):0,end=match&&match[2]?Math.min(size-1,Number(match[2])):size-1
      if((range&&!match)||start>end){res.writeHead(416,{'Content-Range':'bytes */'+size});res.end();return}
      const headers={'Content-Type':extname(file)==='.mp4'?'video/mp4':'video/webm','Content-Length':end-start+1,'Accept-Ranges':'bytes'}
      if(match)headers['Content-Range']=`bytes ${start}-${end}/${size}`
      res.writeHead(match?206:200,headers)
      if(req.method==='HEAD'){res.end();return}
      const stream=createReadStream(file,{start,end})
      res.on('close',()=>stream.destroy());stream.on('error',()=>res.destroy());stream.pipe(res)
      return
    }
    if(!types[extname(file)])throw Error()
    const content = await readFile(file)
    res.writeHead(200, { 'Content-Type': types[extname(file)], 'Cache-Control': 'no-cache' })
    res.end(content)
  } catch {
    res.writeHead(404)
    res.end('Page not found')
  }
}).listen(port, '0.0.0.0', () => console.log('Koritsu OS is running on http://localhost:' + port))
