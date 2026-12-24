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
  } else {
    res.writeHead(404);
    res.end('Not found');
  }
});

await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;
const url = `http://127.0.0.1:${port}/`;

const browser = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: true,
  args: [
    '--no-sandbox',
    '--disable-setuid-sandbox',
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-webgl',
    '--ignore-gpu-blocklist'
  ]
});

const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const consoleErrors = [];
const pageErrors = [];
page.on('console', (msg) => {
  if (msg.type() === 'error') consoleErrors.push(msg.text());
});
page.on('pageerror', (err) => pageErrors.push(err.message));

await page.goto(url, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('#btn-start');
await page.click('#btn-start');

// Let wave 1 spawn a dense horde in Central Coliseum
await page.waitForTimeout(2200);

// Shot 1: Active Plasma Minigun combat + Cyan Dash trail + Horde (Image 1 comparison!)
await page.evaluate(() => window.__SMASH_TV__.boostDemoAction());
await page.mouse.move(920, 310);
await page.mouse.down();
await page.keyboard.down('KeyD');
await page.keyboard.down('KeyW');
await page.waitForTimeout(220);
await page.keyboard.press('Space'); // Trigger cyan dash trail!
await page.waitForTimeout(110);
await page.screenshot({ path: path.join(verifyDir, 'verify-01-arena-combat.png') });
const state1 = await page.evaluate(() => window.__SMASH_TV__.getState());
await page.keyboard.up('KeyD');
await page.keyboard.up('KeyW');

// Shot 2: Weapon chaos (switch to Homing Missiles -> Rail Laser -> Sawblade + explosions!)
await page.keyboard.press('Digit4'); // Homing Missiles
await page.mouse.move(860, 290);
await page.waitForTimeout(550);
await page.keyboard.press('Digit3'); // Rail Laser
await page.mouse.move(400, 330);
await page.waitForTimeout(120);
await page.keyboard.press('Digit5'); // Ricochet Sawblade
await page.mouse.move(820, 420);
await page.waitForTimeout(260);
await page.keyboard.press('Digit3'); // Fire piercing Rail Laser right before capture!
await page.waitForTimeout(60);
await page.screenshot({ path: path.join(verifyDir, 'verify-02-weapon-chaos.png') });
const state2 = await page.evaluate(() => window.__SMASH_TV__.getState());

// Shot 3: Grand Boss Stage (Mutoid Overlord MK-IV + Segmented Boss HP Bar + 7-room Minimap)
await page.evaluate(() => {
  window.__SMASH_TV__.jumpToRoom('boss_stage');
  window.__SMASH_TV__.selectWeapon(0); // Plasma Minigun
});
await page.mouse.move(640, 230); // Aim at giant Boss!
await page.keyboard.down('KeyA');
await page.waitForTimeout(1400);
await page.keyboard.press('Space');
await page.waitForTimeout(120);
await page.screenshot({ path: path.join(verifyDir, 'verify-03-big-map-or-boss.png') });
const state3 = await page.evaluate(() => window.__SMASH_TV__.getState());

await page.mouse.up();
await page.keyboard.up('KeyA');

console.log(JSON.stringify({
  consoleErrors,
  pageErrors,
  state1,
  state2,
  state3
}, null, 2));

await browser.close();
server.close();
if (consoleErrors.length > 0 || pageErrors.length > 0) {
  process.exit(1);
}
