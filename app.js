'use strict';

// ---------- Konstanter ----------

const LAGRING_KORT = 'kortlek-egna-kort';
const LAGRING_AI = 'kortlek-ai-raknare';
const LAGRING_INTRO = 'kortlek-intro-sedd';
// Bara en spärr i gränssnittet, inget riktigt skydd: den går att kringgå genom att
// rensa webbläsarens lagring. Det riktiga skyddet är kreditgränsen på OpenRouter-nyckeln.
const AI_MAX_PER_DAG = 20;
const MAX_TECKEN = 1000;
const TYPER = ['Tips', 'Dilemma', 'Utmaning', 'Reflektion'];
const EGNA_PAKET = { id: 'egna', namn: 'Mina kort', grupp: 'egna' };
const GRUPPER = [
  { grupp: 'bas', rubrik: 'Baskortlek' },
  { grupp: 'roll', rubrik: 'Rollpaket' },
  { grupp: 'tema', rubrik: 'Temapaket' },
  { grupp: 'egna', rubrik: 'Mina kort' },
];

// Små ikoner för korttyperna, ritade med linjer.
const IKONER = {
  Tips: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1 2V16h5.2v-.2c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/>',
  Dilemma: '<path d="M12 21V12M12 12 6 6M12 12l6-6M6 6v4M6 6h4M18 6v4M18 6h-4"/>',
  Utmaning: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
  Reflektion: '<path d="M4 5h16v11H9l-5 4z"/>',
};

// ---------- Tillstånd ----------

const lage = {
  paket: [],
  kort: [],
  egna: [],
  valda: new Set(['bas']),
  lek: [],
  index: 0,
  vant: false,
  vy: 'start',
  redigeraId: null, // id för ett eget kort som ändras, annars null
};

// ---------- Hjälpfunktioner ----------

const $ = (id) => document.getElementById(id);

function el(tagg, attr = {}, ...barn) {
  const e = document.createElement(tagg);
  for (const [k, v] of Object.entries(attr)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const b of barn.flat()) if (b !== null && b !== undefined && b !== false) e.append(b);
  return e;
}

function ikon(typ) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = IKONER[typ] || IKONER.Reflektion; // fasta strängar, aldrig användartext
  return svg;
}

// Bara för visningen: håller ihop tal som "31 000" och "45 %" så att de inte bryts över två rader.
// Texterna i kortlek.json ändras inte.
function typografi(text) {
  return String(text).replace(/(\d) (?=\d{3}\b)/g, '$1\u00a0').replace(/(\d) %/g, '$1\u00a0%');
}

// Bara för visningen: ett mjukt bindestreck i långa sammansättningar, så att de bryts på rätt ställe
// i de smala paketbrickorna ("Verksamhets-utvecklare" i stället för "Verksamhetsut-vecklare").
function avstava(namn) {
  return String(namn).replace(/(verksamhets)(?=\p{L})/giu, '$1\u00ad');
}

