// Plays the built app in a real browser, on a phone and on a desktop. Fails on any console error, page overflow or dead end.
// --dist=<folder> tests a build that already exists; --url=<address> tests a published site. With neither, it builds first.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
const opt = (n) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3); const live = opt('url'), dist = opt('dist');
const load = createRequire(import.meta.url);
let pw; try { pw = load('playwright'); } catch { pw = load(load.resolve('playwright', { paths: (process.env.NODE_PATH ?? '').split(':').concat(join(import.meta.dirname, '../../palavras-cruzadas/node_modules'), '/opt/node22/lib/node_modules').filter(Boolean) })); }
const SHOTS = process.env.SHOTS; if (SHOTS) mkdirSync(SHOTS, { recursive: true });
let server = null;
if (!live) { const { preview, build } = await import('vite'); if (!dist) await build({ logLevel: 'error' }); server = await preview({ preview: { port: 4317, strictPort: true }, ...(dist ? { build: { outDir: resolve(dist) } } : {}), logLevel: 'error' }); }
const browser = await pw.chromium.launch(); const bad = []; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad.push(what); };
const logs = {};
async function play(name, viewport, mobile) {
  const ctx = await browser.newContext({ viewport, isMobile: mobile, hasTouch: mobile }); const p = await ctx.newPage(); const errors = logs[name] = []; p.setDefaultTimeout(12000);
  p.on('pageerror', (e) => errors.push(String(e))); p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  const shot = (s) => SHOTS ? p.screenshot({ path: `${SHOTS}/${name}-${s}.png` }) : null;
  const fits = async (s) => { const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); check(over <= 0, `${name}: ${s} fits the width${over > 0 ? ` (${over}px over)` : ''}`); await shot(s); };
  const btn = (n) => p.getByRole('button', { name: n, exact: true }); const nav = (n) => p.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: n }).click(); const adv = async (n) => { await btn(n).click(); await p.getByText(/^Simulating/).first().waitFor({ state: 'detached', timeout: 120000 }); };
  const jump = async (n) => { await btn('Dynasty menu').click(); await adv(n); };
  await p.goto(live ?? 'http://localhost:4317'); await p.getByText('Empty slot 1').waitFor(); await fits('menu');
  await btn('New dynasty').first().click(); await p.getByPlaceholder('Search schools').fill('Boise'); await p.getByRole('button', { name: /Boise State/ }).click(); await p.getByPlaceholder('First name').fill('Jo'); await p.getByPlaceholder('Last name').fill('Rivers'); await fits('create');
  await btn('Start dynasty').click(); await p.getByText('Your program', { exact: true }).waitFor({ timeout: 60000 }); await fits('home-preseason');
  await nav('Recruit'); await p.getByRole('tab', { name: 'Find recruits' }).click(); await fits('find'); for (let i = 0; i < 3; i++) await p.getByRole('button', { name: /^Add .* to board$/ }).first().click();
  await p.getByRole('tab', { name: 'My board' }).click(); check(await p.getByRole('button', { name: /^Remove / }).count() === 3, `${name}: three recruits on the board`);
  await nav('Program'); await p.getByRole('tab', { name: 'Staff' }).click(); await p.getByRole('button', { name: /^Bronze/ }).first().click(); await fits('staff'); for (const t of ['Facilities', 'My coach', 'My school', 'Jobs', 'Blueprint']) { await p.getByRole('tab', { name: t }).click(); await fits(`program-${t}`); }
  await nav('Home'); const label = (await p.getByRole('banner').getByRole('button').nth(1).innerText()); await adv(label); 
  await nav('Recruit'); await p.getByRole('tab', { name: 'My board' }).click(); await p.locator('main li button').first().click(); await p.getByRole('button', { name: /Offer scholarship/ }).click(); await p.getByText('Scholarship offered').first().waitFor(); await fits('recruit'); await btn('Close').click();
  for (let i = 0; i < 2; i++) await adv(await p.getByRole('banner').getByRole('button').nth(1).innerText()); await nav('Home'); await fits('home-week');
  await p.locator('main').getByText('Last game').waitFor(); await p.locator('main section', { hasText: 'Last game' }).getByRole('button').first().click(); await fits('game'); await btn('Close').click();
  await nav('Team'); for (const t of await p.getByRole('tab').allInnerTexts()) { await p.getByRole('tab', { name: t, exact: true }).click(); await fits(`team-${t}`); }
  await p.getByRole('tab').first().click(); await p.locator('main table button, main li button').first().click(); await fits('player'); await btn('Close').click();
  await nav('Season'); for (const t of await p.getByRole('tab').allInnerTexts()) { await p.getByRole('tab', { name: t, exact: true }).click(); await fits(`season-${t}`); }
  const head = await p.getByRole('banner').innerText(); await btn('Dynasty menu').click(); await p.getByText('Saved in this browser').waitFor({ timeout: 15000 }); await p.reload(); await btn('Continue').click(); await p.getByText('Your program', { exact: true }).waitFor(); check((await p.getByRole('banner').innerText()).split('\n').slice(0, 2).join() === head.split('\n').slice(0, 2).join(), `${name}: a reload brings back the same week`);
  await nav('Recruit'); await p.getByText('Let my staff run recruiting').click(); await jump('Sim the regular season'); await fits('ccg'); await jump('Sim to season recap'); await fits('recap');
  await nav('Season'); await p.getByRole('tab', { name: /Playoff|Bracket/ }).click(); await fits('bracket'); await nav('Home');
  const fired = await p.getByText('You were let go').count(); if (fired) { await nav('Program'); await p.getByRole('tab', { name: 'Jobs' }).click(); await btn('Accept').first().click(); await btn('Yes, take it').click(); await nav('Home'); }
  for (const s of ['leaving', 'portal', 'portal2', 'portal3', 'portal4', 'signing', 'training', 'preseason2']) { await adv(await p.getByRole('banner').getByRole('button').nth(1).innerText()); await fits(s); }
  check(/Preseason/.test(await p.getByRole('banner').innerText()), `${name}: a full year ends in the next preseason`);
  check(errors.length === 0, `${name}: no console errors${errors.length ? `: ${errors.slice(0, 3).join(' | ')}` : ''}`); await ctx.close();
}
const r = await Promise.allSettled([play('phone', { width: 375, height: 760 }, true), play('desktop', { width: 1280, height: 860 }, false)]); r.forEach((x) => { if (x.status === 'rejected') check(false, String(x.reason).slice(0, 900)); }); for (const k in logs) if (logs[k].length) console.log(k, logs[k].slice(0, 3).join('\n'));
await browser.close(); await server?.close(); console.log(bad.length ? `\n${bad.length} failed` : '\nall good'); process.exit(bad.length ? 1 : 0);
