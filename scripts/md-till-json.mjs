// Gör om kortlek.md till data/kortlek.json.
// Kör: node scripts/md-till-json.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const rot = join(dirname(fileURLToPath(import.meta.url)), '..');
const md = readFileSync(join(rot, 'kortlek.md'), 'utf8');

const FALT = { Typ: 'typ', Tips: 'tips', 'Fråga': 'fraga', Handledning: 'handledning', 'Källa': 'kalla' };
const TYPER = ['Tips', 'Dilemma', 'Utmaning', 'Reflektion'];

function slug(namn) {
  return namn
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

const paket = [];
const kort = [];
let aktuelltPaket = null;
let aktuelltKort = null;

for (const rad of md.split(/\r?\n/)) {
  let m;
  if ((m = rad.match(/^## Paket:\s*(.+)$/))) {
    aktuelltPaket = { id: null, namn: m[1].trim(), grupp: null };
    paket.push(aktuelltPaket);
    aktuelltKort = null;
  } else if ((m = rad.match(/^Grupp:\s*(\w+)\s*$/)) && aktuelltPaket) {
    aktuelltPaket.grupp = m[1];
    aktuelltPaket.id = m[1] === 'bas' ? 'bas' : slug(aktuelltPaket.namn);
  } else if ((m = rad.match(/^### (\S+) · (.+)$/))) {
    if (!aktuelltPaket) throw new Error(`Kortet ${m[1]} ligger utanför ett paket`);
    aktuelltKort = { id: m[1], paket: aktuelltPaket.id, typ: null, rubrik: m[2].trim(), tips: null, fraga: null, handledning: null, kalla: null };
    kort.push(aktuelltKort);
  } else if ((m = rad.match(/^- (Typ|Tips|Fråga|Handledning|Källa):\s*(.*)$/)) && aktuelltKort) {
    const nyckel = FALT[m[1]];
    const varde = m[2].trim();
    if (nyckel === 'kalla') {
      if (varde === '') {
        aktuelltKort.kalla = null;
      } else {
        const delning = varde.lastIndexOf(' | ');
        aktuelltKort.kalla = delning === -1
          ? { namn: varde, url: null }
          : { namn: varde.slice(0, delning).trim(), url: varde.slice(delning + 3).trim() };
      }
    } else {
      aktuelltKort[nyckel] = varde;
    }
  }
}

// Kontroller
const fel = [];
for (const p of paket) if (!p.id || !p.grupp) fel.push(`Paketet "${p.namn}" saknar grupp`);
const ids = new Set();
for (const k of kort) {
  if (ids.has(k.id)) fel.push(`Kortet ${k.id} finns två gånger`);
  ids.add(k.id);
  for (const f of ['typ', 'rubrik', 'tips', 'fraga', 'handledning']) if (!k[f]) fel.push(`${k.id} saknar ${f}`);
  if (k.typ && !TYPER.includes(k.typ)) fel.push(`${k.id} har okänd typ "${k.typ}"`);
}
if (fel.length) {
  console.error(fel.join('\n'));
  process.exit(1);
}

writeFileSync(join(rot, 'data', 'kortlek.json'), JSON.stringify({ paket, kort }, null, 2) + '\n');
console.log(`Skrev data/kortlek.json: ${kort.length} kort i ${paket.length} paket.`);
for (const p of paket) console.log(`  ${p.grupp.padEnd(5)} ${p.id.padEnd(36)} ${kort.filter((k) => k.paket === p.id).length} kort`);
