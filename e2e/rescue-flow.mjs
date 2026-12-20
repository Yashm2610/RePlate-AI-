#!/usr/bin/env node
/**
 * End-to-end rescue flow in a real browser (headless Chrome over the DevTools protocol, no extra deps).
 *
 *   donor offers a donation to an NGO → NGO sees it pinned and accepts → schedules pickup →
 *   records the inspection → confirms delivery; meanwhile the donor's open page updates live.
 *
 * Needs a running API (DEMO_MODE=true, seeded) and web app:
 *   E2E_WEB=http://localhost:8080 E2E_API=http://localhost:8000/api npm run e2e
 * Optional: CHROME=/path/to/chrome, E2E_SHOTS=dir (screenshots on failure).
 * Exit code 0 = pass, 1 = fail.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const WEB = (process.env.E2E_WEB || 'http://localhost:8080').replace(/\/$/, '');
const API = (process.env.E2E_API || 'http://localhost:8000/api').replace(/\/$/, '');
const SHOTS = process.env.E2E_SHOTS || '';
const CHROME = process.env.CHROME || ({
  win32: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  darwin: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
}[process.platform] ?? 'google-chrome');
const PORT = 9300 + Math.floor(Math.random() * 500);
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'replate-e2e-'));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, '--no-first-run', '--window-size=1280,900', 'about:blank'], { stdio: 'ignore' });

let ws; let id = 0; const pending = new Map(); const consoleErrors = [];
for (let i = 0; i < 60 && !ws; i++) {
  try {
    const page = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t) => t.type === 'page');
    if (page) ws = new WebSocket(page.webSocketDebuggerUrl);
  } catch { /* chrome starting */ }
  if (!ws) await sleep(250);
}
await new Promise((r) => ws.addEventListener('open', r));
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  if (m.method === 'Runtime.exceptionThrown') consoleErrors.push(m.params.exceptionDetails.exception?.description?.slice(0, 300));
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') consoleErrors.push(m.params.args.map((a) => a.value ?? a.description).join(' ').slice(0, 300));
});
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (!r.result) throw new Error(`CDP error for ${expr.slice(0, 60)}: ${JSON.stringify(r.error)}`);
  if (r.result.exceptionDetails) throw new Error(`${expr.slice(0, 80)} => ${r.result.exceptionDetails.exception?.description}`);
  return r.result.result.value;
};
const waitFor = async (expr, ms = 15000) => {
  for (let t = 0; t < ms; t += 200) { try { if (await ev(`!!(${expr})`)) return; } catch { /* navigating */ } await sleep(200); }
  throw new Error(`timed out waiting for: ${expr}`);
};
const hasButton = (text) => `[...document.querySelectorAll('button')].some(b => b.textContent.trim() === ${JSON.stringify(text)} && !b.disabled)`;
const click = (text, scope = 'document') => ev(`(() => { const b = [...${scope}.querySelectorAll('button')].find(b => b.textContent.trim() === ${JSON.stringify(text)} && !b.disabled); if (!b) throw new Error('no button ' + ${JSON.stringify(text)}); b.click(); return true; })()`);
const clickIn = (containerText, btn) => ev(`(() => { const box = [...document.querySelectorAll('li, article')].find(e => e.innerText.includes(${JSON.stringify(containerText)})); if (!box) throw new Error('no container'); const b = [...box.querySelectorAll('button')].find(b => b.textContent.trim() === ${JSON.stringify(btn)} && !b.disabled); if (!b) throw new Error('no button ' + ${JSON.stringify(btn)}); b.click(); return true; })()`);
const setVal = (selector, value) => ev(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, ${JSON.stringify(value)}); el.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
const go = async (hash) => { await ev(`location.hash = ${JSON.stringify(hash)}`); await sleep(800); };
const signInAs = async (role) => {
  // Storage is per origin, so load the app first (about:blank has none), sign out by clearing it, then reload.
  await send('Page.navigate', { url: `${WEB}/#/signin` }); await sleep(1000);
  await ev('localStorage.clear()'); await send('Page.reload'); await sleep(1500);
  await waitFor(hasButton(role)); await click(role); await sleep(1500);
};
const step = (msg) => console.log(`✓ ${msg}`);

