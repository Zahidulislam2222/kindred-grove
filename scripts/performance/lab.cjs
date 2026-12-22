'use strict';

// Loopback-only lab comparison of the home page. It renders the theme's real
// layout, home section and assets, and never contacts a store.
// Usage: node scripts/performance/lab.cjs <phone|desktop> <variant> [chrome path]
// Variants: "shipped" is the source as it stands, "whole-file" loads the film the
// old way (complete download first), "none" loads no film. BEFORE_ASSETS may name
// a folder whose files replace same-named assets, to compare earlier media.

const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const zlib = require('node:zlib');
const { chromium } = require('@playwright/test');
const { renderLayout } = require('../../tests/assistant/support/storefront.cjs');
const settings = require('./profiles.json');

const assets = path.resolve(__dirname, '../../assets');
const before = process.env.BEFORE_ASSETS;
const LOAD_CALL = 'this.startVideo();\n';
const VARIANTS = {
  shipped: (source) => source,
  'whole-file': (source) => source.replace(LOAD_CALL, 'this.loadVideo();\n'),
  none: (source) => source.replace(LOAD_CALL, '{}\n'),
};
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.mp4': 'video/mp4', '.woff2': 'font/woff2' };
const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

function serve(variant) {
  const html = zlib.gzipSync(renderLayout({ home: true }));
  const server = http.createServer((request, response) => {
    const { pathname } = new URL(request.url, 'http://127.0.0.1');
    if (pathname === '/') return response.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'content-encoding': 'gzip' }).end(html);
    const earlier = before && path.join(before, path.basename(pathname));
    const file = earlier && fs.existsSync(earlier) ? earlier : path.join(assets, path.basename(pathname));
    if (!pathname.startsWith('/assets/') || !fs.existsSync(file)) return response.writeHead(404).end();
    const type = TYPES[path.extname(file)] || 'application/octet-stream';
    if (/\.(?:js|css)$/.test(file)) {
      let text = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
      if (pathname.endsWith('/grove.js')) {
        const changed = VARIANTS[variant](text);
        if (variant !== 'shipped' && changed === text) throw new Error('The film loading call was not found in grove.js.');
        text = changed;
      }
      return response.writeHead(200, { 'content-type': type, 'content-encoding': 'gzip' }).end(zlib.gzipSync(text));
    }
    const body = fs.readFileSync(file);
    const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.range || '');
    if (!range) return response.writeHead(200, { 'content-type': type, 'accept-ranges': 'bytes', 'content-length': body.length }).end(body);
    const start = Number(range[1]);
    const end = range[2] ? Math.min(Number(range[2]), body.length - 1) : body.length - 1;
    return response.writeHead(206, { 'content-type': type, 'accept-ranges': 'bytes', 'content-range': `bytes ${start}-${end}/${body.length}`, 'content-length': end - start + 1 }).end(body.subarray(start, end + 1));
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

