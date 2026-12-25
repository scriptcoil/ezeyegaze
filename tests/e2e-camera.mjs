// Camera eye gaze: wizard, per-point fixing, manual tuning and live control — with a SIMULATED camera.
// The simulated tracker looks at the calibration dot (or at window.__simGaze), so the real maths, UI and dwell chain are exercised.
import { launch, open, ok, finish, cell, TMP } from './helpers.mjs';
const SIM = () => {
  let n = 1; const noise = () => ((n = (n * 16807) % 2147483647) / 2147483647 - .5) * .006;
  window.__ezGazeTrackerFactory = async () => {
    const tr = { video: null, stream: null, onFrame: null, maxFps: 30, running: false, timer: null };
    const gaze = () => {
      const t = document.querySelector('.gz-target');
      if (t) { const id = +t.dataset.id; if (window.__simBadId === id) return { x: .92, y: .92 }; return { x: +t.dataset.x, y: +t.dataset.y }; }   // the person looks at the dot
      return window.__simGaze || { x: .5, y: .5 };
    };
    const feat = () => { const g = gaze(); return { u: .5 + .30 * (g.x - .5) + .10 * (g.x - .5) ** 2 + noise(), v: .02 + .22 * (g.y - .5) + .08 * (g.y - .5) ** 2 + noise(), open: window.__simOpen ?? .3, yaw: noise(), pitch: noise(), cx: .5, cy: .45, scale: .35 }; };
    tr.start = async () => { tr.running = true; clearInterval(tr.timer); tr.timer = setInterval(() => tr.onFrame && tr.onFrame({ feat: window.__simFace === false ? null : feat(), lm: null, w: 640, h: 480, t: performance.now(), brightness: 120 }), 33); };
    tr.stop = () => { tr.running = false; clearInterval(tr.timer); };
    return tr;
  };
};
const browser = await launch();
const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 }, locale: 'en-US' }); await ctx.addInitScript(SIM);
const page = await ctx.newPage(); page.errors = []; page.on('pageerror', e => page.errors.push(e.message));
await page.goto((process.env.BASE_URL || 'http://localhost:8000') + '/index.html'); await page.waitForTimeout(900); await page.click('#hClose');
const W = 1200, H = 800, bad = ms => page.waitForTimeout(ms);
const dotPos = () => page.evaluate(() => { const d = document.querySelector('#gazeDot'); return d.matches(':popover-open') ? { x: parseFloat(d.style.left), y: parseFloat(d.style.top) } : null; });
const lookAt = async sel => { await park(); const b = await page.locator(sel).first().boundingBox(); await page.evaluate(p => window.__simGaze = p, { x: (b.x + b.width / 2) / W, y: (b.y + b.height / 2) / H }); };
const park = async () => { await page.mouse.move(600, 20);   // the real mouse must not hover anything either
   const t = await page.locator('#title').boundingBox(); await page.evaluate(p => window.__simGaze = p, { x: (t.x + t.width / 2) / W, y: (t.y + t.height / 2) / H }); await page.waitForTimeout(1500); };   // rest the gaze on the (non-selectable) title