function blanda(lista) {
  const a = [...lista];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function allaPaket() {
  return lage.egna.length ? [...lage.paket, EGNA_PAKET] : lage.paket;
}
function allaKort() {
  return [...lage.kort, ...lage.egna];
}
function paketFor(kort) {
  return allaPaket().find((p) => p.id === kort.paket) || EGNA_PAKET;
}
function kortIPaket(paketId) {
  return allaKort().filter((k) => k.paket === paketId);
}
function valdaKort() {
  // Ordnade efter paket, i samma ordning som paketen visas.
  return allaPaket().filter((p) => lage.valda.has(p.id)).flatMap((p) => kortIPaket(p.id));
}
function antalKort(n) {
  return n === 1 ? '1 kort' : `${n} kort`;
}

// ---------- Lagring ----------

function lasEgna() {
  try {
    const data = JSON.parse(localStorage.getItem(LAGRING_KORT) || '[]');
    if (!Array.isArray(data)) return [];
    return data
      .filter((k) => k && typeof k.id === 'string' && typeof k.rubrik === 'string' && typeof k.tips === 'string' && typeof k.fraga === 'string')
      .map((k) => ({
        id: k.id,
        paket: 'egna',
        typ: TYPER.includes(k.typ) ? k.typ : 'Reflektion',
        rubrik: k.rubrik,
        tips: k.tips,
        fraga: k.fraga,
        handledning: typeof k.handledning === 'string' ? k.handledning : '',
        kalla: null,
      }));
  } catch {
    return [];
  }
}

function sparaEgna() {
  try {
    localStorage.setItem(LAGRING_KORT, JSON.stringify(lage.egna));
    return true;
  } catch {
    return false;
  }
}

function idag() {
  return new Date().toISOString().slice(0, 10);
}

function aiAnvandaIdag() {
  try {
    const r = JSON.parse(localStorage.getItem(LAGRING_AI) || 'null');
    return r && r.datum === idag() ? Number(r.antal) || 0 : 0;
  } catch {
    return 0;
  }
}

function raknaAiAnrop() {
  try {
    localStorage.setItem(LAGRING_AI, JSON.stringify({ datum: idag(), antal: aiAnvandaIdag() + 1 }));
  } catch {
    // Går det inte att spara räknaren gör det inget; spärren är bara en hjälp.
  }
}

// ---------- Vyer ----------

function visaVy(vy, { fokus = true } = {}) {
  if (document.fullscreenElement && vy !== 'samtal') document.exitFullscreen().catch(() => {});
  lage.vy = vy;
  for (const s of document.querySelectorAll('.vy')) s.hidden = s.id !== `vy-${vy}`;
  for (const k of document.querySelectorAll('.nav-knapp')) {
    const aktiv = k.dataset.vy === vy || (k.dataset.vy === 'start' && (vy === 'samtal' || vy === 'bladdra'));
    if (aktiv) k.setAttribute('aria-current', 'page');
    else k.removeAttribute('aria-current');
  }
  if (vy === 'start') ritaPaketval();
  if (vy === 'mina') ritaMinaKort();
  if (fokus) {
    window.scrollTo(0, 0);
    const rubrik = document.querySelector(`#vy-${vy} h1`);
    (rubrik || $('innehall')).setAttribute('tabindex', '-1');
    (rubrik || $('innehall')).focus({ preventScroll: true });
  }
}

// ---------- Startvy ----------

function ritaPaketval() {
  // Ta bort val av paket som inte längre finns (till exempel om alla egna kort tagits bort).
  const finns = new Set(allaPaket().map((p) => p.id));
  for (const id of [...lage.valda]) if (!finns.has(id)) lage.valda.delete(id);

  const behallare = $('paketval');
  behallare.replaceChildren();
  for (const { grupp, rubrik } of GRUPPER) {
    const paket = allaPaket().filter((p) => p.grupp === grupp);
    if (!paket.length) continue;
    const brickor = paket.map((p) => {
      const ruta = el('input', {
        type: 'checkbox',
        value: p.id,
        checked: lage.valda.has(p.id),
        onchange: (e) => {
          if (e.target.checked) lage.valda.add(p.id);
          else lage.valda.delete(p.id);
          uppdateraValtAntal();
        },
      });
      return el('label', { class: `bricka g-${p.grupp}` },
        ruta,
        el('span', { class: 'bricka-lek' },
          el('span', { class: 'bricka-bock', 'aria-hidden': 'true' }),
          el('span', { class: 'bricka-namn', text: avstava(p.namn) }),
          el('span', { class: 'bricka-antal', text: antalKort(kortIPaket(p.id).length) }),
        ),
      );
    });
    behallare.append(el('fieldset', { class: 'paketgrupp' }, el('legend', { text: rubrik }), el('div', { class: 'brickor' }, brickor)));
  }
  uppdateraValtAntal();
}

function uppdateraValtAntal() {
  const n = valdaKort().length;
  const tomt = n === 0;
  $('starta-samtal').disabled = tomt;
  $('bladdra').disabled = tomt;
  $('valt-antal').textContent = tomt ? 'Välj minst ett paket.' : `${antalKort(n)} valda`;
}

// ---------- Kortet ----------

function band(paket, id) {
  return el('div', { class: 'kortband' },
    el('span', { text: paket.namn }),
    id && !id.startsWith('E-') ? el('span', { class: 'kort-id', text: id }) : null,
  );
}

function typrad(typ) {
  return el('p', { class: 'korttyp' }, ikon(typ), el('span', { text: typ }));
}

function ritaFramsida(behallare, kort, rubrikTagg = 'h2') {
  const paket = paketFor(kort);
  const lang = (kort.tips.length + kort.fraga.length) > 330;
  behallare.className = behallare.className.replace(/\bg-\w+\b/g, '').trim() + ` g-${paket.grupp}`;
  behallare.replaceChildren(
    band(paket, kort.id),
    el('div', { class: `kortkropp${lang ? ' lang' : ''}` },
      typrad(kort.typ),
      el(rubrikTagg, { class: 'kortrubrik', text: kort.rubrik }),
      el('p', { class: 'korttips', text: typografi(kort.tips) }),
      el('p', { class: 'kortfraga', text: typografi(kort.fraga) }),
    ),
  );
}

function ritaBaksida(behallare, kort) {
  const paket = paketFor(kort);
  behallare.className = behallare.className.replace(/\bg-\w+\b/g, '').trim() + ` g-${paket.grupp}`;
  const handledning = kort.handledning || 'Ingen handledning är skriven för det här kortet.';
  let kalla = null;
  if (kort.kalla && kort.kalla.url) {
    kalla = el('p', { class: 'kortkalla' }, 'Källa: ',
      el('a', { href: kort.kalla.url, target: '_blank', rel: 'noopener noreferrer' },
        kort.kalla.namn,
        el('span', { class: 'visually-hidden', text: ' (öppnas i en ny flik)' }),
      ),
    );
  } else if (kort.kalla && kort.kalla.namn) {
    kalla = el('p', { class: 'kortkalla', text: `Källa: ${kort.kalla.namn}` });
  }
  behallare.replaceChildren(
    band(paket, kort.id),
    el('div', { class: 'kortkropp' },
      el('h2', { class: 'kortrubrik', text: 'Till samtalsledaren' }),
      el('p', { class: `handledning${handledning.length > 380 ? ' lang' : ''}`, text: typografi(handledning) }),
      kalla,
    ),
  );
}

// ---------- Samtalsläge ----------

function startaSamtal(lek, index = 0) {
  if (!lek.length) return;
  lage.lek = lek;
  lage.index = index;
  visaVy('samtal', { fokus: false });
  visaKort();
  // På små skärmar rullar vi förbi sidhuvudet så att kortet och pilarna syns samtidigt.
  if (window.matchMedia('(max-width: 760px)').matches) $('vy-samtal').scrollIntoView({ block: 'start' });
  else window.scrollTo(0, 0);
  $('vand').focus({ preventScroll: true });
}

function visaKort() {
  const kort = lage.lek[lage.index];
  if (!kort) return;
  lage.vant = false;
  const kortEl = $('kort');
  // Byt kort utan vändanimation.
  kortEl.classList.add('utan-animation');
  kortEl.classList.remove('vant');
  ritaFramsida($('framsida'), kort);
  ritaBaksida($('baksida'), kort);
  uppdateraSidor();
  void kortEl.offsetWidth;
  kortEl.classList.remove('utan-animation');
  $('raknare').textContent = `Kort ${lage.index + 1} av ${lage.lek.length}`;
  $('foregaende').disabled = lage.index === 0;
  $('nasta').disabled = lage.index === lage.lek.length - 1;
}

function uppdateraSidor() {
  $('kort').classList.toggle('vant', lage.vant);
  $('framsida').inert = lage.vant;
  $('baksida').inert = !lage.vant;
  $('framsida').setAttribute('aria-hidden', String(lage.vant));
  $('baksida').setAttribute('aria-hidden', String(!lage.vant));
  $('vand').textContent = lage.vant ? 'Visa framsidan' : 'Vänd kortet';
}

function vand() {
  lage.vant = !lage.vant;
  uppdateraSidor();
}

function stega(steg) {
  const ny = lage.index + steg;
  if (ny < 0 || ny >= lage.lek.length) return;
  lage.index = ny;
  visaKort();
}

function blandaOm() {
  lage.lek = blanda(lage.lek);
  lage.index = 0;
  visaKort();
}

async function vaxlaHelskarm() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await $('vy-samtal').requestFullscreen();
  } catch {
    // Webbläsaren tillät inte helskärm; sidan fungerar ändå.
  }
}

