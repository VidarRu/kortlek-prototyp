// Gemensamt för inloggningen: sista dagen, kakan och kontrollen av den.
// Används av middleware.js (som spärrar hela sidan) och av api/logga-in.js.
// Bara Web Crypto används, så filen fungerar både i Vercels middleware och i Node.

// Demon går att använda till och med den 31 januari 2027 (svensk tid).
// Ändra här för att förlänga den.
export const SISTA_DAG = '31 januari 2027';
export const UTGANG = new Date('2027-02-01T00:00:00+01:00');

export const KAKA = 'kortlek-inloggning';

export function harGattUt(nu = new Date()) {
  return nu >= UTGANG;
}

// Användarnamn och lösenord läses från Vercels miljövariabler.
export function uppgifter() {
  const anvandare = process.env.DEMO_ANVANDARE?.trim();
  const losenord = process.env.DEMO_LOSENORD?.trim();
  return anvandare && losenord ? { anvandare, losenord } : null;
}

// Kakans värde är en HMAC som bygger på användarnamnet och lösenordet.
// Den går inte att gissa sig till, och byter man lösenord blir alla gamla inloggningar ogiltiga.
export async function biljett({ anvandare, losenord }) {
  const kodare = new TextEncoder();
  const nyckel = await crypto.subtle.importKey(
    'raw',
    kodare.encode(`${anvandare}\n${losenord}`),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signatur = await crypto.subtle.sign('HMAC', nyckel, kodare.encode('kortlek-inloggad'));
  return [...new Uint8Array(signatur)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function lasKaka(cookieHeader, namn = KAKA) {
  for (const del of (cookieHeader || '').split(';')) {
    const [nyckel, ...varde] = del.trim().split('=');
    if (nyckel === namn) return varde.join('=');
  }
  return null;
}

// Jämför utan att avslöja hur många tecken som stämmer.
export function lika(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let skillnad = 0;
  for (let i = 0; i < a.length; i++) skillnad |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return skillnad === 0;
}

export async function arInloggad(cookieHeader) {
  const u = uppgifter();
  if (!u) return false;
  return lika(lasKaka(cookieHeader), await biljett(u));
}

export function sattKaka(varde) {
  return `${KAKA}=${varde}; Path=/; HttpOnly; Secure; SameSite=Lax; Expires=${UTGANG.toUTCString()}`;
}

export function rensaKaka() {
  return `${KAKA}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}

// Tillåt bara adresser inom sidan, så att inloggningen inte kan skicka vidare till en annan webbplats.
export function sakerAdress(nasta) {
  return typeof nasta === 'string' && /^\/(?![/\\])/.test(nasta) ? nasta : '/';
}

// En enkel sida i samma mörka stil som demon, för spärren och statistiken.
export function enkelSida(titel, innehall) {
  return `<!DOCTYPE html>
<html lang="sv">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${titel}</title>
<style>
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 1.5rem; box-sizing: border-box;
         background: #12100E; color: #F4EFE8; font: 1.125rem/1.6 system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif; }
  main { width: 100%; max-width: 32rem; background: #1D1A17; border: 2px solid #F28C38; border-radius: 18px; padding: 2rem; box-sizing: border-box; }
  h1 { margin: 0 0 1rem; font: 600 1.75rem/1.2 "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif; }
  p { margin: 0 0 1rem; }
  a { color: #FFA65E; }
  a:focus-visible { outline: 3px solid #FFA65E; outline-offset: 3px; }
  table { width: 100%; border-collapse: collapse; margin: 0 0 1rem; }
  th, td { text-align: left; padding: .4rem 0; border-bottom: 1px solid #3B352F; }
  td:last-child, th:last-child { text-align: right; }
  .stor { font-size: 3rem; font-weight: 700; color: #F28C38; line-height: 1; margin-bottom: .25rem; }
  .dov { color: #B9B0A4; font-size: 1rem; }
</style>
</head>
<body>
<main>
${innehall}
</main>
</body>
</html>`;
}

export function avslutadSida() {
  return enkelSida('Demon har avslutats', `<h1>Demon har avslutats</h1>
<p>Demon av den digitala kortleken gick att använda till och med den ${SISTA_DAG}.</p>
<p class="dov">Demo framtagen av AI-Folkbildaren och DigiGuiden inför offert till Studieförbundet Bilda.</p>`);
}
