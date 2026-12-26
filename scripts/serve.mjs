// Tiny static server for the end-to-end tests: serves dist/ on http://localhost:4173.
//
// The tests used to open dist/lie-detector-alarm.html as a file:// URL, but in
// automated Chromium localStorage on file:// pages doesn't reliably survive a
// reload (about 1 run in 5 lost saved settings), which made the "remembered
// after reload" tests flaky. A real http origin keeps storage properly.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIST = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const PORT = Number(process.env.PORT) || 4173;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' };

createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([/\\])+/, '');
  if (path.startsWith('..')) { res.writeHead(403).end(); return; }
  try {
    const body = await readFile(join(DIST, path || 'lie-detector-alarm.html'));
    res.writeHead(200, { 'content-type': TYPES[extname(path)] || 'application/octet-stream' }).end(body);
  } catch {
    res.writeHead(404).end('not found');
  }
}).listen(PORT, () => console.log(`serving dist/ on http://localhost:${PORT}`));
