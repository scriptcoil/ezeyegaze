// Built-in Hebrew voices (girl and boy): the settings list, which voice speaks which text, and (optionally, ~100 MB download) the real models.
//   HE_VOICE_ONLINE=1 node e2e-hebrew-voice.mjs   also downloads the models from Hugging Face and checks that sound comes out.
import { chromium } from 'playwright-core';
import { ok, finish } from './helpers.mjs';
const BASE = process.env.BASE_URL || 'http://localhost:8000';
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
const ctx = await browser.newContext({ viewport: { width: 1100, height: 800 }, locale: 'en-US' });
const page = await ctx.newPage(); page.errors = []; page.on('pageerror', e => page.errors.push(e.message));
await page.goto(BASE + '/index.html'); await page.waitForTimeout(900); await page.click('#hClose');

// ---- 1 the voice list has both built-in voices
await page.click('#bSettings');
const opts = await page.$$eval('#sVoice option', o => o.map(x => x.value));
ok(opts.includes('ezeye:he-girl') && opts.includes('ezeye:he-boy'), 'Settings offers a Hebrew girl and a Hebrew boy voice');
ok(opts.indexOf('ezeye:he-girl') < 4, 'they come right after "Default", before the long list of device voices');
await page.keyboard.press('Escape');

// ---- 2 which voice speaks (the engine is replaced by a recorder so nothing is downloaded)
await page.evaluate(() => {
  window.__said = []; window.__native = [];
  window.heEngine = async () => ({ speak: async (t, o) => { window.__said.push([t, o.voice, o.rate]); }, stop() {} });
  window.__heVoices = false;
  speechSynthesis.getVoices = () => window.__heVoices ? [{ voiceURI: 'x-he', name: 'Carmit', lang: 'he-IL' }] : [{ voiceURI: 'x-en', name: 'Sam', lang: 'en-US' }];
  speechSynthesis.speak = u => window.__native.push(u.text);
});
const say = async (text, voice, fb) => { await page.evaluate(([t, v, f]) => { settings.voice = v; window.__said = []; window.__native = []; speak(t, f); }, [text, voice, fb]); await page.waitForTimeout(60); return page.evaluate(() => ({ he: window.__said, native: window.__native })); };
let r = await say('שלום', 'ezeye:he-boy');
ok(r.he.length === 1 && r.he[0][1] === 'boy' && !r.native.length, 'the boy voice speaks Hebrew when chosen');
r = await say('שלום', 'ezeye:he-girl');
ok(r.he.length === 1 && r.he[0][1] === 'girl', 'the girl voice speaks Hebrew when chosen');
r = await say('שלום', '');
ok(r.he.length === 1 && r.he[0][1] === 'girl' && !r.native.length, 'no Hebrew voice on the device: the girl voice is used automatically');
r = await say('hello', 'ezeye:he-boy');
ok(!r.he.length && r.native.length === 1, 'English text still goes to the normal voice');
await page.evaluate(() => { window.__heVoices = true; });
r = await say('שלום', '');
ok(!r.he.length && r.native.length === 1, 'a device that has its own Hebrew voice keeps using it');
r = await say('שלום', 'ezeye:he-boy');
ok(r.he.length === 1 && r.he[0][1] === 'boy', 'but the boy voice still wins when it is chosen');
await page.evaluate(() => { settings.speech.fbVoice = 'ezeye:he-girl'; settings.voice = ''; window.__said = []; speak('כל הכבוד', true); });
await page.waitForTimeout(60); r = await page.evaluate(() => window.__said);
ok(r.length === 1 && r[0][1] === 'girl', 'the voice for spoken feedback can be the Hebrew girl too');
await page.evaluate(() => { settings.speech.fbVoice = ''; });

// ---- 2b a cell that opens a game or another board says its name first
await page.evaluate(() => { window.__heVoices = false; settings.voice = 'ezeye:he-girl'; window.__said = []; });
await page.click('#bHome'); await page.waitForTimeout(200);
await page.evaluate(() => { window.__said = []; });
await page.locator('.cell', { hasText: 'Games' }).first().click(); await page.waitForTimeout(150);
ok(await page.evaluate(() => window.__native.concat(window.__said.map(x => x[0])).some(t => /Games/.test(t))), 'a cell that opens another board says its name');
await page.evaluate(() => { window.__native = []; });
await page.locator('.cell', { hasText: 'Pop the balloons' }).first().click(); await page.waitForTimeout(400);
ok(await page.evaluate(() => !document.querySelector('#comp').hidden), 'a game cell opens its game');
ok(await page.evaluate(() => window.__native.some(t => /balloons/i.test(t))), 'and says its name first');
await page.click('#compBack');

// ---- 3 the real thing: download the models, make sound
if (process.env.HE_VOICE_ONLINE) {
  await page.reload(); await page.waitForTimeout(900); await page.click('#hClose').catch(() => {});
  const real = await page.evaluate(async () => {
    const e = await heEngine(); const out = {};
    for (const v of ['girl', 'boy']) { const t0 = performance.now(); const { samples, rate } = await e.synth('שלום, אני רוצה מים.', v); let pk = 0; for (const x of samples) pk = Math.max(pk, Math.abs(x)); out[v] = { sec: samples.length / rate, peak: pk, ms: Math.round(performance.now() - t0) }; }
    out.ipa = await e.g2p('שלום עולם');
    return out;
  });
  console.log(JSON.stringify(real));
  ok(real.girl.sec > 1.5 && real.girl.peak > .1 && real.boy.sec > 1.5 && real.boy.peak > .1, 'both voices make sound in the browser');
  ok(real.ipa.includes('ʃ') && real.ipa.includes('ˈ'), 'the phoneme step works in the browser: ' + real.ipa);
  await page.evaluate(() => { settings.voice = 'ezeye:he-boy'; speak('תודה'); });
  await page.waitForTimeout(4000);
}
await finish(browser, [page]);
