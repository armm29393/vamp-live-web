// Shows the website on this computer only, as GitHub Pages will. Opened straight from its files it has no Thai letters.
//   node tools/serve.mjs [<port> [<the folder of the website>]]      then open the address it prints; ctrl-C ends it
import { createServer } from 'node:http'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

export const site = join(dirname(fileURLToPath(import.meta.url)), '../docs')
const kinds = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' }
/** Port 0 takes one that is free. Gives the server and its address. */
export const serve = (folder = site, port = 0) => new Promise((ok, no) => {
    const server = createServer((q, r) => {
        const path = normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)), f = join(folder, path.endsWith('/') ? `${path}index.html` : path)
        if (!existsSync(f) || statSync(f).isDirectory()) return r.writeHead(404).end()
        r.writeHead(200, { 'content-type': kinds[extname(f)] ?? 'application/octet-stream', 'cache-control': 'no-store' }).end(readFileSync(f))
    })
    server.on('error', no).listen(port, '127.0.0.1', 511, () => ok({ server, address: `http://127.0.0.1:${server.address().port}/` }))
})
if (process.argv[1] === fileURLToPath(import.meta.url)) console.log((await serve(process.argv[3], +(process.argv[2] ?? 8700))).address)
