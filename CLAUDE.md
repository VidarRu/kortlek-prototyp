# Digital kortlek – demo till Bilda-offerten

## Syfte

Det här är en snabb prototyp som ska följa med offerten till Studieförbundet Bilda (projektet AI-redo). Den ska visa tre saker:

1. Att en samtalsledare kan köra kortleken digitalt, till exempel på en delad skärm.
2. Att man kan bläddra bland kortlekens paket: en baskortlek, rollpaket och temapaket.
3. Att man kan skriva en text och få den omgjord till ett eget kort med hjälp av AI.

Demon ska kunna byggas på ungefär en timme. Enkelhet går före allt annat. Den som tittar på demon är Bildas projektledare och Rasmus Eriksson (DigiGuiden), som vi gör offerten tillsammans med.

**Ingår inte:** användarkonton, databas, delning mellan användare, foto- eller bilduppladdning, ramverk som React eller Next.js, och byggsteg.

## Teknik

- En statisk webbplats: `index.html`, `style.css` och `app.js` i vanlig JavaScript, utan ramverk.
- En serverfunktion på Vercel, `api/skapa-kort.js` (Node, ES-moduler), som anropar OpenRouter.
- Korten ligger i `data/kortlek.json`. Den filen skapas från `kortlek.md` (se nedan).
- Egna kort sparas i webbläsarens `localStorage` under nyckeln `kortlek-egna-kort`. Läsning och skrivning ska ligga i `try/catch`.
- `package.json` innehåller bara `"type": "module"`. Inga beroenden behövs, eftersom `fetch` finns inbyggt i Node 20.

Filstruktur:

```
index.html
style.css
app.js
data/kortlek.json
kortlek.md            ← källan till korten; redigeras av människor
api/skapa-kort.js
api/logga-in.js, api/logga-ut.js, api/statistik.js
middleware.js        ← spärrar hela sidan (inloggning och sista dag)
lib/inloggning.js, lib/raknare.js
logga-in.html
package.json
README.md
CLAUDE.md
docs/FF_Form_och_Funktion.md   ← grafisk profil
```

## Steg 1: Gör om kortlek.md till JSON

Läs `kortlek.md` och skriv `data/kortlek.json` med den här strukturen:

```json
{
  "paket": [
    { "id": "bas", "namn": "Baskortlek", "grupp": "bas" },
    { "id": "administratorer", "namn": "Administratörer", "grupp": "roll" }
  ],
  "kort": [
    {
      "id": "B01",
      "paket": "bas",
      "typ": "Tips",
      "rubrik": "Den ojämna gränsen",
      "tips": "...",
      "fraga": "...",
      "handledning": "...",
      "kalla": { "namn": "...", "url": "..." }
    }
  ]
}
```

- `kalla` är `null` när raden `Källa:` är tom.
- Ändra inte texterna. Skriv också ett litet skript, `scripts/md-till-json.mjs`, så att JSON-filen kan skapas på nytt när texterna i `kortlek.md` ändras. Kör det med `node scripts/md-till-json.mjs`.
- Kontrollera att det blir exakt 47 kort i 11 paket.

## Steg 2: Gränssnittet

### Startvy: välj paket
- Paketen visas som valbara brickor, grupperade under rubrikerna **Baskortlek**, **Rollpaket**, **Temapaket** och **Mina kort**. Mina kort visas bara om det finns egna kort.
- Grupperna skiljs åt med ord och form, inte med färg (se Utseende): rubriken över varje grupp och paketets namn i kortets band.
- Under brickorna finns knapparna **Starta samtal** (blandar de valda paketen) och **Bläddra**.

### Samtalsläge: ett kort i taget
- Kortet är stort och har ungefär samma proportioner som ett spelkort (5:7).
- **Framsida:** färgband med paketets namn, kortets typ (Tips, Dilemma, Utmaning eller Reflektion), rubrik, tipstext och diskussionsfrågan i fetstil.
- **Baksida:** rubriken "Till samtalsledaren", handledningstexten och källan som en länk som öppnas i en ny flik.
- Kortet vänds med en kort animering när man klickar på det eller trycker på mellanslag.
- Pilknapparna, och piltangenterna, går till nästa och föregående kort. Visa "Kort 3 av 12".
- Knappen **Blanda om** blandar korten på nytt.
- Knappen **Helskärm** använder Fullscreen API. Texten ska gå att läsa på en delad skärm i Teams.

