'use strict';

// One bounded, read-only observation per indicator. No cookies, no passwords,
// no cart writes, no retries. A 200 answer is not enough: the content decides.
// Usage: node scripts/availability/probe.cjs [--record] [--watch]
// --watch checks only the indicators listed under "watch" in config.json.
// Exit code 1 when any indicator is not good, so a scheduler can raise an alert.

const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const loadConfig = () => JSON.parse(fs.readFileSync(path.join(__dirname, 'config.json'), 'utf8'));

function categoryOfError(error) {
  const code = String(error?.cause?.code || error?.code || '');
  if (error?.name === 'TimeoutError') return 'timeout';
  if (/ENOTFOUND|EAI_AGAIN/.test(code)) return 'dns';
  if (/CERT|SSL|TLS|SELF_SIGNED/.test(code)) return 'tls';
  return 'connection';
}

/** Names what a response really is. @param {{ status: number, url: string, type: string, text: string }} seen */
function classify({ status, url, type, text }) {
  if (status === 429) return 'throttled';
  if (/cf-challenge|challenge-platform|cf-mitigated|g-recaptcha|h-captcha/i.test(text) && !/shopify-section-grove-header/.test(text)) return 'challenge';
  if (status >= 500) return 'server_error';
  if (status >= 400) return 'client_error';
  if (/\/password\/?$/.test(new URL(url).pathname)) return /type="password"/i.test(text) ? 'password_gate' : 'unexpected_content';
  if (/\b(?:json|javascript)\b/.test(type)) {
    try {
      const cart = JSON.parse(text);
      return Array.isArray(cart.items) && Number.isSafeInteger(cart.item_count) ? 'cart_json' : 'unexpected_content';
    } catch {
      return 'unexpected_content';
    }
  }
  return /id="shopify-section-grove-header"/.test(text) && /<main id="main"/.test(text) ? 'store_content' : 'unexpected_content';
}

async function readBounded(response, limit) {
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body ?? []) {
    size += chunk.byteLength;
    if (size > limit) throw Object.assign(new Error('too large'), { code: 'TOO_LARGE' });
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

async function observe(name, config, fetcher = fetch) {
  const indicator = config.indicators[name];
  const target = new URL(indicator.path, config.origin);
  const started = performance.now();
  let category;
  try {
    const response = await fetcher(target.href, { redirect: 'follow', signal: AbortSignal.timeout(config.timeoutMs), headers: { accept: 'text/html,application/json' } });
    const finalUrl = response.url || target.href;
    category = new URL(finalUrl).origin === target.origin
      ? classify({ status: response.status, url: finalUrl, type: response.headers.get('content-type') || '', text: await readBounded(response, config.maxResponseBytes) })
      : 'wrong_host';
  } catch (error) {
    category = categoryOfError(error);
  }
  return { at: new Date().toISOString(), indicator: name, good: category === indicator.accept, category, ms: Math.round(performance.now() - started) };
}

async function main(args) {
  if (args.some((value) => !['--record', '--watch'].includes(value))) throw new TypeError('Only --record and --watch are accepted. The target is fixed in config.json.');
  const config = loadConfig();
  const results = [];
  for (const name of args.includes('--watch') ? config.watch.indicators : Object.keys(config.indicators)) results.push(await observe(name, config));
  for (const result of results) console.log(JSON.stringify(result));
  if (args.includes('--record')) {
    const folder = path.join(root, config.dataFolder);
    fs.mkdirSync(folder, { recursive: true });
    fs.appendFileSync(path.join(folder, `${results[0].at.slice(0, 7)}.ndjson`), results.map((result) => `${JSON.stringify(result)}\n`).join(''));
  }
  if (results.some((result) => !result.good)) process.exitCode = 1;
}

if (require.main === module) main(process.argv.slice(2)).catch((error) => { console.error(error.message); process.exitCode = 2; });
module.exports = { classify, loadConfig, observe };
