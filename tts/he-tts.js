// Hebrew voices that run inside the page (no server, nothing to install).
//   text --renikud (Hebrew letters -> IPA, 20 MB)--> phonemes --Piper voice (VITS, 63-77 MB)--> sound
// The models are downloaded once, the first time a Hebrew voice is used, and kept in the browser's Cache Storage.
// Runs on onnxruntime-web (vendor/ort), the same code runs in Node for the tests (any `ort` with InferenceSession/Tensor).
//
//   girl : Piper "noa" (thewh1teagle/piper-he-noa, CC BY 4.0), as it is
//   boy  : the same voice with a lower pitch and a longer vocal tract (the sound is played back slower and
//          spoken faster to match), so both voices cost one 77 MB download. No open Hebrew male voice works with
//          the 21 MB phoneme model; the others need a 300 MB one, which is too much for a phone.
//   G2P  : renikud (renikud/renikud, CC BY 4.0)

const HF = 'https://huggingface.co/';
export const MODELS = {
  g2p:  { url: HF + 'renikud/renikud/resolve/main/model.onnx', mb: 21 },
  girl: { url: HF + 'thewh1teagle/piper-he-noa/resolve/main/he_IL-noa-medium.onnx', mb: 77, cfg: 'girl.json', sid: 0, shift: 1 },
  boy:  { use: 'girl', shift: .84 },
};
export const VOICE_IDS = ['girl', 'boy'];

const HEB = /[\u05D0-\u05EA]/;
const ALEF = 0x5D0, TAF = 0x5EA;
const isHeb = c => { const n = c.charCodeAt(0); return n >= ALEF && n <= TAF; };

/** Hebrew letters -> IPA. A port of renikud-onnx (CC BY 4.0). `run(ids, mask)` gives {consonant, vowel, stress} logits [seq][classes]. */
export class G2P {
  constructor(meta, run) { this.m = meta; this.run = run; }
  static norm(t) { return t.replace(/[׳'`´]/g, "'").replace(/[״“”"]/g, '"'); }
  async phonemize(text) {
    const m = this.m;
    text = G2P.norm(text);
    const s = text.normalize('NFD');
    const chars = [...s];
    const unk = m.vocab['[UNK]'] ?? 0;
    const ids = [m.cls], offs = [[0, 0]];
    chars.forEach((c, i) => { ids.push(m.vocab[c] ?? unk); offs.push([i, i + 1]); });
    ids.push(m.sep); offs.push([0, 0]);
    const { consonant, vowel, stress } = await this.run(ids, ids.map(() => 1));
    const argmax = row => { let b = 0; for (let k = 1; k < row.length; k++) if (row[k] > row[b]) b = k; return b; };
    // the likeliest stressed letter of every word
    const stressed = new Set();
    const wre = /\S+/gu; let w;
    const wordSpans = []; while ((w = wre.exec(s))) wordSpans.push([w.index, w.index + w[0].length]);
    // offsets are in code units of the NFD string; chars are code points, which matches for Hebrew and ASCII
    wordSpans.forEach(([a, b]) => {
      let best = -1, bv = -Infinity;
      for (let t = 1; t < offs.length - 1; t++) { const o = offs[t][0]; if (o >= a && o < b && stress[t][1] > bv) { bv = stress[t][1]; best = t; } }
      if (best >= 0) stressed.add(best);
    });
    let out = '';
    for (let t = 1; t < offs.length - 1; t++) {
      const ch = chars[offs[t][0]];
      if (!isHeb(ch)) { if (ch !== "'" && ch !== '"') out += ch; continue; }
      let cid = argmax(consonant[t]);
      const allowed = m.letter_consonant_constraints[ch];
      if (allowed && !allowed.includes(cid)) cid = allowed.reduce((a, b) => consonant[t][b] > consonant[t][a] ? b : a);
      let cons = m.consonant_vocab[cid] ?? '∅';
      const next = chars[offs[t][0] + 1];
      if (m.geresh_map[ch] && next === "'") cons = m.geresh_map[ch];
      const vow = m.vowel_vocab[argmax(vowel[t])] ?? '∅';
      const st = stressed.has(t);
      const last = !next || !/\p{L}/u.test(next);
      if (ch === 'ח' && last && vow === 'a') out += (st ? 'ˈ' : '') + 'aχ';
      else out += (cons !== '∅' ? cons : '') + (st ? 'ˈ' : '') + (vow !== '∅' ? vow : '');
    }
    return out;
  }
}

/** Phonemes -> Piper ids: ^ _ p _ p _ ... $ ; characters the voice does not know are dropped. */
export function phonemeIds(ipa, map) {
  const ids = [...map['^'], ...map['_']];
  for (const p of [...ipa.normalize('NFC')]) { const v = map[p]; if (v) ids.push(...v, ...map['_']); }
  ids.push(...map['$']);
  return ids;
}

/** Split into pieces the models can take: sentences, then at most ~160 letters. */
export function pieces(text, max = 160) {
  const out = [];
  for (const s of text.replace(/\s+/g, ' ').trim().split(/(?<=[.!?…؟\n])\s+/u)) {
    if (!s) continue;
    if (s.length <= max) { out.push(s); continue; }
    let cur = '';
    for (const w of s.split(' ')) { if ((cur + ' ' + w).length > max && cur) { out.push(cur); cur = w; } else cur = cur ? cur + ' ' + w : w; }
    if (cur) out.push(cur);
  }
  return out;
}

