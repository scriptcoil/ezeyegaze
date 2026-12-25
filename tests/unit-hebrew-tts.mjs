// Hebrew voice helpers that need no model: splitting text, phoneme ids, and the letters-to-sound step with a fake network.
import { pieces, phonemeIds, G2P, createHebrewTTS } from '../tts/he-tts.js';
import fs from 'node:fs';
let bad = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) bad++; };
const ps = pieces('שלום. מה שלומך? אני בסדר!');
ok(ps.length === 3 && ps[1] === 'מה שלומך?', 'sentences are split at . ? !');
const long = pieces(('מילה ').repeat(80), 160);
ok(long.length >= 3 && long.every(p => p.length <= 160), 'a long text is cut into pieces of at most 160 letters');
const map = JSON.parse(fs.readFileSync(new URL('../tts/girl.json', import.meta.url))).phoneme_id_map;
const ids = phonemeIds('ʃalˈom', map);
ok(ids[0] === map['^'][0] && ids[1] === map['_'][0] && ids[ids.length - 1] === map['$'][0], 'ids start with ^ _ and end with $');
ok(ids.length === 2 + 6 * 2 + 1, 'every phoneme is followed by a pad');
ok(phonemeIds('a€', map).length === 2 + 2 + 1, 'a sound the voice does not know is dropped, not a crash');
// G2P with a fake network: letters ש ל ו ם -> 'ʃ' + a, l, o stressed, m
const meta = JSON.parse(fs.readFileSync(new URL('../tts/renikud-meta.json', import.meta.url)));
const inv = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [v, +k]));
const C = inv(meta.consonant_vocab), V = inv(meta.vowel_vocab);
const plan = { 'ש': ['ʃ', 'a'], 'ל': ['l', '∅'], 'ו': ['∅', 'o'], 'ם': ['m', '∅'] };
const g = new G2P(meta, async ids => {
  const chars = Object.fromEntries(Object.entries(meta.vocab).map(([k, v]) => [v, k]));
  const row = (n, hot) => Array.from({ length: n }, (_, i) => i === hot ? 9 : 0);
  const consonant = [], vowel = [], stress = [];
  ids.forEach((id, i) => { const ch = chars[id], p = plan[ch]; consonant.push(row(26, p ? C[p[0]] : 0)); vowel.push(row(6, p ? V[p[1]] : 0)); stress.push([0, ch === 'ו' ? 5 : 0]); });
  return { consonant, vowel, stress };
});
const out = await g.phonemize('שלום');
ok(out === 'ʃalˈom', 'letters become sounds with the stress on the likeliest letter: ' + out);
ok((await g.phonemize('שלום, hi')).endsWith(', hi'), 'punctuation and other letters pass through');
// Games ask for speech again and again: the models must load once and run one sentence at a time
{
  let created = 0, active = 0, maxActive = 0, runs = 0;
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const mk = outs => ({ run: async () => { active++; maxActive = Math.max(maxActive, active); runs++; await wait(15); active--; return outs(); } });
  const g2pOut = () => { const mat = k => ({ dims: [1, 7, k], data: Float32Array.from({ length: 7 * k }, (_, i) => i % k === 1 ? 9 : 0) }); return { consonant_logits: mat(26), vowel_logits: mat(6), stress_logits: mat(2) }; };
  const ort = { Tensor: class { constructor(t, d, dims) { this.data = d; this.dims = dims; } },
    InferenceSession: { create: async buf => { created++; await wait(20); return mk(buf[0] === 1 ? g2pOut : () => ({ audio: { data: new Float32Array(2205) } })); } } };
  const of = globalThis.fetch; globalThis.fetch = async u => String(u).startsWith('file:') ? new Response(fs.readFileSync(new URL(u))) : of(u);
  const tts = createHebrewTTS({ ort, base: new URL('../tts/', import.meta.url), fetchBuffer: async url => url.includes('renikud') ? new Uint8Array([1]) : new Uint8Array([2]) });
  const res = await Promise.all([tts.synth('בבבבב'), tts.synth('בבבבב', 'boy'), tts.synth('בבבבב')]);
  ok(created === 2, 'three requests at once load each model only once (loaded ' + created + ')');
  ok(maxActive === 1, 'and the models never run two sentences at the same time');
  ok(res.every(r => r.samples.length > 0), 'every request gets its sound');
  const stale = await tts.synth('בבבבב', 'girl', 1, () => true);
  ok(stale.samples.length === 0, 'a request that was replaced meanwhile is skipped');
  globalThis.fetch = of;
}
process.exit(bad ? 1 : 0);