// ---------- Bläddra ----------

function ritaBladdra() {
  const behallare = $('rutnat');
  behallare.replaceChildren();
  const lek = valdaKort();
  for (const p of allaPaket().filter((x) => lage.valda.has(x.id))) {
    const kort = kortIPaket(p.id);
    if (!kort.length) continue;
    const knappar = kort.map((k) => {
      const knapp = el('button', {
        type: 'button',
        class: 'minikort',
        'aria-label': `${k.rubrik}. ${k.typ}, ${p.namn}. Öppna i samtalsläget.`,
        onclick: () => startaSamtal(lek, lek.indexOf(k)),
      });
      ritaFramsida(knapp, k, 'h3');
      return knapp;
    });
    behallare.append(el('section', { class: `rutnat-paket g-${p.grupp}` },
      el('h2', { text: p.namn }),
      el('div', { class: 'rutnat' }, knappar),
    ));
  }
}

// ---------- Skapa eget kort ----------

const falt = ['rubrik', 'typ', 'tips', 'fraga', 'handledning'];

function visaTextsteg() {
  lage.redigeraId = null;
  $('skapa-steg-text').hidden = false;
  $('skapa-steg-formular').hidden = true;
  $('laddar').hidden = true;
  $('gor-om').disabled = false;
  $('skapa-rubrik').textContent = 'Skapa ett eget kort';
}

