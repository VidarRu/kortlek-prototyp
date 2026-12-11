# Kortlek: AI på jobbet – demo

En prototyp av den digitala kortleken som följer med offerten till Studieförbundet Bilda (projektet AI-redo). Demon visar tre saker:

1. Att en samtalsledare kan köra kortleken digitalt, till exempel på en delad skärm i Teams.
2. Att man kan välja bland paketen: baskortleken, fem rollpaket och fem temapaket (47 kort).
3. Att man kan skriva en text och låta AI göra om den till ett eget kort.

Egna kort sparas bara i webbläsaren (`localStorage`). Sidan är vanlig HTML, CSS och JavaScript utan ramverk eller byggsteg. AI-anropet går via serverfunktionen `api/skapa-kort.js`, som anropar OpenRouter.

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
| `OPENROUTER_MODEL` | Modellens id från openrouter.ai/models, i formen `leverantör/modell`. Välj en snabb och billig modell som skriver bra svenska. |

Nyckeln används bara i serverfunktionen. Den skickas aldrig till webbläsaren och loggas inte.

I webbläsaren finns också en spärr på 20 AI-skapade kort per dag. Den är bara en spärr i gränssnittet och går att kringgå, så det riktiga skyddet är kreditgränsen på nyckeln.

## Prova lokalt

```bash
OPENROUTER_API_KEY=din-nyckel OPENROUTER_MODEL=leverantör/modell node scripts/dev.mjs
```

Öppna sedan http://localhost:3000. Utan variablerna fungerar allt utom AI-anropet, och då öppnas reservvägen "Skriv kortet själv".

## Driftsättning

1. **GitHub:** Koden ligger i repot `kortlek-prototyp`. Vercel driftsätter grenen `main` som produktion. Andra grenar får en egen förhandsadress.
2. **OpenRouter:** Skapa en ny API-nyckel för demon på openrouter.ai, sätt en kreditgräns och välj en snabb och billig modell.
3. **Vercel:** Välj *Add New → Project*, importera repot och behåll inställningarna (Framework Preset: *Other*, inget byggkommando). Lägg in `OPENROUTER_API_KEY` och `OPENROUTER_MODEL` under *Environment Variables* och klicka på *Deploy*.
4. **Test:** Öppna adressen som slutar på `.vercel.app` och skapa ett kort med AI. Varje ny push till `main` driftsätts sedan automatiskt.

Om du ändrar miljövariablerna efteråt måste du driftsätta på nytt (*Deployments → Redeploy*) för att ändringen ska gälla.

## Filer

```
index.html, style.css, app.js   gränssnittet
data/kortlek.json               korten (skapas från kortlek.md)
kortlek.md                      källan till korten
api/skapa-kort.js               serverfunktionen som anropar OpenRouter
scripts/md-till-json.mjs        gör om kortlek.md till JSON
scripts/dev.mjs                 lokal server för test
```
