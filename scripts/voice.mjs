// node scripts/voice.mjs  -> assets/audio/<card>-<hash>.mp3 + content/timeline.json (segment starts + captions)
// msedge-tts + ffmpeg-static borrowed from ~/Documents/xhs-claude (same as finance-anim/scripts/voice.mjs)
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
import { createRequire } from 'node:module'; import { spawnSync } from 'node:child_process';
const req = createRequire(path.join(process.env.HOME, 'Documents/xhs-claude/package.json'));
const { MsEdgeTTS, OUTPUT_FORMAT } = req('msedge-tts'); const FFMPEG = req('ffmpeg-static');
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const G = JSON.parse(fs.readFileSync(path.join(root, 'content/guide.json'), 'utf8'));
const VOICE = process.env.VOICE || 'zh-CN-YunxiNeural', RATE = process.env.RATE || '-4%';
const only = process.argv.slice(2);
const outDir = path.join(root, 'assets/audio'); fs.mkdirSync(outDir, { recursive: true });
const norm = (s) => s.replace(/[\s，。：；？！、,.!?;:「」“”《》（）()·—\-]/g, '');
const PUNCT = /[，。：；？！]/;
function tts(text, mp3, meta) {
  return (async () => {
    const t = new MsEdgeTTS();
    await t.setMetadata(VOICE, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3, { wordBoundaryEnabled: true });
    const tmp = mp3 + '_d'; fs.mkdirSync(tmp, { recursive: true });
    const r = await t.toFile(tmp, text, { rate: RATE });
    fs.renameSync(r.audioFilePath, mp3); fs.renameSync(r.metadataFilePath, meta); fs.rmSync(tmp, { recursive: true }); t.close();
  })();
}
const tlPath = path.join(root, 'content/timeline.json');
const TL = fs.existsSync(tlPath) ? JSON.parse(fs.readFileSync(tlPath, 'utf8')) : {};
for (const c of G.cards) {
  if (only.length && !only.includes(c.id)) continue;
  const text = c.segs.map((s) => s.t).join('');
  const key = crypto.createHash('md5').update([VOICE, RATE, text].join('|')).digest('hex').slice(0, 6);
  const name = `${c.id}-${key}`, mp3 = path.join(outDir, name + '.mp3'), meta = path.join(outDir, name + '.json');
  if (!fs.existsSync(mp3)) { for (const f of fs.readdirSync(outDir)) if (f.startsWith(c.id + '-')) fs.rmSync(path.join(outDir, f)); for (let k = 0; k < 4; k++) { try { await tts(text, mp3, meta); break; } catch (e) { console.log('retry', c.id, e.message); await new Promise((r) => setTimeout(r, 3000)); } } }
  const words = JSON.parse(fs.readFileSync(meta, 'utf8')).Metadata.filter((m) => m.Type === 'WordBoundary')
    .map((m) => ({ t: m.Data.text.Text, s: m.Data.Offset / 1e7, e: (m.Data.Offset + m.Data.Duration) / 1e7 }));
  const dur = (() => { const m = spawnSync(FFMPEG, ['-i', mp3], { encoding: 'utf8' }).stderr.match(/Duration: (\d+):(\d+):([\d.]+)/); return +m[1] * 3600 + +m[2] * 60 + +m[3]; })();
  // walk words, consuming normalised characters of each piece of text, to time it
  let wi = 0, carry = 0;
  const timePiece = (piece) => {
    let need = norm(piece).length, s = null, e = null;
    if (carry > 0 && wi > 0) { const w = words[wi - 1]; s = w.s; e = w.e; const take = Math.min(carry, need); carry -= take; need -= take; }
    while (need > 0 && wi < words.length) { const w = words[wi++]; if (s === null) s = w.s; e = w.e; const n = norm(w.t).length; if (n > need) { carry = n - need; need = 0; } else need -= n; }
    return { s: s ?? dur, e: e ?? dur };
  };
  const captions = [], segs = [];
  for (const sg of c.segs) {
    const parts = sg.t.split(/(?<=[，。：；？！])/).map((x) => x.trim()).filter(Boolean);
    let s0 = null;
    for (const part of parts) {
      const tm = timePiece(part); if (s0 === null) s0 = tm.s;
      captions.push({ text: part.replace(/[，。；：]$/, ''), s: tm.s, e: tm.e });
    }
    segs.push({ s: s0 ?? 0 });
  }
  captions.forEach((o, i) => { if (captions[i + 1]) o.e = captions[i + 1].s; else o.e = dur; });
  TL[c.id] = { audio: `assets/audio/${name}.mp3`, duration: +dur.toFixed(2), segs, captions };
  console.log(c.id, dur.toFixed(1) + 's', 'words', words.length);
}
fs.writeFileSync(tlPath, JSON.stringify(TL));
