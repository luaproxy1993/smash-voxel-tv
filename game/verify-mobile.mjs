import http from 'http';
import fs from 'fs';
import path from 'path';
import { chromium } from 'playwright-core';

const releaseDir = '/workspace/smash-tv-voxel/release';
const verifyDir = '/workspace/smash-tv-voxel/verify';
const server = http.createServer((req, res) => {
  const filePath = path.join(releaseDir, req.url === '/' ? 'smash-tv-voxel.html' : req.url);
  if (fs.existsSync(filePath)) {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    fs.createReadStream(filePath).pipe(res);
  } else { res.writeHead(404); res.end('Not found'); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const url = 'http://127.0.0.1:' + server.address().port + '/';
const browser = await chromium.launch({
  executablePath: '/usr/bin/google-chrome', headless: true,
  args: ['--no-sandbox', '--disable-setuid-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required']
});

const report = {};

async function touch(cdp, type, points) {
  await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
}

// ---------------- MOBILE PORTRAIT ----------------
{
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true,
    userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'
  });
  const page = await ctx.newPage();
  const consoleErrors = [], pageErrors = [];
  page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  page.on('pageerror', e => pageErrors.push(e.message));
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#btn-start');
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(verifyDir, 'verify-04a-mobile-portrait-title.png') });
  const touchUiBefore = await page.evaluate(() => document.body.classList.contains('touch-ui'));
  await page.tap('#btn-start');
  await page.waitForTimeout(2500);
  const afterStart = await page.evaluate(() => window.__SMASH_TV__.getState());

  const cdp = await ctx.newCDPSession(page);
  // Left thumb down in left zone, right thumb down in right zone
  await touch(cdp, 'touchStart', [{ x: 95, y: 720, id: 1 }]);
  await touch(cdp, 'touchStart', [{ x: 95, y: 720, id: 1 }, { x: 290, y: 735, id: 2 }]);
  // Drag left stick up-right (move), right stick to the right (aim + fire)
  for (let i = 1; i <= 6; i++) {
    await touch(cdp, 'touchMove', [
      { x: 95 + 5 * i, y: 720 - 6 * i, id: 1 },
      { x: 290 + 8 * i, y: 735 - 1 * i, id: 2 }
    ]);
    await page.waitForTimeout(60);
  }
  await page.screenshot({ path: path.join(verifyDir, 'verify-04-mobile-portrait.png') });
  await page.waitForTimeout(300);
  const duringSticks = await page.evaluate(() => ({
    leftActive: document.getElementById('stick-left').classList.contains('active'),
    rightActive: document.getElementById('stick-right').classList.contains('active'),
    rightFiring: document.getElementById('stick-right').classList.contains('firing'),
    leftPos: (() => { const r = document.getElementById('stick-left').getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top)]; })(),
    bullets: window.__SMASH_TV__.getState()
  }));
  // Tap weapon slot 4 (missiles) with a third finger while both sticks held
  const slot4 = await page.evaluate(() => { const r = document.querySelector('.weap-slot[data-idx="3"]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await touch(cdp, 'touchStart', [{ x: 125, y: 684, id: 1 }, { x: 338, y: 729, id: 2 }, { x: slot4.x, y: slot4.y, id: 3 }]);
  await touch(cdp, 'touchEnd', [{ x: 125, y: 684, id: 1 }, { x: 338, y: 729, id: 2 }]);
  await page.waitForTimeout(350);
  const afterWeapon = await page.evaluate(() => window.__SMASH_TV__.getState());
  // Tap DASH with third finger
  const dashPos = await page.evaluate(() => { const r = document.getElementById('touch-dash-btn').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  const beforeDash = await page.evaluate(() => window.__SMASH_TV__.getState());
  await touch(cdp, 'touchStart', [{ x: 125, y: 684, id: 1 }, { x: 338, y: 729, id: 2 }, { x: dashPos.x, y: dashPos.y, id: 4 }]);
  await touch(cdp, 'touchEnd', [{ x: 125, y: 684, id: 1 }, { x: 338, y: 729, id: 2 }]);
  await page.waitForTimeout(70);
  const dashShotHeld = await page.evaluate(() => window.__SMASH_TV__.getState().dashCount);
  const afterDash = await page.evaluate(() => window.__SMASH_TV__.getState());
  const sticksStillHeld = await page.evaluate(() => ({
    leftActive: document.getElementById('stick-left').classList.contains('active'),
    rightActive: document.getElementById('stick-right').classList.contains('active')
  }));
  // Audio button toggle test
  await page.tap('#btn-audio');
  const bgmAfterToggle = await page.evaluate(() => window.__SMASH_TV__.getState().audio);
  await page.tap('#btn-audio');
  const bgmAfterToggle2 = await page.evaluate(() => window.__SMASH_TV__.getState().audio);

  // Release sticks
  await touch(cdp, 'touchEnd', []);
  await page.waitForTimeout(200);
  const afterRelease = await page.evaluate(() => ({
    leftActive: document.getElementById('stick-left').classList.contains('active'),
    rightActive: document.getElementById('stick-right').classList.contains('active')
  }));

  // Hero screen position check
  const heroScreen = await page.evaluate(() => {
    // approximate via projection is internal; use canvas sampling not possible -> return rig info
    return window.__SMASH_TV__.getState().portrait;
  });

  // Boss stage
  await page.evaluate(() => window.__SMASH_TV__.jumpToRoom('boss_stage'));
  await page.waitForTimeout(1900);
  await touch(cdp, 'touchStart', [{ x: 100, y: 730, id: 5 }]);
  await touch(cdp, 'touchStart', [{ x: 100, y: 730, id: 5 }, { x: 300, y: 740, id: 6 }]);
  for (let i = 1; i <= 5; i++) {
    await touch(cdp, 'touchMove', [{ x: 100 - 4 * i, y: 730 - 3 * i, id: 5 }, { x: 300 + 2 * i, y: 740 - 9 * i, id: 6 }]);
    await page.waitForTimeout(60);
  }
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(verifyDir, 'verify-05-mobile-portrait-boss.png') });
  const bossState = await page.evaluate(() => window.__SMASH_TV__.getState());
  await touch(cdp, 'touchEnd', []);

  // Layout overlap check
  const layout = await page.evaluate(() => {
    const ids = ['hud-top-left', 'hud-top-right', 'hud-top-center', 'boss-hud', 'hud-bottom-left', 'stick-left', 'stick-right', 'touch-dash-btn', 'btn-audio'];
    const out = {};
    for (const id of ids) {
      const el = document.getElementById(id);
      const r = el.getBoundingClientRect();
      out[id] = [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)];
    }
    out.docScroll = [document.documentElement.scrollWidth, document.documentElement.scrollHeight, window.innerWidth, window.innerHeight];
    return out;
  });

  report.mobile = { consoleErrors, pageErrors, touchUiBefore, afterStart, duringSticks, afterWeapon: afterWeapon.weapon, beforeDashCount: beforeDash.dashCount, afterDashCount: afterDash.dashCount, sticksStillHeld, bgmAfterToggle, bgmAfterToggle2, afterRelease, heroScreen, bossState, layout };
  await ctx.close();
}

// ---------------- DESKTOP REGRESSION ----------------
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  const consoleErrors = [], pageErrors = [];
  page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  page.on('pageerror', e => pageErrors.push(e.message));
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.click('#btn-start');
  await page.waitForTimeout(2200);
  await page.mouse.move(900, 320);
  await page.mouse.down();
  await page.keyboard.down('KeyD');
  await page.waitForTimeout(250);
  await page.keyboard.press('Space');
  await page.waitForTimeout(120);
  await page.screenshot({ path: path.join(verifyDir, 'verify-06-desktop-regression.png') });
  await page.keyboard.up('KeyD');
  await page.keyboard.press('Digit3');
  await page.waitForTimeout(300);
  await page.mouse.up();
  const st = await page.evaluate(() => window.__SMASH_TV__.getState());
  const touchHidden = await page.evaluate(() => document.getElementById('touch-controls').classList.contains('hidden'));
  report.desktop = { consoleErrors, pageErrors, st, touchHidden };
  await ctx.close();
}

console.log(JSON.stringify(report, null, 2));
await browser.close();
server.close();
