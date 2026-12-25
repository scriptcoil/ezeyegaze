#!/usr/bin/env node
// Collects every user-visible string of EzEyeGaze into locales/template.json
// and checks a translation file against it.
//
//   node tools/extract-i18n.mjs                 write locales/template.json
//   node tools/extract-i18n.mjs --check he      report strings missing from locales/he.json (exit 1 if any)
//
// A translation file is a flat JSON object: { "English text": "translated text" }.
// {placeholders} must be kept. Keys starting with "seed:" are the everyday words of the starter boards.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const keys = new Set();
const add = (k, seed) => { k = k.replace(/\r/g, ''); if (/\p{L}/u.test(k)) keys.add((seed ? 'seed:' : '') + k); };
const unescapeJs = s => s.replace(/\\(['"\\nt])/g, (m, c) => ({ n: '\n', t: '\t' }[c] ?? c));
const decode = s => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");

// ---- scan the arguments of a call: returns, per top-level argument, the string literals found at depth 0
function scanArgs(src, i) {
  const args = [[]]; let depth = 0;
  for (; i < src.length; i++) {
    const c = src[i];
    if (c === "'" || c === '"') {
      let j = i + 1, lit = '';
      for (; j < src.length && src[j] !== c; j++) { if (src[j] === '\\') { lit += src[j] + src[j + 1]; j++; } else lit += src[j]; }
      if (depth === 0) args[args.length - 1].push(unescapeJs(lit));
      i = j;
    } else if (c === '`') { i = src.indexOf('`', i + 1); if (i < 0) break; }
    else if ('([{'.includes(c)) depth++;
    else if (')]}'.includes(c)) { if (depth === 0) break; depth--; }
    else if (c === ',' && depth === 0) args.push([]);
  }
  return args;
}
function scanScript(src) {
  const re = /(?<![.\w$])(tr|toast|W|mkCell|nb|compCell)\(/g; let m;
  while ((m = re.exec(src))) {
    const before = src.slice(Math.max(0, m.index - 9), m.index); if (/function\s$/.test(before)) continue;
    const a = scanArgs(src, m.index + m[0].length), fn = m[1];
    if (fn === 'tr' || fn === 'toast') a[0].forEach(k => add(k));
    else if (fn === 'compCell') (a[1] || []).forEach(k => add(k));
    else a[0].forEach(k => add(k, true));       // W / mkCell / nb  → starter-board words
  }
}

// ---- index.html
const html = read('index.html');
const script = html.match(/<script>([\s\S]*)<\/script>/)[1];
let markup = html.replace(/<script>[\s\S]*<\/script>/, '').replace(/<style>[\s\S]*?<\/style>/, '').replace(/<!--[\s\S]*?-->/g, '');
markup = markup.replace(/<(\w+)([^>]*)data-i18n-html([^>]*)>([\s\S]*?)<\/\1>/g, (m, t, a, b, inner) => { add(inner.trim().replace(/\s+/g, ' ')); /* key = innerHTML, so no decoding */ return ''; });
for (const m of markup.matchAll(/(?:placeholder|title|aria-label)="([^"]+)"/g)) add(decode(m[1]));
for (const m of markup.matchAll(/>([^<>]+)</g)) { const t = decode(m[1].trim()); if (t) add(t); }
scanScript(script);
for (const dir of ['camera', 'features']) for (const f of fs.readdirSync(path.join(root, dir)).filter(f => f.endsWith('.js'))) scanScript(read(dir + '/' + f));   // wizard and editing features
for (const m of script.matchAll(/Ez\.t\(/g)) scanArgs(script, m.index + m[0].length)[0].forEach(k => add(k));   // the game shell in the SDK
// strings chosen through a variable, which the scanner cannot see
['Call {name}?', 'Message {name}?', 'Open {name}?'].forEach(k => add(k));
add('Fix the gaze position'); add('Camera eye gaze on/off');   // title attributes are found by the markup scan; listed for clarity

// ---- components
for (const dir of fs.readdirSync(path.join(root, 'components'), { withFileTypes: true })) {
  if (!dir.isDirectory()) continue;
  const src = read(`components/${dir.name}/index.html`);
  for (const m of src.matchAll(/Ez\.t\(/g)) scanArgs(src, m.index + m[0].length)[0].forEach(k => add(k));
}
const reg = JSON.parse(read('components/registry.json'));
for (const c of reg.components) {
  add(c.name); add(c.description || '');
  for (const it of c.config?.items || []) if (it.n) add(it.n, true);
  for (const it of c.config?.pairs || []) if (it.n) add(it.n, true);
  for (const p of c.config?.pages || []) if (p.text) add(p.text, true);
}

const sorted = [...keys];
const args = process.argv.slice(2);
if (args[0] === '--check') {
  const code = args[1]; const file = path.join(root, 'locales', code + '.json');
  const tr = JSON.parse(fs.readFileSync(file, 'utf8')); let bad = 0;
  const missing = sorted.filter(k => !(k in tr) || !tr[k]);
  const stale = Object.keys(tr).filter(k => !keys.has(k));
  const ph = k => (k.match(/\{\w+\}/g) || []).sort().join();
  const badPh = sorted.filter(k => tr[k] && ph(k) !== ph(tr[k]));
  if (missing.length) { bad++; console.log(`\n${missing.length} missing in ${code}.json:`); missing.forEach(k => console.log('  ' + JSON.stringify(k))); }
  if (badPh.length) { bad++; console.log('\nplaceholder mismatch:'); badPh.forEach(k => console.log('  ' + JSON.stringify(k))); }
  if (stale.length) console.log(`\n${stale.length} unused keys (ok, but could be removed):\n  ` + stale.map(k => JSON.stringify(k)).join('\n  '));
  console.log(bad ? '\nFAIL' : `\n${code}: complete (${sorted.length} strings)`);
  process.exit(bad ? 1 : 0);
}
const tpl = Object.fromEntries(sorted.map(k => [k, '']));
fs.writeFileSync(path.join(root, 'locales', 'template.json'), JSON.stringify(tpl, null, 1) + '\n');
console.log(`locales/template.json: ${sorted.length} strings`);
