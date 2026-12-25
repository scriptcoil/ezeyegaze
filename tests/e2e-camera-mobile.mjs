// Camera eye gaze on a PHONE: setup choice, calibration layout, automatic model, turning the screen, and the real tracker's picture rotation.
// The camera is simulated for the wizard (as in e2e-camera.mjs); the real tracker is exercised with Chrome's fake camera device.
import { chromium } from 'playwright-core';
import { ok, finish } from './helpers.mjs';
const BASE = process.env.BASE_URL || 'http://localhost:8000';
const SIM = () => {
  let n = 1; const noise = () => ((n = (n * 16807) % 2147483647) / 2147483647 - .5) * .006;
  window.__ezGazeTrackerFactory = async () => {
    const tr = { video: null, stream: null, onFrame: null, maxFps: 30, running: false, timer: null };
    const gaze = () => { const t = document.querySelector('.gz-target'); if (t) return { x: +t.dataset.x, y: +t.dataset.y }; return window.__simGaze || { x: .5, y: .5 }; };
    const feat = () => { const g = gaze(), r = noise() * 8;       // a hand-held phone: the head rolls a little
      return { u: .5 + .30 * (g.x - .5) + .10 * (g.x - .5) ** 2 + noise(), v: .02 + .22 * (g.y - .5) + .08 * (g.y - .5) ** 2 + noise() - .3 * (g.x - .5) * r, lid: .5 + .55 * (g.y - .5) + noise(), open: .3, yaw: noise(), pitch: noise(), cx: .5, cy: .45, scale: .5, roll: r, eyeScale: .2, yaw3: noise(), pitch3: noise() }; };
    tr.start = async () => { tr.running = true; clearInterval(tr.timer); tr.timer = setInterval(() => tr.onFrame && tr.onFrame({ feat: feat(), lm: null, w: 480, h: 640, t: performance.now(), brightness: 120, rot: 0 }), 33); };
    tr.stop = () => { tr.running = false; clearInterval(tr.timer); };
    return tr;
  };
};
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'en-US', permissions: ['camera'] }); await ctx.addInitScript(SIM);
const page = await ctx.newPage(); page.errors = []; page.on('pageerror', e => page.errors.push(e.message));
await page.goto(BASE + '/index.html'); await page.waitForTimeout(900); await page.click('#hClose');
const bad = ms => page.waitForTimeout(ms);
const dotShown = () => page.evaluate(() => document.querySelector('#gazeDot').matches(':popover-open'));

// ---- 1 the wizard on a phone, and the setup choice
await page.click('#bSettings'); await page.click('#gzSetup'); await page.waitForSelector('#gz .gz-chip.on');
ok(await page.evaluate(() => { const b = document.querySelector('#gz .gz-body'); return b.scrollWidth <= b.clientWidth + 2; }), 'the wizard fits the phone screen without sideways scrolling');
await bad(800);
const kindSel = page.locator('.gz-dev select').first();
ok((await kindSel.inputValue()) === 'upright', 'a phone held upright is recognised: ' + await kindSel.inputValue());
ok(await page.evaluate(() => { const c = settings.camera; return c.setup === 'upright' && c.smooth === 60 && c.sticky === 32; }), 'its steadiness and stay-still radius are set for a small screen');
await kindSel.selectOption('side'); ok(await page.evaluate(() => settings.camera.setup) === 'side', 'the setup can be changed');
await kindSel.selectOption('upright');
await page.locator('.gz-dev input[type=checkbox]').first().check(); ok(await page.evaluate(() => settings.camera.held && settings.camera.smooth === 70 && settings.camera.sticky === 42), '"held in a hand" makes the pointer calmer');
await page.locator('.gz-dev input[type=checkbox]').first().uncheck();
ok(await page.locator('.gz-list li.ok').count() >= 4 && !(await page.locator('.gz-foot .pri').isDisabled()), 'checks pass with a portrait picture');
await page.click('.gz-foot .pri');

