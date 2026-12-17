# Kortlek: AI på jobbet – demo

En prototyp av den digitala kortleken som följer med offerten till Studieförbundet Bilda (projektet AI-redo). Demon visar tre saker:

1. Att en samtalsledare kan köra kortleken digitalt, till exempel på en delad skärm i Teams.
2. Att man kan välja bland paketen: baskortleken, fem rollpaket och fem temapaket (47 kort).
3. Att man kan skriva en text och låta AI göra om den till ett eget kort.

Demon kräver inloggning med ett gemensamt användarnamn och lösenord, och den går att använda till och med den 31 januari 2027. Egna kort sparas bara i webbläsaren (`localStorage`). Sidan är vanlig HTML, CSS och JavaScript utan ramverk eller byggsteg. AI-anropet går via serverfunktionen `api/skapa-kort.js`, som anropar OpenRouter.

## Ändra korten

Korttexterna redigeras i `kortlek.md`. Skapa sedan `data/kortlek.json` på nytt:

```bash
node scripts/md-till-json.mjs
```

Skriptet kontrollerar att alla kort har typ, rubrik, tips, fråga och handledning, och skriver ut hur många kort varje paket har.

## Miljövariabler

| Variabel | Vad den är |
| --- | --- |
| `OPENROUTER_API_KEY` | API-nyckel från openrouter.ai. Skapa en nyckel bara för demon och sätt en kreditgräns på den, till exempel 5 USD. |
| `OPENROUTER_MODEL` | Modellens id från openrouter.ai/models, i formen `leverantör/modell`. Demon använder `anthropic/claude-haiku-5.5`. |

| `DEMO_ANVANDARE` | Det gemensamma användarnamnet, till exempel `bilda`. Stora och små bokstäver spelar ingen roll. |
| `DEMO_LOSENORD` | Det gemensamma lösenordet. Om du byter det loggas alla ut. |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | Sätts automatiskt när du kopplar Upstash Redis till projektet (se nedan). |

Utan `DEMO_ANVANDARE` och `DEMO_LOSENORD` är sidan stängd och visar "Inloggningen är inte inställd".

Nyckeln används bara i serverfunktionen. Den skickas aldrig till webbläsaren och loggas inte.

I webbläsaren finns också en spärr på 20 AI-skapade kort per dag. Den är bara en spärr i gränssnittet och går att kringgå, så det riktiga skyddet är kreditgränsen på nyckeln.

## Inloggning, sista dag och statistik

- `middleware.js` körs av Vercel före varje anrop och släpper bara in den som har loggat in. Den som har loggat in en gång förblir inloggad i den webbläsaren fram till sista dagen. Länken **Logga ut** finns i sidfoten.
- Efter den **31 januari 2027** visar hela sidan bara "Demon har avslutats", och AI-funktionen stängs. Vill du förlänga demon ändrar du `UTGANG` och `SISTA_DAG` i `lib/inloggning.js`. Ändra också datumet i `logga-in.html`.
- Varje lyckad inloggning räknas. Siffrorna, totalt och per dag, finns på **/api/statistik** (länken **Statistik** i sidfoten). Bara datum och antal sparas, inga namn eller IP-adresser. Förhandsversioner räknas för sig, så testinloggningar syns inte i produktionens siffror.
- Med ett gemensamt användarnamn räknas inloggningar, inte personer. Samma person räknas igen om den loggar in från en annan webbläsare.

**Koppla på räknaren:** I Vercel, öppna projektet och välj *Storage → Create Database → Upstash (Redis)*. Välj gratisplanen och koppla databasen till projektet. Då sätts `KV_REST_API_URL` och `KV_REST_API_TOKEN` automatiskt. Driftsätt sedan på nytt. Utan räknaren fungerar inloggningen ändå, men statistiksidan säger att räknaren inte är inkopplad.

### Vald modell

Demon använder **`anthropic/claude-haiku-5.5`**. Den är snabb (2–3 sekunder per kort), skriver bra svenska och kostar ungefär 0,1 öre per kort. Den stöder också *structured outputs*, så funktionen kan kräva ett svar med exakt de fem fälten.

