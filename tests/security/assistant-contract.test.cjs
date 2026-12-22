'use strict';

// Holds the storefront half of the assistant to the service half, and the
// theme to its promise: off by default, one allowed host, nothing stored.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { ENDPOINT, renderLayout } = require('../assistant/support/storefront.cjs');

const read = (file) => fs.readFileSync(path.join(__dirname, '../..', file), 'utf8');
const service = JSON.parse(read('services/assistant/config/assistant.config.json'));
const wrangler = JSON.parse(read('services/assistant/wrangler.jsonc').replace(/^\s*\/\/.*$/gm, ''));
const render = (endpoint, enabled = true, locale = 'en') => renderLayout({ locale, settings: { assistant_enabled: enabled, assistant_endpoint: endpoint } });
const policy = (html) => /http-equiv="Content-Security-Policy" content="([^"]*)"/.exec(html)[1];
const decode = (value) => value.replace(/&quot;|&#34;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const widgetConfig = (html) => JSON.parse(decode(/<kg-assistant[^>]*data-config="([^"]*)"/.exec(html)[1]));

test('the panel sends only what the service accepts', () => {
  const config = widgetConfig(render(ENDPOINT));
  assert.equal(config.endpoint, `${ENDPOINT}/v1/chat`);
  assert.equal(config.maxMessageChars, service.limits.maxMessageChars);
  assert.equal(config.maxReplyChars, service.limits.maxReplyChars);
  assert.equal(config.maxMessages, service.limits.maxMessages);
  assert.equal(config.maxRequestBytes, service.limits.maxBodyBytes);
  assert.ok(config.timeoutMs > service.limits.totalTimeoutMs, 'the service must give up first, so its reason is shown');
  const pages = JSON.parse(read('content/storefront-pages.json')).pages.map((page) => page.handle);
  assert.deepEqual(Object.keys(config.pages).sort(), pages.sort());
});

test('the assistant is off until a merchant turns it on', () => {
  const group = JSON.parse(read('config/settings_schema.json')).find((item) => item.name === 'Assistant');
  assert.equal(group.settings.find((item) => item.id === 'assistant_enabled').default, false);
  assert.equal(/assistant_/.test(read('config/settings_data.json')), false);
  const off = render(ENDPOINT, false);
  assert.equal(/kg-assistant|assistant\.(?:js|css)|assistant\.example/.test(off), false);
  assert.equal(policy(off), policy(render('')));
});

test('the page policy gains exactly one connect host and no address can add more', () => {
  const base = policy(render(''));
  assert.equal(policy(render(ENDPOINT)), base.replace(/(connect-src[^;]*);/, `$1 ${ENDPOINT};`));
  const directives = base.split(';').length;
  for (const hostile of ['https://a.example;script-src *', 'https://a.example" onload="x', 'https://a.example * https://b.example', "https://a.example 'unsafe-eval'"]) {
    const changed = policy(render(hostile));
    assert.equal(changed.split(';').length, directives, hostile);
    const added = /connect-src([^;]*);/.exec(changed)[1].trim().split(/\s+/).slice(/connect-src([^;]*);/.exec(base)[1].trim().split(/\s+/).length);
    assert.equal(added.length, 1, hostile);
    assert.equal(added[0].includes('*') && added[0] === '*', false, hostile);
  }
  for (const refused of ['http://a.example', 'javascript:alert(1)', '//a.example', 'https://nodot', '']) {
    assert.equal(policy(render(refused)), base, refused);
    assert.equal(render(refused).includes('<kg-assistant'), false, refused);
  }
});

test('the panel text exists in both languages', () => {
  for (const locale of ['en', 'ar']) {
    const html = render(ENDPOINT, true, locale);
    assert.equal(/translation missing: assistant/.test(html), false, locale);
    assert.ok(widgetConfig(html).messages.tooLong.includes('{limit}'), locale);
  }
});

test('the panel stores nothing and never builds markup from a reply', () => {
  const source = read('assets/assistant.js');
  assert.equal(/localStorage|sessionStorage|indexedDB|document\.cookie|innerHTML|outerHTML|insertAdjacentHTML|\beval\(/.test(source), false);
  assert.match(source, /credentials: 'omit'/);
});

test('the service configuration names no secret and stays out of theme uploads', () => {
  assert.equal(Object.keys(wrangler.vars).some((name) => /KEY|TOKEN|SECRET|PASSWORD/i.test(name)), false);
  assert.equal(wrangler.vars.ENVIRONMENT, 'production');
  assert.equal(wrangler.observability.logs.invocation_logs, false, 'request details such as addresses must not be logged');
  assert.ok(read('.shopifyignore').split(/\r?\n/).includes('services/**'));
});

test('a billed evaluation cannot start by accident', () => {
  const { spawnSync } = require('node:child_process');
  const env = { ...process.env };
  delete env.ANTHROPIC_API_KEY;
  const result = spawnSync(process.execPath, ['eval/run.mjs'], { cwd: path.join(__dirname, '../../services/assistant'), env, encoding: 'utf8', timeout: 20_000 });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /billed by the provider/);
});