// ---- 1 camera step
ok(!(await page.locator('#bGaze').isVisible()), 'no camera button before a calibration exists');
await page.click('#bSettings'); ok(await page.locator('#gzSetup').isVisible(), 'settings has a camera eye gaze section'); await page.click('#gzSetup'); await page.waitForSelector('#gz .gz-chip.on');
ok(await page.locator('#gz').isVisible() && (await page.locator('.gz-chip.on').textContent()).startsWith('1.'), 'wizard opens on the camera step');
await bad(800); ok(await page.locator('.gz-list li.ok').count() >= 4 && !(await page.locator('.gz-foot .pri').isDisabled()), 'checklist: face, eyes, distance and light are good; Next is enabled');
await page.evaluate(() => window.__simFace = false); await bad(500); ok(await page.locator('.gz-list li.bad').count() >= 1 && await page.locator('.gz-foot .pri').isEnabled(), 'losing the face is shown');
await page.evaluate(() => window.__simFace = true); await bad(300);
await page.click('.gz-foot .pri');
// ---- 2 calibrate, with one bad dot (the person looked away at dot 4)
ok((await page.locator('.gz-chip.on').textContent()).startsWith('2.'), 'calibrate step');
await page.evaluate(() => { const r = document.querySelector('#gz input[type=range]'); r.value = .8; r.dispatchEvent(new Event('input')); window.__simBadId = 3; });
await page.click('.gz-foot .pri'); await page.waitForSelector('.gz-target'); ok(true, 'dots appear one by one');
const first = await page.locator('.gz-target').first().evaluate(e => e.dataset.x + ',' + e.dataset.y); ok(first === '0.5,0.5', 'the first dot is in the centre');
await page.waitForSelector('.gz-map', { timeout: 40000 }); ok((await page.locator('.gz-chip.on').textContent()).startsWith('3.'), 'review step after the last dot');
// ---- 3 review and fix one by one
ok(await page.locator('.gz-tbl tr[data-id]').count() === 9, 'one row per dot');
const errOf = id => page.locator(`.gz-tbl tr[data-id="${id}"] td`).nth(1).textContent().then(t => parseInt(t));
const e3 = await errOf(3); ok(e3 > 150, 'the bad dot stands out in the list (' + e3 + ' px)'); ok(await page.locator('.gz-tbl tr.worst').getAttribute('data-id') === '3', 'and is marked as the worst');
await page.evaluate(() => window.__simBadId = null);
await page.locator('.gz-tbl tr[data-id="3"] button', { hasText: 'Redo' }).click(); await page.waitForSelector('.gz-target'); await page.waitForSelector('.gz-target', { state: 'detached', timeout: 15000 }); await bad(300);
const e3b = await errOf(3); ok(e3b < e3 / 2 && e3b < 120, 'redoing only that dot repairs it (' + e3 + ' → ' + e3b + ' px)');
await page.locator('.gz-tbl tr[data-id="5"] button', { hasText: 'Off' }).click(); ok(await page.locator('.gz-tbl tr.off[data-id="5"]').count() === 1, 'a dot can be switched off');
await page.locator('.gz-tbl tr[data-id="5"] button', { hasText: 'On' }).click();
const mb = await page.locator('.gz-map').boundingBox(); await page.mouse.click(mb.x + mb.width * .4, mb.y + mb.height * .6); await page.waitForSelector('.gz-target'); await page.waitForSelector('.gz-target', { state: 'detached', timeout: 15000 }); await bad(300);
ok(await page.locator('.gz-tbl tr[data-id]').count() === 10, 'clicking the map adds a dot where you click');
ok(/good|usable/.test(await page.locator('.gz-q').textContent()), 'overall quality is rated: ' + await page.locator('.gz-q').textContent());
await page.click('.gz-foot .pri');
// ---- 4 test and tune
ok((await page.locator('.gz-chip.on').textContent()).startsWith('4.'), 'test step'); await page.evaluate(() => { window.__simBadId = null; });
await lookAt('.gz-test button:nth-child(1)'); await bad(2400);
ok(parseInt(await page.locator('.gz-side b').nth(0).textContent()) >= 1, 'looking at a number selects it by dwell (hits: ' + await page.locator('.gz-side b').nth(0).textContent() + ')');
const p0 = await dotPos(), b1 = await page.locator('.gz-test button:nth-child(1)').boundingBox();
ok(p0 && Math.hypot(p0.x - (b1.x + b1.width / 2), p0.y - (b1.y + b1.height / 2)) < 120, 'the gaze dot is where the person looks (±' + Math.round(Math.hypot(p0.x - (b1.x + b1.width / 2), p0.y - (b1.y + b1.height / 2))) + ' px)');
for (let i = 0; i < 5; i++) await page.locator('.gz-side button', { hasText: '+20' }).first().click(); await bad(2500);
const p1 = await dotPos(); ok(await page.evaluate(() => JSON.parse(localStorage.getItem('ezeyegaze.settings')).camera.offsetX) === 100 && p1.x > p0.x + 40, 'manual offset moves the dot (' + Math.round(p0.x) + ' → ' + Math.round(p1.x) + ' px)');
await page.locator('.gz-side button', { hasText: 'Reset the manual fixes' }).click(); await bad(600);
await page.selectOption('.gz-side select', '1'); await bad(300); ok(await page.evaluate(() => JSON.parse(localStorage.getItem('ezeyegaze.settings')).camera.degree) === 1 && await dotPos() !== null, 'switching to the simple model keeps tracking');
await page.selectOption('.gz-side select', '2');
// ---- save and use for real
await page.click('.gz-foot .pri'); await bad(500);
ok(!(await page.locator('#gz').count()) && await page.locator('#bGaze.on').isVisible() && await page.locator('#bGazeFix').isVisible(), 'saved: the camera button is on, the fix button is shown');
await park(); await page.click('#bHome'); await bad(300); await lookAt('.cell:has-text("Talk")'); await bad(2300);
ok((await page.textContent('#title')) === 'Talk', 'looking at “Talk” opens it by dwell: gaze drives the app');
await park(); await page.click('#bHome'); await page.mouse.move(600, 20); await bad(300);
// ---- a game, controlled by gaze only (through the sandboxed iframe)
await lookAt('.cell:has-text("Games")'); await bad(2300); ok((await page.textContent('#title')) === 'Games', 'gaze opens Games');
await lookAt('.cell:has-text("Pop the balloons")'); await bad(2300); ok(await page.locator('#comp:not([hidden])').count() === 1, 'gaze starts a game');
await bad(1200); const fr = page.frameLocator('#compFrame'); const sb = await fr.locator('.ez-b.go').boundingBox(); const ib = await page.locator('#compFrame').boundingBox();
await park(); await page.evaluate(p => window.__simGaze = p, { x: (sb.x + sb.width / 2) / W, y: (sb.y + sb.height / 2) / H }); await bad(2400);
ok((await fr.locator('#ez-shell').evaluate(e => getComputedStyle(e).display)) === 'none', 'gaze presses Start inside the game');
const bb = await fr.locator('.b').first().boundingBox(); await page.evaluate(p => window.__simGaze = p, { x: (bb.x + bb.width / 2) / W, y: (bb.y + bb.height / 2) / H }); await bad(2400);
ok(await fr.locator('.b.gone').count() >= 1, 'gaze pops a balloon');
await page.evaluate(() => document.querySelector('#compBack').click());
// ---- losing the face, quick fix, off switch
await page.evaluate(() => window.__simFace = false); await bad(1500); ok(await dotPos() === null, 'the dot disappears when the face is lost');
await page.evaluate(() => window.__simFace = true);
await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('ezeyegaze.settings')); s.camera.offsetX = 120; localStorage.setItem('ezeyegaze.settings', JSON.stringify(s)); });
await page.reload(); await bad(2500); await page.evaluate(() => window.__simFace = true);
ok(await page.locator('#bGaze.on').count() === 1, 'after a reload the saved calibration starts by itself');
await park(); await page.evaluate(() => { hist = []; go(boards[0].id, false); settings.camera.select = 'blink'; settings.camera.blinkMs = 500; saveSettings(); });
await lookAt('.cell:has-text("Talk")'); await bad(2000); ok((await page.textContent('#title')) === 'Menu', 'blink mode: looking at a cell does not select it');
await page.evaluate(() => window.__simOpen = 0.02); await bad(900); await page.evaluate(() => window.__simOpen = undefined); await bad(300);
ok((await page.textContent('#title')) === 'Talk', 'blink mode: a long blink selects the cell you look at');
await page.evaluate(() => { settings.camera.select = 'dwell'; saveSettings(); }); await park(); await page.click('#bHome'); await page.mouse.move(600, 20); await bad(300);
await page.click('#bGazeFix'); await page.waitForSelector('.gz-target'); await page.waitForSelector('.gz-target', { state: 'detached', timeout: 8000 });
const off = await page.evaluate(() => JSON.parse(localStorage.getItem('ezeyegaze.settings')).camera.offsetX); ok(Math.abs(off) < 60, 'quick fix re-centres the gaze (offset 120 → ' + off + ' px)');
await page.click('#bGaze'); await bad(400); ok(await page.locator('#bGaze:not(.on)').count() === 1 && await dotPos() === null, 'the 👁 button switches camera gaze off');
await finish(browser, [page]);