I testerna blev vanliga texter kort varje gång. Texter där en namngiven person nämns misslyckas ibland, och då öppnas formuläret "Skriv kortet själv". Personuppgifter tas bort ur kortet när det lyckas.

Byt modell genom att ändra `OPENROUTER_MODEL` i Vercel och driftsätta på nytt. Välj en modell som stöder `structured_outputs` (det står på modellens sida på openrouter.ai). Andra modeller fungerar också, men oftare med ett extra försök. Om OpenRouter säger nej står orsaken i Vercels logg (*Logs*).

## Prova lokalt

```bash
DEMO_ANVANDARE=bilda DEMO_LOSENORD=testa OPENROUTER_API_KEY=din-nyckel OPENROUTER_MODEL=anthropic/claude-haiku-5.5 node scripts/dev.mjs
```

Öppna sedan http://localhost:3000 och logga in. Den lokala servern kör samma spärr som Vercel. Utan OpenRouter-variablerna fungerar allt utom AI-anropet, och då öppnas reservvägen "Skriv kortet själv".

## Driftsättning

1. **GitHub:** Koden ligger i repot `kortlek-prototyp`. Vercel driftsätter grenen `main` som produktion. Andra grenar får en egen förhandsadress.
2. **OpenRouter:** Skapa en ny API-nyckel för demon på openrouter.ai, sätt en kreditgräns och välj en snabb och billig modell.
3. **Vercel:** Välj *Add New → Project*, importera repot och behåll inställningarna (Framework Preset: *Other*, inget byggkommando). Lägg in `OPENROUTER_API_KEY`, `OPENROUTER_MODEL`, `DEMO_ANVANDARE` och `DEMO_LOSENORD` under *Environment Variables* och klicka på *Deploy*. Koppla sedan på Upstash Redis enligt avsnittet om statistik.
4. **Test:** Öppna adressen som slutar på `.vercel.app`, logga in och skapa ett kort med AI. Titta sedan på Statistik i sidfoten. Varje ny push till `main` driftsätts sedan automatiskt.

Om du ändrar miljövariablerna efteråt måste du driftsätta på nytt (*Deployments → Redeploy*) för att ändringen ska gälla.

## Demovideo

`demovideo/kortlek-demo.mp4` är en skärminspelning på 3 minuter med inbrända undertexter. Samma undertexter finns som `.srt` och `.vtt`, och `demovideo/tillganglighetstext.md` har en alt-text och en beskrivning av videon.

Gör om videon när sidan har ändrats. Det kräver Playwright med Chromium, ffmpeg och en skärm (på Linux utan skärm används `xvfb-run`). Undertexterna kräver dessutom typsnitten Barlow Condensed, IBM Plex Sans och Lora från Google Fonts. Ange `DEMO_URL` för att spela in en förhandsversion i stället för produktionen.

```bash
DEMO_ANVANDARE=... DEMO_LOSENORD=... xvfb-run -a -s "-screen 0 1920x1080x24" node scripts/demovideo/spela-in.cjs
node scripts/demovideo/bygg.cjs
```

Inspelningen loggar in på den driftsatta sidan innan den börjar spela in, och den inloggningen räknas också. Den gör ett riktigt AI-anrop, och korten blandas olika varje gång. Uppdatera därför beskrivningen i `tillganglighetstext.md` efteråt.

## Filer

```
index.html, style.css, app.js   gränssnittet
data/kortlek.json               korten (skapas från kortlek.md)
kortlek.md                      källan till korten
api/skapa-kort.js               serverfunktionen som anropar OpenRouter
middleware.js                   spärren: inloggning och sista dag
logga-in.html                   inloggningssidan
api/logga-in.js, logga-ut.js    loggar in (och räknar) och loggar ut
api/statistik.js                visar antal inloggningar
lib/                            delad kod för inloggning och räknare
scripts/md-till-json.mjs        gör om kortlek.md till JSON
scripts/dev.mjs                 lokal server för test
scripts/demovideo/              spelar in och bygger demovideon
demovideo/                      demovideon med undertexter och tillgänglighetstext
```
