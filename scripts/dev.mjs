// Enkel lokal server för att prova demon utan Vercel. Den kör samma inloggningsspärr som Vercel.
// Kör: DEMO_ANVANDARE=... DEMO_LOSENORD=... OPENROUTER_API_KEY=... OPENROUTER_MODEL=... node scripts/dev.mjs
// (öppna http://localhost:3000)
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import middleware from '../middleware.js';
import skapaKort from '../api/skapa-kort.js';
import loggaIn from '../api/logga-in.js';
import loggaUt from '../api/logga-ut.js';
import statistik from '../api/statistik.js';

const rot = join(dirname(fileURLToPath(import.meta.url)), '..');
const typer = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml' };
const port = Number(process.env.PORT) || 3000;
const funktioner = {
  '/api/skapa-kort': skapaKort,
  '/api/logga-in': loggaIn,
  '/api/logga-ut': loggaUt,
  '/api/statistik': statistik,
};

// Kör middleware.js som Vercel gör: släpp igenom anropet eller skicka dess svar.
async function sparr(req, res) {
  const svar = await middleware(new Request(new URL(req.url, `http://localhost:${port}`), {
    method: req.method,
    headers: { cookie: req.headers.cookie ?? '' },
  }));
  if (svar.headers.get('x-middleware-next') === '1') return false;
  res.statusCode = svar.status;
  svar.headers.forEach((varde, namn) => res.setHeader(namn, varde));
  res.end(Buffer.from(await svar.arrayBuffer()));
  return true;
}

createServer(async (req, res) => {
  if (await sparr(req, res)) return;
  const sokvag = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (funktioner[sokvag]) return funktioner[sokvag](req, res);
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
