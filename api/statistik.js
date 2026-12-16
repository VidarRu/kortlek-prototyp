// GET /api/statistik  visar hur många gånger någon har loggat in, totalt och per dag.
// Sidan nås bara av den som är inloggad (middleware.js spärrar den annars).
import { enkelSida, SISTA_DAG } from '../lib/inloggning.js';
import { hamtaInloggningar } from '../lib/raknare.js';

function datumText(dag) {
  return new Date(`${dag}T12:00:00Z`).toLocaleDateString('sv-SE', {
    weekday: 'short', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
  });
}

function skicka(res, status, html) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(html);
}

export default async function handler(req, res) {
  let rader;
  try {
    rader = await hamtaInloggningar();
  } catch (e) {
    console.error(`Kunde inte hämta statistiken: ${e.message}`);
    return skicka(res, 502, enkelSida('Statistik', '<h1>Statistik</h1><p>Det gick inte att hämta statistiken just nu. Försök igen om en stund.</p><p><a href="/">Tillbaka till kortleken</a></p>'));
  }

  if (rader === null) {
    return skicka(res, 200, enkelSida('Statistik', `<h1>Statistik</h1>
<p>Räknaren är inte inkopplad än. Lägg till Upstash Redis under Storage i Vercel och koppla den till projektet.</p>
<p><a href="/">Tillbaka till kortleken</a></p>`));
  }

  const totalt = rader.reduce((summa, r) => summa + r.antal, 0);
  const tabell = rader.length
    ? `<table>
<thead><tr><th scope="col">Dag</th><th scope="col">Inloggningar</th></tr></thead>
<tbody>
${rader.map((r) => `<tr><td>${datumText(r.dag)}</td><td>${r.antal}</td></tr>`).join('\n')}
</tbody>
</table>`
    : '<p>Ingen har loggat in än.</p>';

  return skicka(res, 200, enkelSida('Statistik', `<h1>Inloggningar</h1>
<p class="stor">${totalt}</p>
<p class="dov">inloggningar totalt. Demon är öppen till och med den ${SISTA_DAG}.</p>
${tabell}
<p class="dov">Varje inloggning räknas, så samma person kan räknas flera gånger, till exempel från både dator och mobil. Bara datum och antal sparas.</p>
<p><a href="/">Tillbaka till kortleken</a></p>`));
}
