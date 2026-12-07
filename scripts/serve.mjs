import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve, sep, extname } from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const port = Number(process.env.PORT || 3000);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const allowed = /^\/(?:index\.html|config\.js|(?:js|css|assets)\/[\w./-]+)$/;
const server = createServer(async (req, res) => {
  if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405); res.end(); return; }
  try {
    let pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (pathname === '/') pathname = '/index.html';
    const path = resolve(root, `.${pathname}`);
    if (!allowed.test(pathname) || !path.startsWith(root.endsWith(sep) ? root : root + sep)) {
      res.writeHead(404); res.end('Não encontrado'); return;
    }
    const content = await readFile(path);
    res.writeHead(200, { 'Content-Type': `${types[extname(path)] || 'application/octet-stream'}; charset=utf-8`, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    res.end(req.method === 'HEAD' ? undefined : content);
  } catch { res.writeHead(404); res.end('Não encontrado'); }
});
server.listen(port, '127.0.0.1', () => console.log(`Estoque Fácil: http://localhost:${port}`));
server.on('error', error => { console.error(`Não foi possível iniciar: ${error.code}`); process.exitCode = 1; });