async function measure(browser, url, profile) {
  const context = await browser.newContext({ viewport: { width: profile.width, height: profile.height }, deviceScaleFactor: profile.scale, isMobile: profile.mobile, hasTouch: profile.mobile });
  try {
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: profile.latencyMs, downloadThroughput: profile.downKbps * 128, uploadThroughput: profile.upKbps * 128 });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: profile.cpuSlowdown });
    const kinds = new Map();
    const bytes = {};
    cdp.on('Network.responseReceived', ({ requestId, type, response }) => kinds.set(requestId, /\.mp4/.test(response.url) ? 'film' : type.toLowerCase()));
    cdp.on('Network.dataReceived', ({ requestId, encodedDataLength }) => { const kind = kinds.get(requestId) || 'other'; bytes[kind] = (bytes[kind] || 0) + encodedDataLength; });
    await page.addInitScript(() => {
      const lab = { lcp: 0, lcpElement: '', cls: 0, blocking: 0, frame: 0 };
      window.lab = lab;
      new PerformanceObserver((list) => { for (const entry of list.getEntries()) { lab.lcp = entry.startTime; lab.lcpElement = entry.element?.currentSrc?.split('/').pop() || entry.element?.className || entry.element?.tagName || ''; } }).observe({ type: 'largest-contentful-paint', buffered: true });
      new PerformanceObserver((list) => { for (const entry of list.getEntries()) if (!entry.hadRecentInput) lab.cls += entry.value; }).observe({ type: 'layout-shift', buffered: true });
      new PerformanceObserver((list) => { for (const entry of list.getEntries()) lab.blocking += Math.max(0, entry.duration - 50); }).observe({ type: 'longtask', buffered: true });
      new MutationObserver(() => { if (!lab.frame && document.querySelector('grove-journey.has-frame')) lab.frame = performance.now(); }).observe(document, { subtree: true, attributes: true, attributeFilter: ['class'] });
    });
    await page.goto(url, { waitUntil: 'load' });
    await page.waitForTimeout(settings.settleMs);
    const lab = await page.evaluate(() => ({ ...window.lab, fcp: performance.getEntriesByName('first-contentful-paint')[0]?.startTime || 0 }));
    let frameMs = lab.frame;
    const film = Boolean(frameMs) || await page.waitForFunction(() => window.lab.frame, null, { timeout: settings.filmTimeoutMs }).then(() => true, () => false);
    if (film) frameMs = await page.evaluate(() => window.lab.frame);
    // How far the picture trails the scroll position while a visitor scrolls the film.
    const lag = film ? await page.evaluate(async ({ steps, stepMs }) => {
      const journey = document.querySelector('grove-journey');
      const lags = [];
      const distance = journey.offsetHeight - innerHeight;
      for (let step = 1; step <= steps; step += 1) {
        scrollTo(0, (distance * step) / steps);
        await new Promise((resolve) => setTimeout(resolve, stepMs));
        lags.push(journey.video.seeking ? Infinity : Math.abs(journey.video.currentTime - journey.targetTime));
      }
      const late = lags.filter((value) => value > 0.1).length;
      const from = performance.now();
      while ((journey.video.seeking || Math.abs(journey.video.currentTime - journey.targetTime) > 0.1) && performance.now() - from < 10000) await new Promise((resolve) => setTimeout(resolve, 20));
      return { late, settleMs: performance.now() - from };
    }, { steps: settings.scrollSteps, stepMs: settings.scrollStepMs }) : null;
    return { fcp: lab.fcp, lcp: lab.lcp, lcpElement: lab.lcpElement, cls: lab.cls, blocking: lab.blocking, frameMs: film ? frameMs : null, late: lag?.late ?? null, settleMs: lag?.settleMs ?? null, bytes };
  } finally {
    await context.close();
  }
}

async function main([profileName, variant, executablePath]) {
  const profile = settings.profiles[profileName];
  if (!profile || !VARIANTS[variant]) throw new Error('Usage: lab.cjs <phone|desktop> <shipped|whole-file|none> [chrome path]');
  const server = await serve(variant);
  const browser = await chromium.launch({ executablePath });
  try {
    const runs = [];
    for (let run = 0; run < settings.runs; run += 1) runs.push(await measure(browser, `http://127.0.0.1:${server.address().port}/`, profile));
    const pick = (key) => { const values = runs.map((run) => run[key]).filter((value) => value !== null); return values.length ? { median: Number(median(values).toFixed(key === 'cls' ? 4 : 0)), low: Number(Math.min(...values).toFixed(key === 'cls' ? 4 : 0)), high: Number(Math.max(...values).toFixed(key === 'cls' ? 4 : 0)) } : null; };
    const kb = {};
    for (const kind of new Set(runs.flatMap((run) => Object.keys(run.bytes)))) kb[kind] = Math.round(median(runs.map((run) => run.bytes[kind] || 0)) / 1024);
    console.log(JSON.stringify({ label: 'LOCAL_LAB_NOT_SHOPIFY', profile: profileName, variant, runs: runs.length, browser: browser.version(), fcpMs: pick('fcp'), lcpMs: pick('lcp'), lcpElement: runs[0].lcpElement, cls: pick('cls'), blockingMs: pick('blocking'), filmFirstFrameMs: pick('frameMs'), filmLateSteps: pick('late'), filmSettleMs: pick('settleMs'), transferKb: kb }));
  } finally {
    await browser.close();
    server.closeAllConnections();
    server.close();
  }
}

main(process.argv.slice(2)).catch((error) => { console.error(error.message); process.exitCode = 1; });