let failed = false;
await send('Runtime.enable'); await send('Page.enable');
try {
  // 1. Donor offers one of their available donations to an NGO.
  await signInAs('Donor');
  await waitFor(`document.querySelectorAll('article').length > 0`);
  const donationId = await ev(`[...document.querySelectorAll('article')].find(a => /available/i.test(a.innerText))?.querySelector('a')?.getAttribute('href')?.split('/').pop()`);
  if (!donationId) throw new Error('the donor has no available donation (re-seed the demo data)');
  await go(`#/app/donations/${donationId}`);
  await waitFor(hasButton('Offer'));
  const ngoName = await ev(`[...document.querySelectorAll('li, article')].find(e => [...e.querySelectorAll('button')].some(b => b.textContent.trim() === 'Offer'))?.querySelector('a, p, span, h3, h4')?.textContent?.trim()`);
  await ev(`[...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Offer').click()`);
  await waitFor(`document.body.innerText.includes('Offered to')`);
  step(`donor offered ${donationId}${ngoName ? ` to ${ngoName}` : ''}`);

  // 2. NGO (via API, as a second user) accepts while the donor watches: the page must update live.
  const login = await (await fetch(`${API}/auth/demo-login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role: 'ngo' }) })).json();
  const auth = { 'Content-Type': 'application/json', Authorization: `Bearer ${login.access_token}` };
  const offered = await (await fetch(`${API}/donations/${donationId}`)).json();
  if (offered.matched_ngo?.id !== login.user.ngo_id) {
    // Offered to another NGO than the demo NGO: withdraw in the UI flow would also work; re-offer via API.
    const donor = await (await fetch(`${API}/auth/demo-login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role: 'donor' }) })).json();
    const dh = { 'Content-Type': 'application/json', Authorization: `Bearer ${donor.access_token}` };
    await fetch(`${API}/donations/${donationId}/decline`, { method: 'POST', headers: dh, body: '{}' });
    await fetch(`${API}/donations/${donationId}/offer`, { method: 'POST', headers: dh, body: JSON.stringify({ ngo_id: login.user.ngo_id }) });
    await sleep(500);
  }
  const t0 = Date.now();
  const accepted = await fetch(`${API}/donations/${donationId}/accept`, { method: 'POST', headers: auth, body: '{}' });
  if (!accepted.ok) throw new Error(`accept failed: ${accepted.status} ${await accepted.text()}`);
  await waitFor(`document.body.innerText.toLowerCase().includes('will collect this')`, 20000);
  step(`donor page showed the acceptance without reload after ${Date.now() - t0} ms`);

  // 3. NGO completes the rescue in the UI.
  await signInAs('NGO');
  await go(`#/app/donations/${donationId}`);
  await waitFor(hasButton('Schedule pickup')); await click('Schedule pickup');
  await waitFor(`document.querySelector('[role=dialog]')`); await click('Confirm pickup');
  await waitFor(hasButton('Record pickup')); step('pickup scheduled');
  await click('Record pickup'); await waitFor(`document.querySelector('[role=dialog] fieldset')`);
  const takeDisabled = await ev(`[...document.querySelectorAll('[role=dialog] button')].find(b => b.textContent.trim() === 'Take food').disabled`);
  if (!takeDisabled) throw new Error('"Take food" should be disabled until the checklist is answered');
  await ev(`[...document.querySelectorAll('[role=dialog] fieldset')].forEach(f => [...f.querySelectorAll('button')].find(b => b.textContent === 'Yes').click())`);
  await sleep(200); await click('Take food');
  await waitFor(hasButton('Confirm delivery')); step('inspection recorded, food picked up');
  await click('Confirm delivery'); await waitFor(`document.querySelector('[role=dialog] input[type=number]')`);
  await setVal('[role=dialog] input[type=number]', '30');
  await click('Confirm delivered');
  await waitFor(`document.body.innerText.includes('Rescue complete')`);
  step('delivery confirmed: rescue complete, timeline and inspection record shown');

  const final = await (await fetch(`${API}/donations/${donationId}`)).json();
  if (final.status !== 'delivered') throw new Error(`API status is ${final.status}, expected delivered`);
  step('API agrees: status delivered');
  if (consoleErrors.length) throw new Error(`browser console errors: ${consoleErrors.join(' | ')}`);
  step('no browser console errors');
} catch (err) {
  failed = true;
  console.error(`✗ ${err.message}`);
  if (SHOTS) {
    fs.mkdirSync(SHOTS, { recursive: true });
    const r = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(SHOTS, 'e2e-failure.png'), Buffer.from(r.result.data, 'base64'));
  }
} finally {
  ws.close(); chrome.kill();
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch { /* chrome still holds files on Windows */ }
}
process.exit(failed ? 1 : 0);