function visaFormular(kort = {}, { meddelande = '', varning = false, redigeraId = null } = {}) {
  lage.redigeraId = redigeraId;
  for (const f of falt) $(`f-${f}`).value = kort[f] || (f === 'typ' ? 'Reflektion' : '');
  $('skapa-steg-text').hidden = true;
  $('skapa-steg-formular').hidden = false;
  $('formular-fel').textContent = '';
  const m = $('formular-meddelande');
  m.textContent = meddelande;
  m.classList.toggle('varnar', varning);
  $('skapa-rubrik').textContent = redigeraId ? 'Ändra kortet' : 'Skapa ett eget kort';
  $('formular-rubrik').textContent = redigeraId ? 'Ändra det du vill' : (kort.rubrik ? 'Granska kortet' : 'Skriv kortet');
  $('borja-om').textContent = redigeraId ? 'Avbryt' : 'Börja om';
  uppdateraForhandsvisning();
  $('f-rubrik').focus();
}

function lasFormular() {
  const k = {};
  for (const f of falt) k[f] = $(`f-${f}`).value.trim();
  if (!TYPER.includes(k.typ)) k.typ = 'Reflektion';
  return k;
}

function uppdateraForhandsvisning() {
  const k = lasFormular();
  ritaFramsida($('forhandskort'), {
    id: 'E-',
    paket: 'egna',
    typ: k.typ,
    rubrik: k.rubrik || 'Rubrik',
    tips: k.tips || 'Tipset hamnar här.',
    fraga: k.fraga || 'Frågan hamnar här.',
  }, 'p');
}

function uppdateraTeckenraknare() {
  const n = $('ai-text').value.length;
  const r = $('ai-teckenraknare');
  r.textContent = `${n.toLocaleString('sv-SE')} av ${MAX_TECKEN.toLocaleString('sv-SE')} tecken`;
  r.classList.toggle('nara', n >= MAX_TECKEN * 0.9);
}

async function gorOmTillKort(e) {
  e.preventDefault();
  const text = $('ai-text').value.trim();
  const meddelande = $('ai-meddelande');
  meddelande.classList.remove('fel');
  meddelande.textContent = '';
  if (!text) {
    meddelande.classList.add('fel');
    meddelande.textContent = 'Skriv något i rutan först.';
    $('ai-text').focus();
    return;
  }
  if (aiAnvandaIdag() >= AI_MAX_PER_DAG) {
    visaFormular({}, { meddelande: `I demon går det att skapa ${AI_MAX_PER_DAG} kort med AI per dag, och gränsen är nådd. Du kan skriva kortet själv här.`, varning: true });
    return;
  }

  $('gor-om').disabled = true;
  $('laddar').hidden = false;
  try {
    const svar = await fetch('/api/skapa-kort', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
      signal: AbortSignal.timeout ? AbortSignal.timeout(35000) : undefined,
    });
    const data = await svar.json().catch(() => null);
    if (!svar.ok || !data || data.fel) throw new Error(data?.fel || `Status ${svar.status}`);
    raknaAiAnrop();
    visaFormular(data, { meddelande: 'Här är AI:s förslag. Läs igenom och ändra det som inte stämmer innan du sparar.' });
  } catch {
    visaFormular({}, {
      meddelande: 'AI-tjänsten svarade inte just nu, så kortet kunde inte skapas automatiskt. Du kan skriva kortet själv i stället. Din text finns kvar om du väljer Börja om.',
      varning: true,
    });
  } finally {
    $('gor-om').disabled = false;
    $('laddar').hidden = true;
  }
}

