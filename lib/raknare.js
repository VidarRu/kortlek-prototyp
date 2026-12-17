// Räknar inloggningar per dag i Upstash Redis (läggs till via Vercel: Storage → Upstash Redis).
// Bara datum och antal sparas, aldrig namn, IP-adresser eller andra personuppgifter.
// Om Upstash inte är inkopplat eller inte svarar fungerar inloggningen ändå, men den räknas inte.

// Förhandsversioner och lokala tester delar databas med produktionen, så de räknas under en
// egen nyckel. Då påverkar testinloggningar inte siffrorna för den riktiga demon.
const NYCKEL = process.env.VERCEL_ENV === 'production' ? 'kortlek:inloggningar' : 'kortlek:inloggningar:test';

function upstash() {
  // Vercel sätter KV_REST_API_*; ett eget Upstash-konto ger UPSTASH_REDIS_REST_*.
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? { url, token } : null;
}

async function kommando(...delar) {
  const u = upstash();
  if (!u) return { ejInstallt: true };
  const svar = await fetch(u.url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${u.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(delar),
    signal: AbortSignal.timeout(3000),
  });
  const data = await svar.json().catch(() => null);
  if (!svar.ok || data?.error) throw new Error(`Upstash svarade med status ${svar.status}`);
  return { resultat: data.result };
}

// Dagens datum i svensk tid, till exempel 2026-12-16.
export function idag(nu = new Date()) {
  return nu.toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' });
}

export async function raknaInloggning() {
  try {
    const { ejInstallt } = await kommando('HINCRBY', NYCKEL, idag(), '1');
    if (ejInstallt) console.warn('Inloggningen räknades inte: Upstash är inte inkopplat.');
  } catch (e) {
    console.error(`Kunde inte räkna inloggningen: ${e.message}`);
  }
}

// Returnerar [{ dag, antal }] med senaste dagen först, eller null om Upstash inte är inkopplat.
export async function hamtaInloggningar() {
  const { ejInstallt, resultat } = await kommando('HGETALL', NYCKEL);
  if (ejInstallt) return null;
  const rader = [];
  for (let i = 0; i + 1 < (resultat?.length ?? 0); i += 2) {
    rader.push({ dag: resultat[i], antal: Number(resultat[i + 1]) || 0 });
  }
  return rader.sort((a, b) => b.dag.localeCompare(a.dag));
}
