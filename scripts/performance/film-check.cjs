'use strict';

// Behaviour check for the journey film on loopback: streaming, a server that
// cannot seek, a missing file, reduced motion, and removal from the page.
// Usage: node scripts/performance/film-check.cjs <chrome path with H.264>

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('@playwright/test');
const { renderLayout } = require('../../tests/assistant/support/storefront.cjs');

const assets = path.resolve(__dirname, '../../assets');
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.mp4': 'video/mp4' };
let mode = 'range';
let film = [];
let holdPoster = false;
let heldPosters = [];

const server = http.createServer((request, response) => {
  const { pathname } = new URL(request.url, 'http://127.0.0.1');
  if (pathname === '/') return response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(renderLayout({ home: true }));
  const file = path.join(assets, path.basename(pathname));
  if (!fs.existsSync(file)) return response.writeHead(404).end();
  const body = fs.readFileSync(file);
  const type = TYPES[path.extname(file)] || 'application/octet-stream';
  if (holdPoster && file.endsWith('.webp')) { heldPosters.push(() => response.writeHead(200, { 'content-type': type }).end(body)); return undefined; }
  if (!file.endsWith('.mp4')) return response.writeHead(200, { 'content-type': type }).end(body);
  film.push(request.headers.range || 'whole');
  if (mode === 'missing') return response.writeHead(404).end();
  const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.range || '');
  if (mode === 'no-range' || !range) return response.writeHead(200, { 'content-type': type, 'accept-ranges': 'none', 'content-length': body.length }).end(body);
  const end = range[2] ? Number(range[2]) : body.length - 1;
  return response.writeHead(206, { 'content-type': type, 'accept-ranges': 'bytes', 'content-range': `bytes ${range[1]}-${end}/${body.length}`, 'content-length': end - range[1] + 1 }).end(body.subarray(Number(range[1]), end + 1));
});

const state = (page) => page.evaluate(() => {
  const journey = document.querySelector('grove-journey');
  const video = document.querySelector('.grove-journey__video');
  return { frame: journey.classList.contains('has-frame'), enhanced: journey.classList.contains('is-enhanced'), src: (video.getAttribute('src') || '').split(':')[0].slice(0, 7), time: video.currentTime, chapter: journey.dataset.activeChapter };
});

(async () => {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ executablePath: process.argv[2] });
  const open = async (next, options = {}) => {
    mode = next;
    film = [];
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, ...options });
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    return page;
  };
  const scrub = async (page) => {
    await page.waitForFunction(() => document.querySelector('grove-journey.has-frame'), null, { timeout: 15000 });
    await page.evaluate(() => { const journey = document.querySelector('grove-journey'); scrollTo({ top: journey.offsetHeight - innerHeight + journey.offsetTop, behavior: 'instant' }); });
    await page.waitForFunction(() => document.querySelector('grove-journey').dataset.activeChapter === '2' && document.querySelector('.grove-journey__video').currentTime > 9, null, { timeout: 10000 });
    return state(page);
  };
  try {
    let page = await open('range');
    let seen = await scrub(page);
    assert.ok(seen.src !== 'blob' && film.every((entry) => entry !== 'whole'), 'streams from the server');
    console.log('ok streaming plays and follows the scroll position', film.length, 'requests');
    await page.evaluate(() => { const journey = document.querySelector('grove-journey'); window.kept = journey; journey.remove(); });
    assert.equal(await page.evaluate(() => window.kept.querySelector('video').hasAttribute('src')), false);
    console.log('ok removal releases the film');
    await page.close();

    page = await open('no-range');
    seen = await scrub(page);
    assert.equal(seen.src, 'blob');
    console.log('ok a server without seeking falls back to the whole file', film);
    await page.close();

    page = await open('missing');
    await page.waitForFunction(() => !document.querySelector('grove-journey').classList.contains('is-enhanced'), null, { timeout: 10000 });
    seen = await state(page);
    assert.deepEqual([seen.frame, seen.chapter], [false, '0']);
    assert.ok(film.length <= 3, `no endless retry: ${film.length}`);
    assert.equal(await page.locator('.grove-journey__poster img').isVisible(), true);
    console.log('ok a missing film leaves the poster and the shop', film.length, 'requests');
    await page.close();

    holdPoster = true;
    mode = 'range';
    film = [];
    page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    await page.goto(`http://127.0.0.1:${server.address().port}/`, { waitUntil: 'commit' });
    await page.waitForFunction(() => document.querySelector('grove-journey')?.loading === true, null, { timeout: 10000 });
    await page.evaluate(() => { const journey = document.querySelector('grove-journey'); const parent = journey.parentElement; journey.remove(); parent.append(journey); });
    holdPoster = false;
    for (const release of heldPosters) release();
    await page.waitForFunction(() => document.querySelector('grove-journey.has-frame'), null, { timeout: 10000 });
    console.log('ok moving the section while its picture loads still plays the film');
    await page.close();

    page = await open('range', { reducedMotion: 'reduce' });
    await page.waitForTimeout(1200);
    assert.equal(film.length, 0);
    console.log('ok reduced motion requests no film');
  } finally {
    await browser.close();
    server.closeAllConnections();
    server.close();
  }
})().catch((error) => { console.error(error.message); process.exitCode = 1; });
