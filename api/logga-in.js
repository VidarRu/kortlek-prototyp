// POST /api/logga-in  (formulär med anvandare, losenord och nasta)
// Stämmer uppgifterna sätts en kaka som gäller till sista dagen, och inloggningen räknas.
import { uppgifter, biljett, lika, sattKaka, sakerAdress, harGattUt } from '../lib/inloggning.js';
import { raknaInloggning } from '../lib/raknare.js';

async function lasFormular(req) {
  // Vercel tolkar formuläret åt oss; den lokala utvecklingsservern gör det inte.
  if (req.body && typeof req.body === 'object') return req.body;
  let data = typeof req.body === 'string' ? req.body : '';
  if (req.body === undefined) {
    for await (const bit of req) {
      data += bit;
      if (data.length > 5000) throw new Error('för stort');
    }
  }
  return Object.fromEntries(new URLSearchParams(data));
}

function skickaTill(res, adress, kaka) {
  res.statusCode = 303;
  res.setHeader('Location', adress);
  res.setHeader('Cache-Control', 'no-store');
  if (kaka) res.setHeader('Set-Cookie', kaka);
  res.end();
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.statusCode = 405;
    return res.end();
  }

  let formular;
  try {
    formular = await lasFormular(req);
  } catch {
    formular = {};
  }
  const nasta = sakerAdress(formular.nasta);
  const tillbaka = (fel) => `/logga-in.html?fel=${fel}${nasta !== '/' ? `&nasta=${encodeURIComponent(nasta)}` : ''}`;

  const ratt = uppgifter();
  if (!ratt || harGattUt()) return skickaTill(res, '/');

  const anvandare = String(formular.anvandare ?? '').trim();
  const losenord = String(formular.losenord ?? '').trim();
  // Användarnamnet får skrivas med valfria stora och små bokstäver.
  const ok = lika(anvandare.toLowerCase(), ratt.anvandare.toLowerCase()) & lika(losenord, ratt.losenord);

  if (!ok) {
    // En kort paus gör det långsammare att gissa lösenordet.
    await new Promise((r) => setTimeout(r, 1000));
    return skickaTill(res, tillbaka('1'));
  }

  await raknaInloggning();
  return skickaTill(res, nasta, sattKaka(await biljett(ratt)));
}