### Bläddra
- Ett rutnät med alla valda kort, ordnade efter paket. Klickar man på ett kort öppnas det i samtalsläge.

### Skapa eget kort
- En textruta med etiketten "Skriv en fråga, ett tips eller en erfarenhet". Den rymmer högst 1 000 tecken, och en räknare visar hur många som har skrivits.
- Under rutan står: "Skriv inte personuppgifter. Texten skickas till en AI-tjänst."
- Knappen **Gör om till kort** anropar `POST /api/skapa-kort`. Medan anropet pågår visas en enkel laddningsanimering.
- Svaret visas som förhandsgranskning i ett formulär där alla fält går att ändra: rubrik, typ (ett val), tips, fråga och handledning. Därefter finns knapparna **Spara i Mina kort** och **Börja om**.
- Länken **Skriv kortet själv** öppnar samma formulär tomt. Det är också reservvägen om AI-anropet misslyckas. Visa då ett vänligt felmeddelande och öppna det tomma formuläret.
- Egna kort får paketet `egna` och ett id som `E-<tidsstämpel>`.

### Mina kort
- En lista över egna kort med knapparna **Ändra** och **Ta bort**. Ta bort kräver en bekräftelse i gränssnittet, inte `confirm()`.

### Demobanner, alltid synlig, diskret
> **Demo.** Egna kort sparas bara i din webbläsare. I den färdiga versionen kan korten delas med alla samtalsledare i organisationen.

Sidfot: "Demo framtagen av AI-Folkbildaren och DigiGuiden inför offert till Studieförbundet Bilda." Använd inte Bildas logotyp eller grafiska profil.

## Steg 3: Serverfunktionen `api/skapa-kort.js`

- Den tar bara emot `POST` med JSON-innehållet `{ "text": "..." }`. Texten avvisas med status 400 om den är tom eller längre än 1 000 tecken.
- Den anropar `https://openrouter.ai/api/v1/chat/completions` med:
  - `Authorization: Bearer ${process.env.OPENROUTER_API_KEY}`
  - `model: process.env.OPENROUTER_MODEL`
  - `max_tokens: 600` och `temperature: 0.4`
- Systemprompt, ordagrant:

```
Du gör om en text till ett diskussionskort i en kortlek om AI på jobbet. Kortleken används av medarbetare i ett svenskt studieförbund i workshoppar och möten.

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
- Om texten innehåller personuppgifter, ta bort dem.
```

- Svaret tolkas säkert. Plocka ut det första `{...}` i texten och kör `JSON.parse`. Kontrollera att alla fem fält finns och att `typ` har ett tillåtet värde (annars blir det `"Reflektion"`). Korta av fälten om de är för långa. Om något går fel returneras status 502 med `{ "fel": "..." }`.
- API-nyckeln får aldrig skickas till webbläsaren eller loggas.

**Skydd mot missbruk:**
1. Det viktiga skyddet: OpenRouter-nyckeln skapas med en kreditgräns, till exempel 5 USD. Vidar gör det själv i OpenRouters gränssnitt.
2. En räknare i webbläsaren tillåter högst 20 AI-skapade kort per dag. Den är bara en spärr i gränssnittet, och det ska framgå av en kommentar i koden.

## Steg 4: README.md

README.md ska vara kort och skriven på svenska. Den ska förklara vad demon är, hur man skapar `data/kortlek.json` på nytt och vilka två miljövariabler som behövs: `OPENROUTER_API_KEY` och `OPENROUTER_MODEL`. Den ska också beskriva hur man driftsätter enligt avsnittet nedan.

## Inloggning och statistik (tillagt i december 2026)

