// POST /api/skapa-kort  { "text": "..." }  ->  { rubrik, typ, tips, fraga, handledning }
// Anropar OpenRouter. API-nyckeln läses från miljön och skickas aldrig till webbläsaren eller loggas.

const SYSTEMPROMPT = `Du gör om en text till ett diskussionskort i en kortlek om AI på jobbet. Kortleken används av medarbetare i ett svenskt studieförbund i workshoppar och möten.

Svara ENDAST med ett JSON-objekt, utan någon annan text:
{"rubrik": "...", "typ": "...", "tips": "...", "fraga": "...", "handledning": "..."}

Regler:
- rubrik: högst 6 ord.
- typ: exakt ett av "Tips", "Dilemma", "Utmaning", "Reflektion".
- tips: 1–2 meningar, högst 35 ord. Ett konkret tips, ett påstående eller en situation.
- fraga: en öppen diskussionsfråga, högst 25 ord. Den ska inte gå att besvara med ja eller nej.
- handledning: 1–3 meningar till samtalsledaren. Säg vad samtalet kan landa i eller vad man ska tänka på.
- Skriv enkel svenska utan fackspråk.
- Hitta aldrig på siffror, studier eller källor. Om texten saknar fakta, välj typen Dilemma eller Reflektion.
- Om texten innehåller personuppgifter, ta bort dem.`;

const TYPER = ['Tips', 'Dilemma', 'Utmaning', 'Reflektion'];
const MAXLANGD = { rubrik: 60, tips: 280, fraga: 220, handledning: 500 };
const MAX_TECKEN = 1000;

// Tvingar modellen att svara med ett JSON-objekt med exakt de här fälten (structured outputs).
// Modeller som inte stöder det svarar som vanligt, och då tar tolkaSvar och det extra försöket hand om svaret.
const SVARSFORMAT = {
  type: 'json_schema',
  json_schema: {
    name: 'kort',
    strict: true,
    schema: {
      type: 'object',
      properties: {
        rubrik: { type: 'string' },
        typ: { type: 'string', enum: TYPER },
        tips: { type: 'string' },
        fraga: { type: 'string' },
        handledning: { type: 'string' },
      },
      required: ['rubrik', 'typ', 'tips', 'fraga', 'handledning'],
      additionalProperties: false,
    },
  },
};

function svara(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(data));
}

function kortaAv(text, max) {
  const t = text.replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const kapad = t.slice(0, max - 1);
  const mellanslag = kapad.lastIndexOf(' ');
  return (mellanslag > max * 0.6 ? kapad.slice(0, mellanslag) : kapad).replace(/[\s,.;:–-]+$/, '') + '…';
}

async function lasBody(req) {
  // Vercel tolkar JSON åt oss; den lokala utvecklingsservern gör det inte.
  if (req.body !== undefined) return typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
  let data = '';
  for await (const bit of req) {
    data += bit;
    if (data.length > 20000) throw new Error('för stort');
  }
  return data ? JSON.parse(data) : {};
}

export function tolkaSvar(innehall) {
  const traff = typeof innehall === 'string' ? innehall.match(/\{[\s\S]*\}/) : null;
  if (!traff) throw new Error('Svaret innehöll inget JSON-objekt.');
  const obj = JSON.parse(traff[0]);
  const kort = {};
  for (const falt of ['rubrik', 'typ', 'tips', 'fraga', 'handledning']) {
    if (typeof obj[falt] !== 'string' || !obj[falt].trim()) throw new Error(`Fältet ${falt} saknas.`);
  }
  kort.typ = TYPER.includes(obj.typ.trim()) ? obj.typ.trim() : 'Reflektion';
  for (const [falt, max] of Object.entries(MAXLANGD)) kort[falt] = kortaAv(obj[falt], max);
  return kort;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return svara(res, 405, { fel: 'Bara POST är tillåtet.' });
  }

  let text;
  try {
    text = (await lasBody(req))?.text;
  } catch {
    return svara(res, 400, { fel: 'Kunde inte läsa förfrågan.' });
  }
  if (typeof text !== 'string' || !text.trim()) return svara(res, 400, { fel: 'Texten är tom.' });
  if (text.length > MAX_TECKEN) return svara(res, 400, { fel: `Texten får vara högst ${MAX_TECKEN} tecken.` });

  const nyckel = process.env.OPENROUTER_API_KEY;
  const modell = process.env.OPENROUTER_MODEL;
  if (!nyckel || !modell) return svara(res, 500, { fel: 'AI-tjänsten är inte konfigurerad.' });

  // Texten ramas in så att modellen gör om den till ett kort i stället för att svara på den.
  // Det spelar roll när texten själv är en fråga.
  const meddelande = `Gör om texten mellan markeringarna till ett diskussionskort. Svara inte på texten, utan gör ett kort av den. Om texten innehåller namn, platser eller andra personuppgifter, ta bort dem och gör kortet ändå, utan att kommentera det. Svara bara med JSON-objektet.\n\n<<<\n${text.trim()}\n>>>`;

  // Ett nytt försök om svaret inte går att tolka, eftersom modellen ibland svarar med vanlig text.
  for (let forsok = 1; forsok <= 2; forsok++) {
    let innehall;
    try {
      const svar = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${nyckel}`,
          'Content-Type': 'application/json',
          'X-Title': 'Kortlek AI pa jobbet (demo)',
        },
        body: JSON.stringify({
          model: modell.trim(),
          max_tokens: 600,
          temperature: 0.4,
          messages: [
            { role: 'system', content: SYSTEMPROMPT },
            { role: 'user', content: meddelande },
          ],
          response_format: SVARSFORMAT,
        }),
        signal: AbortSignal.timeout(25000),
      });
      if (!svar.ok) {
        // OpenRouters felmeddelande innehåller inte nyckeln, så det går bra att logga.
        const fel = await svar.json().catch(() => null);
        console.error(`OpenRouter svarade med status ${svar.status}: ${String(fel?.error?.message ?? '').slice(0, 200)}`);
        return svara(res, 502, { fel: 'AI-tjänsten svarade inte som väntat.' });
      }
      const data = await svar.json();
      innehall = textUrSvar(data?.choices?.[0]?.message?.content);
      return svara(res, 200, tolkaSvar(innehall));
    } catch (e) {
      if (innehall === undefined) {
        console.error(`Anropet till OpenRouter misslyckades: ${e.name}`);
        return svara(res, 502, { fel: 'Kunde inte nå AI-tjänsten.' });
      }
      // Logga bara felet och svarets längd, inte själva texten.
      console.error(`Kunde inte tolka AI-svaret (försök ${forsok}, ${innehall.length} tecken): ${e.message}`);
    }
  }
  return svara(res, 502, { fel: 'AI-tjänsten gav ett svar som inte gick att tolka.' });
}

// Vissa modeller ger innehållet som en lista med delar i stället för en sträng.
function textUrSvar(innehall) {
  if (typeof innehall === 'string') return innehall;
  if (Array.isArray(innehall)) return innehall.map((d) => (typeof d === 'string' ? d : d?.text ?? '')).join('');
  return '';
}