export function createHebrewTTS({ ort, base, fetchBuffer, onProgress, cacheName = 'ezeyegaze-he-tts-v1' }) {
  const sessions = {}, cfgs = {};
  let meta = null, g2p = null;

  const getJSON = async name => (await fetch(new URL(name, base))).json();

  async function download(key) {
    const { url, mb } = MODELS[key];
    if (fetchBuffer) return fetchBuffer(url);
    let cache = null; try { cache = await caches.open(cacheName); } catch {}
    let res = cache && await cache.match(url);
    if (!res) {
      res = await fetch(url);
      if (!res.ok) throw new Error('download failed ' + res.status);
      const total = +res.headers.get('content-length') || mb * 1e6, reader = res.body.getReader(), parts = []; let got = 0;
      for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); got += value.length; onProgress && onProgress(key, Math.min(1, got / total)); }
      const buf = new Uint8Array(got); let o = 0; for (const p of parts) { buf.set(p, o); o += p.length; }
      if (cache) { try { await cache.put(url, new Response(buf, { headers: { 'content-type': 'application/octet-stream' } })); } catch {} }   // keep it for next time
      onProgress && onProgress(key, 1);
      return buf;
    }
    return new Uint8Array(await res.arrayBuffer());
  }
  const open = async key => ort.InferenceSession.create(await download(key), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });

  const loading = {};   // one download/start-up per model, however many callers ask at once
  const once = (k, f) => loading[k] || (loading[k] = f().catch(e => { delete loading[k]; throw e; }));
  async function ensure(voice) {
    voice = MODELS[voice].use || voice;
    if (!meta) meta = await once('meta', () => getJSON('renikud-meta.json'));
    if (!g2p) await once('g2p', async () => {
      const s = await open('g2p');
      g2p = new G2P(meta, async (ids, mask) => {
        const t = a => new ort.Tensor('int64', BigInt64Array.from(a.map(BigInt)), [1, a.length]);
        const r = await s.run({ input_ids: t(ids), attention_mask: t(mask) });
        const rows = (x) => { const [, n, k] = x.dims; const d = x.data; return Array.from({ length: n }, (_, i) => d.subarray(i * k, (i + 1) * k)); };
        return { consonant: rows(r.consonant_logits), vowel: rows(r.vowel_logits), stress: rows(r.stress_logits) };
      });
    });
    if (!sessions[voice]) await once('v:' + voice, async () => { cfgs[voice] = await getJSON(MODELS[voice].cfg); sessions[voice] = await open(voice); });
  }
  // The models can only run one sentence at a time. Games ask for speech again and again; a queue keeps them from colliding.
  let chain = Promise.resolve();
  const queued = f => { const p = chain.then(f); chain = p.catch(() => {}); return p; };

  /** Samples (Float32Array) and rate of one text. rate: 1 = normal speed. */
  function synth(text, voice = 'girl', rate = 1, stale = () => false) { return queued(() => synthNow(text, voice, rate, stale)); }
  async function synthNow(text, voice, rate, stale) {
    await ensure(voice);
    const shift = MODELS[voice].shift || 1; voice = MODELS[voice].use || voice;
    const cfg = cfgs[voice], sess = sessions[voice], sr = Math.round(cfg.rate * shift), parts = [], gap = new Float32Array(Math.round(sr * .18));
    for (const piece of pieces(text)) {
      if (stale()) break;
      if (!HEB.test(piece) && !/[a-z0-9]/i.test(piece)) continue;
      let ipa = await g2p.phonemize(piece);
      const ids = phonemeIds(ipa, cfg.phoneme_id_map);
      if (ids.length < 5) continue;
      const feeds = {
        input: new ort.Tensor('int64', BigInt64Array.from(ids.map(BigInt)), [1, ids.length]),
        input_lengths: new ort.Tensor('int64', BigInt64Array.from([BigInt(ids.length)]), [1]),
        scales: new ort.Tensor('float32', Float32Array.from([cfg.inference.noise_scale, cfg.inference.length_scale * shift / Math.max(.4, Math.min(2.5, rate)), cfg.inference.noise_w]), [3]),
      };
      if (cfg.num_speakers > 1) feeds.sid = new ort.Tensor('int64', BigInt64Array.from([BigInt(MODELS[voice].sid ?? 0)]), [1]);
      const r = await sess.run(feeds);
      parts.push(Float32Array.from(Object.values(r)[0].data), gap);
    }
    const n = parts.reduce((a, p) => a + p.length, 0), out = new Float32Array(n); let o = 0;
    for (const p of parts) { out.set(p, o); o += p.length; }
    return { samples: out, rate: sr };
  }

  // ---- playback (browser only) ----
  let ctx = null, src = null, token = 0;
  function stop() { token++; if (src) { try { src.stop(); } catch {} src = null; } }
  async function speak(text, { voice = 'girl', rate = 1, volume = 1 } = {}) {
    stop(); const my = token;
    const { samples, rate: sr } = await synth(text, voice, rate, () => my !== token);
    if (my !== token || !samples.length) return;
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') await ctx.resume();
    const buf = ctx.createBuffer(1, samples.length, sr); buf.copyToChannel(samples, 0);
    const g = ctx.createGain(); g.gain.value = volume; g.connect(ctx.destination);
    src = ctx.createBufferSource(); src.buffer = buf; src.connect(g);
    await new Promise(res => { src.onended = res; src.start(); });
  }
  const loaded = voice => !!sessions[MODELS[voice].use || voice];
  return { synth, speak, stop, ensure, loaded, g2p: async t => { await ensure('girl'); return g2p.phonemize(t); } };
}
