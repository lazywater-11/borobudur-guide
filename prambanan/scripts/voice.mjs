// Drama voices: node scripts/voice.mjs [cardId...]
// Each seg is spoken by its cast member (content/guide.json "cast"), synthesised separately with msedge-tts,
// then the parts are joined with short pauses into one mp3 per card. Timeline = part offsets + word timings.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
import { createRequire } from 'node:module'; import { spawnSync } from 'node:child_process';
const req = createRequire(path.join(process.env.HOME, 'Documents/xhs-claude/package.json'));
const { MsEdgeTTS, OUTPUT_FORMAT } = req('msedge-tts'); const FFMPEG = req('ffmpeg-static');
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const G = JSON.parse(fs.readFileSync(path.join(root, 'content/guide.json'), 'utf8'));
const only = process.argv.slice(2);
const outDir = path.join(root, 'assets/audio'), partDir = path.join(root, 'gen/parts');
fs.mkdirSync(outDir, { recursive: true }); fs.mkdirSync(partDir, { recursive: true });
const norm = (s) => s.replace(/[\s，。：；？！、,.!?;:「」“”《》（）()·—…\-]/g, '');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const probe = (f) => { const m = spawnSync(FFMPEG, ['-i', f], { encoding: 'utf8' }).stderr.match(/Duration: (\d+):(\d+):([\d.]+)/); return +m[1] * 3600 + +m[2] * 60 + +m[3]; };

async function speak(seg) {
  const c = G.cast[seg.who] || G.cast['旁白'];
  const opt = { rate: c.rate || '-4%', pitch: c.pitch || '+0Hz' };
  const key = crypto.createHash('md5').update([c.voice, opt.rate, opt.pitch, seg.t].join('|')).digest('hex').slice(0, 10);
  const mp3 = path.join(partDir, key + '.mp3'), meta = path.join(partDir, key + '.json');
  for (let k = 0; !fs.existsSync(mp3) && k < 5; k++) {
    try {
      const t = new MsEdgeTTS();
      await t.setMetadata(c.voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3, { wordBoundaryEnabled: true });
      const tmp = mp3 + '_d'; fs.mkdirSync(tmp, { recursive: true });
      const r = await t.toFile(tmp, seg.t, opt);
      fs.renameSync(r.metadataFilePath, meta); fs.renameSync(r.audioFilePath, mp3); fs.rmSync(tmp, { recursive: true }); t.close();
    } catch (e) { console.log('retry', seg.who, e.message); await sleep(2500); }
  }
  const words = JSON.parse(fs.readFileSync(meta, 'utf8')).Metadata.filter((m) => m.Type === 'WordBoundary')
    .map((m) => ({ t: m.Data.text.Text, s: m.Data.Offset / 1e7, e: (m.Data.Offset + m.Data.Duration) / 1e7 }));
  return { mp3, words, dur: probe(mp3) };
}

const silence = (sec) => { const f = path.join(partDir, `sil${sec}.mp3`); if (!fs.existsSync(f)) spawnSync(FFMPEG, ['-y', '-f', 'lavfi', '-i', 'anullsrc=r=24000:cl=mono', '-t', String(sec), '-c:a', 'libmp3lame', '-b:a', '48k', f]); return f; };
const tlPath = path.join(root, 'content/timeline.json');
const TL = fs.existsSync(tlPath) ? JSON.parse(fs.readFileSync(tlPath, 'utf8')) : {};
for (const c of G.cards) {
  if (only.length && !only.includes(c.id)) continue;
  const parts = []; for (const s of c.segs) parts.push(await speak(s));
  let off = 0.15; const list = [silence(0.15)], segs = [], captions = [];
  c.segs.forEach((s, i) => {
    const p = parts[i]; segs.push({ s: off, who: s.who });
    // split the line at punctuation and time each piece from the word boundaries
    let wi = 0, carry = 0;
    for (const piece of s.t.split(/(?<=[，。：；？！…])/).map((x) => x.trim()).filter(Boolean)) {
      let need = norm(piece).length, st = null, en = null;
      if (carry > 0 && wi > 0) { const w = p.words[wi - 1]; st = w.s; en = w.e; const take = Math.min(carry, need); carry -= take; need -= take; }
      while (need > 0 && wi < p.words.length) { const w = p.words[wi++]; if (st === null) st = w.s; en = w.e; const n = norm(w.t).length; if (n > need) { carry = n - need; need = 0; } else need -= n; }
      captions.push({ who: s.who, text: piece.replace(/[，。；：]$/, ''), s: off + (st ?? 0), e: off + (en ?? p.dur) });
    }
    list.push(p.mp3); off += p.dur;
    const gap = c.segs[i + 1] && c.segs[i + 1].who !== s.who ? 0.45 : 0.25;
    if (c.segs[i + 1]) { list.push(silence(gap)); off += gap; }
  });
  captions.forEach((o, i) => { if (captions[i + 1]) o.e = captions[i + 1].s; });
  const key = crypto.createHash('md5').update(list.join('|')).digest('hex').slice(0, 6);
  const name = `${c.id}-${key}.mp3`, out = path.join(outDir, name);
  if (!fs.existsSync(out)) {
    for (const f of fs.readdirSync(outDir)) if (f.startsWith(c.id + '-')) fs.rmSync(path.join(outDir, f));
    const lst = path.join(partDir, c.id + '.txt'); fs.writeFileSync(lst, list.map((f) => `file '${f}'`).join('\n'));
    spawnSync(FFMPEG, ['-y', '-f', 'concat', '-safe', '0', '-i', lst, '-c:a', 'libmp3lame', '-b:a', '48k', '-ar', '24000', '-ac', '1', out]);
  }
  const dur = probe(out);
  TL[c.id] = { audio: `assets/audio/${name}`, duration: +dur.toFixed(2), segs, captions };
  fs.writeFileSync(tlPath, JSON.stringify(TL));
  console.log(c.id, dur.toFixed(1) + 's (sum ' + off.toFixed(1) + ')');
}