- Hela demon ligger bakom ett gemensamt användarnamn och lösenord, som läses från miljövariablerna `DEMO_ANVANDARE` och `DEMO_LOSENORD`. Utan dem är sidan stängd.
- `middleware.js` körs av Vercel före varje anrop. Efter den 31 januari 2027 (`UTGANG` i `lib/inloggning.js`) visar den bara "Demon har avslutats", och `/api` svarar med 403.
- Inloggningen sätter en HttpOnly-kaka (en HMAC av användarnamn och lösenord) som gäller till sista dagen.
- Varje lyckad inloggning räknas per dag i Upstash Redis (`HINCRBY kortlek:inloggningar <datum> 1`). Bara datum och antal sparas, inga personuppgifter. Om Upstash saknas fungerar inloggningen ändå. Siffrorna visas på `/api/statistik`. Utanför produktion (`VERCEL_ENV` är inte `production`) används nyckeln `kortlek:inloggningar:test`.
- Inga beroenden: `next()` i middleware ersätts av ett svar med huvudet `x-middleware-next: 1`.

## Utseende

- Följ den grafiska profilen F/F – Form & Funktion i `docs/FF_Form_och_Funktion.md` (ändrat på Vidars önskemål, ersätter det mörka temat).
  - Ljus läsyta i papper (#F6F4EF), vita kort och text i grafit (#202522). Signalröd (#D94C30) bara där blicken ska stanna: diskussionsfrågan, valda paket, aktiv meny, fokus. Mörkröd (#B93424) för länkar och små accenttexter. Dämpad grå (#5E625D) för sekundär text och linje (#C8C8C0) för tunna avdelare.
  - Typsnitt: Barlow Condensed i rubriker och nyckeltal, IBM Plex Sans i praktisk text, Lora Italic i ingresser och Lora i handledningen på kortets baksida. Typsnitten hämtas från Google Fonts; ersättare är Arial Narrow, Aptos och Georgia.
  - Sex spalter och mellanrum på 4, 8, 12, 16, 24, 32, 48 eller 64 px. Inga gradienter, skuggor eller ramar runt varje avsnitt.
  - Kortets band är grafit för alla paket. Färg används aldrig ensam för att bära information.
  - Punktmönstret med en öppning och en röd punkt används bara i introduktionen. F/F-märket används inte.
- En kort introduktion där texten rullar upp visas första gången man öppnar sidan. Den går att öppna igen via "Så funkar det".
- Stor text som är lätt att läsa, god kontrast (WCAG AA), synlig markering vid tangentbordsnavigering och respekt för `prefers-reduced-motion`.
- Det ska fungera på mobil (en kolumn) och på stor skärm.

## Klart när

- [ ] `data/kortlek.json` har 47 kort i 11 paket, och texterna är oförändrade.
- [ ] Man kan välja paket, starta ett samtal, vända korten, bläddra med pilarna och gå till helskärm.
- [ ] Att skapa ett kort med AI fungerar efter driftsättningen, och reservvägen "Skriv kortet själv" fungerar utan AI.
- [ ] Egna kort finns kvar när sidan laddas om och går att ändra och ta bort.
- [ ] Sidan kräver inloggning, inloggningar räknas på `/api/statistik`, och allt stängs efter den 31 januari 2027.
- [ ] Det finns inga fel i konsolen, och sidan fungerar i mobilformat.

## Driftsättning (för Vidar, steg för steg)

1. **GitHub:** Claude Code kör `git init`, gör en första commit och skapar ett privat repo med `gh repo create bilda-kortlek-demo --private --source=. --push`. Fråga Vidar innan du pushar.
2. **OpenRouter:** Vidar skapar en ny API-nyckel för den här demon och sätter en kreditgräns. Han väljer också en snabb och billig modell på openrouter.ai/models.
3. **Vercel:** Vidar väljer *Add New → Project*, importerar repot och lägger in `OPENROUTER_API_KEY`, `OPENROUTER_MODEL`, `DEMO_ANVANDARE` och `DEMO_LOSENORD` under *Environment Variables*, och kopplar på Upstash Redis under *Storage*. Sedan klickar han på *Deploy*.
4. **Test:** Vidar öppnar adressen som slutar på `.vercel.app` och skapar ett kort med AI. Varje ny push till `main` driftsätts sedan automatiskt.
