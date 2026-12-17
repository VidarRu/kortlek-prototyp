// Steg 1 av 2: spelar in en demo av kortleken och loggar när varje undertext ska visas.
// Kräver Playwright med Chromium och en skärm (Fullscreen API saknas i headless-läge). På Linux utan skärm:
//   xvfb-run -a -s "-screen 0 1920x1080x24" node scripts/demovideo/spela-in.cjs
// Sedan: node scripts/demovideo/bygg.cjs
// Inspelningen gör ett riktigt AI-anrop mot den driftsatta sidan. Ange en annan adress med DEMO_URL,
// till exempel en delningslänk till en förhandsversion i Vercel.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const ARBETE = path.join(require('os').tmpdir(), 'kortlek-demovideo');
const UT = path.join(ARBETE, 'ram');
fs.rmSync(UT, { recursive: true, force: true });
fs.mkdirSync(UT, { recursive: true });

const URL = process.env.DEMO_URL || 'https://kortlek-prototyp.vercel.app/';
const AI_TEXT = 'Jag använde AI för att skriva ett utkast till nyhetsbrevet, men det lät inte som oss. Jag fick skriva om nästan allt.';

const ramar = [];       // { fil, t }
const texter = [];      // { t, text }
let t0 = null;
const nu = () => (Date.now() - t0) / 1000;
const vanta = (ms) => new Promise((r) => setTimeout(r, ms));

// Visar en undertext och väntar så länge att den hinner läsas (minst 4 s, ca 11 tecken/s).
async function text(t, extraMs = 0) {
  texter.push({ t: nu(), text: t });
  console.log(nu().toFixed(1), t);
  await vanta(Math.max(4000, (t.length / 11) * 1000) + extraMs);
}