// ---- 2 calibration dots cover the edges of the phone screen
await page.evaluate(() => { const r = document.querySelector('#gz input[type=range]'); r.value = .8; r.dispatchEvent(new Event('input')); });
await page.click('.gz-foot .pri'); await page.waitForSelector('.gz-target');
const seen = new Set(); const t0 = Date.now();
while (!(await page.locator('.gz-map').count()) && Date.now() - t0 < 60000) { const d = await page.locator('.gz-target').first().evaluate(e => e.dataset.x + ',' + e.dataset.y).catch(() => null); if (d) seen.add(d); await bad(120); }
const xs = [...seen].map(s => +s.split(',')[0]), ys = [...seen].map(s => +s.split(',')[1]);
ok(seen.size === 9 && Math.min(...xs) === .07 && Math.max(...xs) === .93 && Math.min(...ys) === .07 && Math.max(...ys) === .93, 'nine dots reach to 7 % from the screen edges (' + [...seen].length + ' dots)');
await page.waitForSelector('.gz-map', { timeout: 20000 });
ok(/Expected error at a new spot/.test(await page.locator('#gz .gz-body').textContent()), 'the review shows the expected error at a NEW spot, not only at the dots');
ok(await page.evaluate(() => settings.camera.autoModel !== false), 'the model was chosen automatically');
await page.click('.gz-foot .pri'); await page.waitForSelector('.gz-test');
ok(/Using:/.test(await page.locator('.gz-side').textContent()), 'the test step says which features the model uses: ' + (await page.locator('.gz-side .gz-tip', { hasText: 'Using:' }).textContent()));
const opts = await page.locator('.gz-side select').first().locator('option').allTextContents(); ok(opts[0].startsWith('Automatic'), 'Automatic is the first model choice');
await page.selectOption('.gz-side select >> nth=0', '1'); ok(await page.evaluate(() => settings.camera.autoModel === false && settings.camera.degree === 1), 'choosing a model by hand switches the automatic choice off');
await page.selectOption('.gz-side select >> nth=0', 'auto'); ok(await page.evaluate(() => settings.camera.autoModel === true), '…and Automatic switches it back on');
await page.click('.gz-foot .pri'); await bad(1200);

// ---- 3 turning the screen
ok(await dotShown(), 'gaze is running after "Save and use"');
const turn = type => page.evaluate(t => { Object.defineProperty(screen.orientation, 'type', { configurable: true, get: () => t }); screen.orientation.dispatchEvent(new Event('change')); }, type);
await turn('landscape-primary'); await bad(900);
ok(!(await dotShown()), 'turning the screen to another position stops the gaze pointer (the calibration no longer fits)');
ok(/screen is turned/i.test(await page.evaluate(() => document.body.innerText)), 'and tells the person why');
await turn('portrait-primary'); await bad(900);
ok(await dotShown(), 'turning it back resumes the gaze');

// ---- 4 the real tracker with a camera that shows no face: the picture is searched for a turned face and does not crash
const probe = await page.evaluate(async () => {
  const { createTracker } = await import('./camera/tracker.js'); const tr = await createTracker(); const rots = new Set(); let frames = 0, withFace = 0;
  tr.onFrame = fr => { frames++; if (fr.feat) withFace++; rots.add(fr.rot); };
  tr.res = [640, 480]; await tr.start(); await new Promise(r => setTimeout(r, 9000)); tr.close();
  return { frames, withFace, rots: [...rots].sort((a, b) => a - b) };
});
ok(probe.frames > 20, 'the real tracker delivers frames (' + probe.frames + ')');
ok(probe.rots.length >= 3 && probe.rots.every(r => [0, 90, 180, 270].includes(r)), 'with no face found it tries the turned pictures (turns tried: ' + probe.rots.join(', ') + ')');
await finish(browser, [page]);
