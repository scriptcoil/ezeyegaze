// Hebrew voice helpers that need no model: splitting text, phoneme ids, and the letters-to-sound step with a fake network.
import { pieces, phonemeIds, G2P } from '../tts/he-tts.js';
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
process.exit(bad ? 1 : 0);
