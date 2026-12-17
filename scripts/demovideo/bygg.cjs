// Steg 2 av 2 (efter spela-in.cjs). Kräver ffmpeg med libass och typsnitten Barlow Condensed, IBM Plex Sans
// och Lora installerade (Google Fonts). Färger och typsnitt följer F/F – Form & Funktion.
// Bygger demovideon: bildrutor -> video, textfält under sidan, inbrända undertexter, för- och eftertext.
// Skriver också undertexterna som .srt och .vtt.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const D = path.join(require('os').tmpdir(), 'kortlek-demovideo');
const UTMAPP = process.argv[2] || path.join(__dirname, '..', '..', 'demovideo');
const { ramar, texter, slut } = JSON.parse(fs.readFileSync(path.join(D, 'logg.json'), 'utf8'));

const FORTEXT = 5;   // sekunder
const EFTERTEXT = 6;

// Rättelser av undertexter efter inspelningen.
const RATT = {
  'Korten visas ett i taget. Överst står hur många kort ni har kvar.':
    'Korten visas ett i taget. Överst står vilket kort ni är på.',
};

// 1. Bildrutor -> video med variabel visningstid per bildruta.
let lista = 'ffconcat version 1.0\n';
for (let i = 0; i < ramar.length; i++) {
  const nasta = i + 1 < ramar.length ? ramar[i + 1].t : slut;
  const d = Math.max(0.001, nasta - Math.max(0, ramar[i].t));
  lista += `file '${ramar[i].fil}'\nduration ${d.toFixed(3)}\n`;
}
lista += `file '${ramar[ramar.length - 1].fil}'\n`;
fs.writeFileSync(path.join(D, 'ramar.txt'), lista);

// 2. Undertexter med tider (förskjutna med förtexten).
const rader = [];
for (let i = 0; i < texter.length; i++) {
  const t = RATT[texter[i].text] ?? texter[i].text;
  if (!t) continue;
  const fran = texter[i].t + FORTEXT;
  const till = (i + 1 < texter.length ? texter[i + 1].t : slut) + FORTEXT - 0.15;
  rader.push({ fran, till, t });
}
const total = FORTEXT + slut + EFTERTEXT;

const tid = (s, sep) => {
  const ms = Math.round(s * 1000);
  const h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, sek = Math.floor(ms / 1000) % 60, r = ms % 1000;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sek).padStart(2, '0')}${sep}${String(r).padStart(3, '0')}`;
};
const assTid = (s) => {
  const cs = Math.round(s * 100);
  const h = Math.floor(cs / 360000), m = Math.floor(cs / 6000) % 60, sek = Math.floor(cs / 100) % 60, r = cs % 100;
  return `${h}:${String(m).padStart(2, '0')}:${String(sek).padStart(2, '0')}.${String(r).padStart(2, '0')}`;
};

const fortext = { fran: 0, till: FORTEXT - 0.2, t: 'Kortlek: AI på jobbet. Så fungerar demon: samtal med kortleken och ett eget kort med AI.' };
const eftertext = { fran: FORTEXT + slut + 0.2, till: total, t: 'Demo framtagen av AI-Folkbildaren och DigiGuiden inför offert till Studieförbundet Bilda.' };
const alla = [fortext, ...rader, eftertext];

fs.writeFileSync(path.join(UTMAPP, 'kortlek-demo.sv.srt'),
  alla.map((r, i) => `${i + 1}\n${tid(r.fran, ',')} --> ${tid(r.till, ',')}\n${r.t}\n`).join('\n'));
fs.writeFileSync(path.join(UTMAPP, 'kortlek-demo.sv.vtt'),
  'WEBVTT\n\n' + alla.map((r) => `${tid(r.fran, '.')} --> ${tid(r.till, '.')}\n${r.t}\n`).join('\n'));

// ASS: undertexter mitt i textfältet längst ned, för- och eftertext stort mitt i bilden.
const ass = `[Script Info]
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 1080
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Text,IBM Plex Sans SemiBold,52,&H00222520,&H00222520,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,5,110,110,0,1
Style: Titel,Barlow Condensed,104,&H00222520,&H00222520,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,5,200,200,0,1
Style: Under,Lora,50,&H00222520,&H00222520,&H00000000,&H00000000,0,-1,0,0,100,100,0,0,1,0,0,5,200,200,0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
Dialogue: 0,${assTid(0)},${assTid(FORTEXT)},Titel,,0,0,0,,{\\pos(960,450)\\fad(400,300)}Kortlek: AI på jobbet
Dialogue: 0,${assTid(0)},${assTid(FORTEXT)},Under,,0,0,0,,{\\pos(960,580)\\fad(400,300)}Så fungerar demon
${rader.map((r) => `Dialogue: 0,${assTid(r.fran)},${assTid(r.till)},Text,,0,0,0,,{\\pos(960,990)}${r.t}`).join('\n')}
Dialogue: 0,${assTid(eftertext.fran)},${assTid(total)},Titel,,0,0,0,,{\\pos(960,450)\\fad(400,0)\\fs84}Demo framtagen av AI-Folkbildaren och DigiGuiden
Dialogue: 0,${assTid(eftertext.fran)},${assTid(total)},Under,,0,0,0,,{\\pos(960,570)\\fad(400,0)}Inför offert till Studieförbundet Bilda
`;
fs.writeFileSync(path.join(D, 'text.ass'), ass);

// 3. ffmpeg: förtext (papper), inspelningen med textfält, eftertext; sedan undertexterna.
const BG = '0xF6F4EF';
const filter = [
  `color=c=${BG}:s=1920x1080:r=30:d=${FORTEXT}[for]`,
  `[0:v]fps=30,scale=1920:900:flags=lanczos,pad=1920:1080:0:0:color=${BG},drawbox=x=0:y=900:w=1920:h=3:color=0xD94C30:t=fill,setsar=1[mitt]`,
  `color=c=${BG}:s=1920x1080:r=30:d=${EFTERTEXT}[efter]`,
  `[for][mitt][efter]concat=n=3:v=1:a=0,format=yuv420p,ass=${path.join(D, 'text.ass')}[ut]`,
].join(';');
execFileSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error',
  '-f', 'concat', '-safe', '0', '-i', path.join(D, 'ramar.txt'),
  '-filter_complex', filter, '-map', '[ut]',
  '-c:v', 'libx264', '-preset', 'slow', '-crf', '20', '-tune', 'stillimage', '-pix_fmt', 'yuv420p',
  '-movflags', '+faststart', path.join(UTMAPP, 'kortlek-demo.mp4')], { stdio: 'inherit' });

console.log(`Klar: ${total.toFixed(1)} s, ${alla.length} undertexter`);