function sparaKort(e) {
  e.preventDefault();
  const k = lasFormular();
  const saknas = [];
  if (!k.rubrik) saknas.push('rubrik');
  if (!k.tips) saknas.push('tips');
  if (!k.fraga) saknas.push('fråga');
  if (saknas.length) {
    $('formular-fel').textContent = `Fyll i ${saknas.join(', ').replace(/, ([^,]*)$/, ' och $1')}.`;
    $(`f-${saknas[0] === 'fråga' ? 'fraga' : saknas[0]}`).focus();
    return;
  }
  const kort = { id: lage.redigeraId || `E-${Date.now()}`, paket: 'egna', ...k, kalla: null };
  if (lage.redigeraId) {
    lage.egna = lage.egna.map((x) => (x.id === lage.redigeraId ? kort : x));
  } else {
    lage.egna.push(kort);
    lage.valda.add('egna');
  }
  const ok = sparaEgna();
  const varRedigering = Boolean(lage.redigeraId);
  $('ai-text').value = '';
  uppdateraTeckenraknare();
  visaTextsteg();
  visaVy('mina');
  $('mina-meddelande').classList.toggle('varnar', !ok);
  $('mina-meddelande').textContent = ok
    ? (varRedigering ? 'Ändringarna är sparade.' : 'Kortet är sparat i Mina kort. Det finns nu också som paket på startsidan.')
    : 'Kortet finns kvar tills du laddar om sidan, men webbläsaren tillät inte att det sparades.';
}

// ---------- Mina kort ----------

function ritaMinaKort() {
  const lista = $('mina-lista');
  lista.replaceChildren();
  if (!lage.egna.length) {
    lista.append(el('div', { class: 'tomt' },
      el('p', { text: 'Här hamnar korten som du skapar själv. Du har inga egna kort än.' }),
      el('button', { type: 'button', class: 'knapp knapp-primar', text: 'Skapa ett kort', onclick: () => { visaTextsteg(); visaVy('skapa'); } }),
    ));
    return;
  }
  lista.append(el('ul', { class: 'mina-lista' }, lage.egna.map((k) => {
    const li = el('li', { class: 'mitt-kort' });
    const atgarder = el('div', { class: 'atgarder' },
      el('button', { type: 'button', class: 'knapp', text: 'Ändra', 'aria-label': `Ändra ${k.rubrik}`, onclick: () => { visaVy('skapa', { fokus: false }); visaFormular(k, { redigeraId: k.id }); } }),
      el('button', { type: 'button', class: 'knapp', text: 'Ta bort', 'aria-label': `Ta bort ${k.rubrik}`, onclick: (e) => visaBekraftelse(li, k, e.currentTarget) }),
    );
    li.append(
      el('div', {},
        el('p', { class: 'typ', text: k.typ }),
        el('h2', { text: k.rubrik }),
        el('p', { class: 'tips', text: k.tips }),
      ),
      atgarder,
    );
    return li;
  })));
}

function visaBekraftelse(li, kort, tabortKnapp) {
  if (li.querySelector('.bekrafta')) return;
  const avbryt = el('button', { type: 'button', class: 'knapp', text: 'Avbryt' });
  const tabort = el('button', { type: 'button', class: 'knapp knapp-fara', text: 'Ta bort kortet' });
  const ruta = el('div', { class: 'bekrafta', role: 'group', 'aria-label': 'Bekräfta borttagning' },
    el('p', { text: `Vill du ta bort ”${kort.rubrik}”? Det går inte att ångra.` }),
    tabort,
    avbryt,
  );
  avbryt.addEventListener('click', () => {
    ruta.remove();
    tabortKnapp.focus();
  });
  tabort.addEventListener('click', () => {
    lage.egna = lage.egna.filter((x) => x.id !== kort.id);
    const ok = sparaEgna();
    ritaMinaKort();
    const m = $('mina-meddelande');
    m.classList.toggle('varnar', !ok);
    m.textContent = ok ? 'Kortet är borttaget.' : 'Kortet är borttaget tills du laddar om sidan, men webbläsaren tillät inte att ändringen sparades.';
    $('mina-rubrik').focus();
  });
  li.append(ruta);
  avbryt.focus();
}

// ---------- Introduktion ----------

function visaIntro() {
  const d = $('intro');
  if (d.open || typeof d.showModal !== 'function') return;
  d.showModal();
  $('stang-intro').focus();
}

