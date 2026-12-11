// Enkel lokal server för att prova demon utan Vercel.
// Kör: OPENROUTER_API_KEY=... OPENROUTER_MODEL=... node scripts/dev.mjs   (öppna http://localhost:3000)
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import handler from '../api/skapa-kort.js';

const rot = join(dirname(fileURLToPath(import.meta.url)), '..');
const typer = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml' };
const port = Number(process.env.PORT) || 3000;

createServer(async (req, res) => {
  const sokvag = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (sokvag === '/api/skapa-kort') return handler(req, res);
  const fil = normalize(join(rot, sokvag === '/' ? 'index.html' : sokvag));
  if (!fil.startsWith(rot) || fil.includes(`${rot}/api`)) { res.statusCode = 404; return res.end(); }
  try {
    const innehall = await readFile(fil);
    res.setHeader('Content-Type', `${typer[extname(fil)] || 'application/octet-stream'}; charset=utf-8`);
    res.end(innehall);
  } catch {
    res.statusCode = 404;
    res.end('Hittades inte');
  }
}).listen(port, () => console.log(`Demon körs på http://localhost:${port}`));