(async () => {
  const webblasare = await chromium.launch({ headless: false, args: ['--window-size=1600,1000'] });
  const sida = await webblasare.newPage({ viewport: { width: 1536, height: 720 }, deviceScaleFactor: 1.25 });
  const fel = [];
  sida.on('console', (m) => m.type() === 'error' && fel.push(m.text()));
  sida.on('pageerror', (e) => fel.push(e.message));
  // Skriv ut svaret från AI-anropet, så att ett fel går att felsöka.
  sida.on('response', async (svar) => {
    if (!svar.url().includes('/api/skapa-kort')) return;
    let text = '';
    try { text = (await svar.text()).slice(0, 300); } catch {}
    console.log('Svar från /api/skapa-kort:', svar.status(), text);
  });

  // Synlig muspekare och en ring vid klick. Flyttas in i helskärmselementet när det behövs.
  await sida.addInitScript(() => {
    const css = `html{scrollbar-width:none} vercel-live-feedback{display:none!important}
      #demo-pekare{position:fixed;left:0;top:0;width:34px;height:34px;z-index:2147483647;pointer-events:none;
        transform:translate(-100px,-100px);transition:none;filter:drop-shadow(0 1px 2px rgba(0,0,0,.35))}
      .demo-ring{position:fixed;width:56px;height:56px;margin:-28px 0 0 -28px;border:4px solid #D94C30;border-radius:50%;
        z-index:2147483646;pointer-events:none;animation:demoring .6s ease-out forwards}
      @keyframes demoring{from{transform:scale(.3);opacity:1}to{transform:scale(1.4);opacity:0}}`;
    addEventListener('DOMContentLoaded', () => {
      const stil = document.createElement('style'); stil.textContent = css; document.head.append(stil);
      const p = document.createElement('div'); p.id = 'demo-pekare';
      p.innerHTML = '<svg viewBox="0 0 24 24" width="34" height="34"><path d="M3 2l7 19 2.6-7.4L20 11z" fill="#fff" stroke="#000" stroke-width="1.6" stroke-linejoin="round"/></svg>';
      document.body.append(p);
      document.querySelectorAll('textarea,input').forEach((e) => { e.spellcheck = false; });
      const hem = () => (document.fullscreenElement || document.body);
      document.addEventListener('fullscreenchange', () => hem().append(p));
      addEventListener('mousemove', (e) => { p.style.transform = `translate(${e.clientX - 4}px,${e.clientY - 3}px)`; }, true);
      addEventListener('mousedown', (e) => {
        const r = document.createElement('div'); r.className = 'demo-ring';
        r.style.left = e.clientX + 'px'; r.style.top = e.clientY + 'px';
        hem().append(r); setTimeout(() => r.remove(), 700);
      }, true);
    });
  });

  let mus = { x: 768, y: 400 };
  async function flytta(sel, { klicka = true, paus = 500 } = {}) {
    const el = sida.locator(sel).first();
    await el.scrollIntoViewIfNeeded();
    const b = await el.boundingBox();
    const mal = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    const steg = 30;
    for (let i = 1; i <= steg; i++) {
      const k = i / steg, e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      await sida.mouse.move(mus.x + (mal.x - mus.x) * e, mus.y + (mal.y - mus.y) * e);
      await vanta(22);
    }
    mus = mal;
    await vanta(paus);
    if (klicka) { await sida.mouse.down(); await vanta(90); await sida.mouse.up(); }
  }
  async function rulla(y, ms = 1400) {
    await sida.evaluate((y) => scrollTo({ top: y, behavior: 'smooth' }), y);
    await vanta(ms);
  }

  // Screencast
  const cdp = await sida.context().newCDPSession(sida);
  let n = 0;
  cdp.on('Page.screencastFrame', async (f) => {
    const t = t0 === null ? 0 : nu();
    const fil = path.join(UT, `r${String(++n).padStart(5, '0')}.jpg`);
    fs.writeFileSync(fil, Buffer.from(f.data, 'base64'));
    ramar.push({ fil, t });
    try { await cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }); } catch {}
  });

  // Logga in innan inspelningen börjar, så att inloggningen inte syns i videon.
  if (!process.env.DEMO_ANVANDARE || !process.env.DEMO_LOSENORD) {
    throw new Error('Sätt DEMO_ANVANDARE och DEMO_LOSENORD så att inspelningen kan logga in.');
  }
  await sida.goto(URL);
  await sida.fill('#anvandare', process.env.DEMO_ANVANDARE);
  await sida.fill('#losenord', process.env.DEMO_LOSENORD);
  await Promise.all([sida.waitForURL((u) => !u.pathname.startsWith('/logga-in')), sida.click('button[type=submit]')]);

  await sida.goto('about:blank');
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 1920, maxHeight: 900, everyNthFrame: 1 });
  t0 = Date.now();

  // ---- Introduktion ----
  await sida.goto(URL);
  await sida.waitForSelector('#intro[open]');
  await text('Det här är en digital kortlek för samtal om AI på jobbet.', 1500);
  await text('Första gången man öppnar sidan visas en kort introduktion.');
  await flytta('#stang-intro');
  await vanta(800);

  // ---- Välj paket ----
  await text('Den går att öppna igen via ”Så funkar det” uppe till höger.');
  await flytta('#visa-intro', { klicka: false, paus: 1500 });
  await text('Börja med att välja vilka paket ni vill samtala om.');
  await rulla(250, 1800);
  await text('Paketen är ordnade i baskortleken, rollpaket och temapaket.', 1000);
  await flytta('label.bricka:has(input[value="kommunikatorer"])');
  await text('Klicka på en bricka för att välja den. Här väljer vi Kommunikatörer.');
  await flytta('#starta-samtal', { klicka: false, paus: 300 });
  await text('”Starta samtal” blandar korten i de valda paketen.', -1500);
  await flytta('#starta-samtal', { paus: 200 });
  await vanta(800);

  // ---- Samtal ----
  await text('Korten visas ett i taget. Överst står hur många kort ni har kvar.');
  await flytta('#helskarm', { paus: 600 });
  await vanta(900);
  await text('”Helskärm” gör kortet stort. Det passar när ni delar skärmen i Teams.', 1000);
  await text('Framsidan har ett tips och en fråga i fetstil som gruppen pratar om.', 2500);
  await flytta('#kort', { paus: 400 });
  await text('Klicka på kortet, eller tryck på mellanslag, för att vända det.');
  await text('Baksidan är till samtalsledaren, med handledning och källa.', 2500);
  await flytta('#nasta', { paus: 400 });
  await text('Pilknapparna, eller piltangenterna, byter kort.', 1500);
  await sida.keyboard.press('ArrowRight');
  await vanta(2500);
  await flytta('#helskarm', { paus: 400 });   // avsluta helskärm
  await vanta(1000);

  // ---- Skapa eget kort ----
  await flytta('.nav-knapp[data-vy="skapa"]', { paus: 400 });
  await vanta(600);
  await text('Nu gör vi ett eget kort med hjälp av AI.');
  await flytta('#ai-text', { paus: 300 });
  texter.push({ t: nu(), text: 'Skriv en fråga, ett tips eller en erfarenhet. Skriv inga personuppgifter.' });
  await sida.keyboard.type(AI_TEXT, { delay: 55 });
  await vanta(2500);
  await text('Tryck på ”Gör om till kort”. AI skriver kortet på några sekunder.', -2500);
  await flytta('#gor-om', { paus: 300 });
  await sida.waitForSelector('#skapa-steg-formular:not([hidden])', { timeout: 60000 });
  const meddelande = await sida.textContent('#formular-meddelande');
  const rubrik = await sida.inputValue('#f-rubrik');
  console.log('AI-svar:', JSON.stringify({ meddelande, rubrik }));
  if (!rubrik) throw new Error('AI-anropet gav inget kort – spela in igen.');
  await vanta(800);
  await text('Granska kortet. Alla fält går att ändra innan du sparar.', 1500);
  await rulla(260, 1800);
  await text('Till höger syns hur kortets framsida blir.', 1500);
  await flytta('#spara', { klicka: false, paus: 300 });
  await text('Spara kortet i ”Mina kort”. Det sparas i webbläsaren.', -1500);
  await flytta('#spara', { paus: 200 });
  await vanta(900);

  // ---- Mina kort ----
  await text('Under ”Mina kort” kan du ändra eller ta bort dina egna kort.', 1000);
  await flytta('.nav-knapp[data-vy="start"]', { paus: 400 });
  await vanta(700);
  await flytta('label.bricka:has(input[value="egna"])', { klicka: false, paus: 300 });
  await text('Egna kort blir ett eget paket som kan blandas med de andra.', 2000);
  texter.push({ t: nu(), text: '' });
  await vanta(1500);

  await cdp.send('Page.stopScreencast');
  const slut = nu();
  fs.writeFileSync(path.join(ARBETE, 'logg.json'), JSON.stringify({ ramar, texter, slut, fel }, null, 1));
  console.log(`Klart: ${ramar.length} bildrutor, ${slut.toFixed(1)} s, konsolfel: ${JSON.stringify(fel)}`);
  await webblasare.close();
})().catch((e) => { console.error(e); process.exit(1); });