function introSedd() {
  try {
    return localStorage.getItem(LAGRING_INTRO) === 'ja';
  } catch {
    return false;
  }
}

function markeraIntroSedd() {
  try {
    localStorage.setItem(LAGRING_INTRO, 'ja');
  } catch {
    // Då visas introduktionen igen nästa gång, vilket inte gör något.
  }
}

// ---------- Händelser ----------

function kopplaHandelser() {
  for (const k of document.querySelectorAll('[data-vy]')) {
    k.addEventListener('click', () => {
      $('mina-meddelande').textContent = '';
      if (k.dataset.vy === 'skapa') visaTextsteg();
      visaVy(k.dataset.vy);
    });
  }

  $('visa-intro').addEventListener('click', visaIntro);
  $('stang-intro').addEventListener('click', () => $('intro').close());
  $('intro').addEventListener('close', markeraIntroSedd);
  // Klick på den mörka bakgrunden utanför rutan stänger också.
  $('intro').addEventListener('click', (e) => { if (e.target === $('intro')) $('intro').close(); });

  $('starta-samtal').addEventListener('click', () => startaSamtal(blanda(valdaKort())));
  $('bladdra').addEventListener('click', () => { ritaBladdra(); visaVy('bladdra'); });

  $('kort').addEventListener('click', (e) => {
    if (e.target.closest('a')) return; // låt källänken fungera
    vand();
  });
  $('vand').addEventListener('click', vand);

  // Svep åt vänster eller höger på kortet för att byta kort (mobil och surfplatta).
  let svepStart = null;
  $('kort').addEventListener('touchstart', (e) => {
    const t = e.changedTouches[0];
    svepStart = { x: t.clientX, y: t.clientY };
  }, { passive: true });
  $('kort').addEventListener('touchend', (e) => {
    if (!svepStart) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - svepStart.x;
    const dy = t.clientY - svepStart.y;
    svepStart = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      e.preventDefault(); // inget klick, alltså ingen vändning
      stega(dx < 0 ? 1 : -1);
    }
  });
  $('foregaende').addEventListener('click', () => stega(-1));
  $('nasta').addEventListener('click', () => stega(1));
  $('blanda').addEventListener('click', blandaOm);

  if (document.fullscreenEnabled) {
    $('helskarm').addEventListener('click', vaxlaHelskarm);
    document.addEventListener('fullscreenchange', () => {
      $('helskarm').textContent = document.fullscreenElement ? 'Avsluta helskärm' : 'Helskärm';
    });
  } else {
    $('helskarm').hidden = true; // till exempel Safari på iPhone
  }

  document.addEventListener('keydown', (e) => {
    if (lage.vy !== 'samtal' || $('intro').open || e.altKey || e.ctrlKey || e.metaKey) return;
    const mal = e.target;
    const interaktiv = mal.closest && mal.closest('button, a, input, textarea, select, [contenteditable]');
    if (e.key === 'ArrowRight') { e.preventDefault(); stega(1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); stega(-1); }
    else if ((e.key === ' ' || e.code === 'Space') && !interaktiv) { e.preventDefault(); vand(); }
  });

  $('ai-text').addEventListener('input', uppdateraTeckenraknare);
  $('ai-formular').addEventListener('submit', gorOmTillKort);
  $('skriv-sjalv').addEventListener('click', () => visaFormular({}));
  $('kortformular').addEventListener('submit', sparaKort);
  $('kortformular').addEventListener('input', uppdateraForhandsvisning);
  $('borja-om').addEventListener('click', () => {
    const varRedigering = Boolean(lage.redigeraId);
    visaTextsteg();
    if (varRedigering) visaVy('mina');
    else $('ai-text').focus();
  });
}

// ---------- Start ----------

async function starta() {
  kopplaHandelser();
  lage.egna = lasEgna();
  uppdateraTeckenraknare();
  try {
    const svar = await fetch('data/kortlek.json');
    if (!svar.ok) throw new Error(svar.status);
    const data = await svar.json();
    lage.paket = data.paket;
    lage.kort = data.kort;
  } catch {
    $('paketval').replaceChildren(el('p', { class: 'meddelande fel', text: 'Kortleken kunde inte laddas. Ladda om sidan och försök igen.' }));
    return;
  }
  visaVy('start', { fokus: false });
  if (!introSedd()) visaIntro();
}

starta();
