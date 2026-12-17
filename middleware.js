// Spärr framför hela demon. Vercel kör filen före varje anrop, även till /api.
// 1. Efter sista dagen visas bara "Demon har avslutats".
// 2. Annars krävs inloggning, utom för själva inloggningssidan.
import { harGattUt, arInloggad, uppgifter, avslutadSida, enkelSida } from './lib/inloggning.js';

const OPPNA = new Set(['/logga-in', '/logga-in.html', '/api/logga-in']);

// Samma sak som next() i @vercel/functions: låt anropet gå vidare oförändrat.
function fortsatt() {
  return new Response(null, { headers: { 'x-middleware-next': '1' } });
}

function html(status, innehall) {
  return new Response(innehall, {
    status,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

export default async function middleware(request) {
  const url = new URL(request.url);
  const sokvag = url.pathname;

  if (harGattUt()) {
    if (sokvag.startsWith('/api/')) return Response.json({ fel: 'Demon har avslutats.' }, { status: 403 });
    return html(403, avslutadSida());
  }

  // Utan användarnamn och lösenord i Vercel är sidan stängd, i stället för öppen för alla.
  if (!uppgifter()) {
    return html(503, enkelSida('Inloggningen är inte inställd', `<h1>Inloggningen är inte inställd</h1>
<p>Lägg in <code>DEMO_ANVANDARE</code> och <code>DEMO_LOSENORD</code> under Environment Variables i Vercel och driftsätt på nytt.</p>`));
  }

  if (OPPNA.has(sokvag)) return fortsatt();
  if (await arInloggad(request.headers.get('cookie'))) return fortsatt();

  // Statistiken och utloggningen är sidor, så där skickas man till inloggningen i stället.
  const sidor = ['/api/statistik', '/api/logga-ut'];
  if (sokvag.startsWith('/api/') && !sidor.includes(sokvag)) {
    return Response.json({ fel: 'Du behöver logga in.' }, { status: 401 });
  }

  const inloggning = new URL('/logga-in.html', url);
  if (sokvag !== '/') inloggning.searchParams.set('nasta', sokvag + url.search);
  return Response.redirect(inloggning, 302);
}
