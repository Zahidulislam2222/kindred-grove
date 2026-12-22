'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { classify, loadConfig, observe } = require('../../scripts/availability/probe.cjs');
const { reportAssistant, reportAvailability } = require('../../scripts/availability/report.cjs');
const { renderLayout } = require('../assistant/support/storefront.cjs');

const config = loadConfig();
const NOW = Date.parse('2026-12-22T12:00:00Z');
const SLOT = config.intervalMinutes * 60_000;
const SLOTS = (config.windowDays * 24 * 60) / config.intervalMinutes;
/** A full window of browsing results; `bad` and `missing` decide per slot, 0 = newest. */
const series = ({ bad = () => false, missing = () => false } = {}) => Array.from({ length: SLOTS }, (_, index) => index).filter((index) => !missing(index))
  .map((index) => ({ at: new Date(NOW - index * SLOT - 1000).toISOString(), indicator: 'browsing', good: !bad(index), category: bad(index) ? 'server_error' : 'store_content' }));
const browsing = (list) => reportAvailability(list, config, NOW).indicators.find((item) => item.indicator === 'browsing');

test('a password, challenge, error or empty page is never a good shopping observation', () => {
  const page = (text, extra = {}) => classify({ status: 200, url: 'https://shop.example/', type: 'text/html', text, ...extra });
  assert.equal(page(renderLayout({ home: true })), 'store_content', 'the real theme is recognised');
  assert.equal(page('<input type="password">', { url: 'https://shop.example/password' }), 'password_gate');
  assert.equal(page('<html><script src="/cdn-cgi/challenge-platform/x"></script></html>'), 'challenge');
  assert.equal(page('<html></html>'), 'unexpected_content');
  assert.equal(page('oops', { status: 503 }), 'server_error');
  assert.equal(page('gone', { status: 404 }), 'client_error');
  assert.equal(page('slow down', { status: 429 }), 'throttled');
  assert.equal(page('{"items":[],"item_count":0}', { type: 'text/javascript' }), 'cart_json');
  assert.equal(page('{"status":"error"}', { type: 'application/json' }), 'unexpected_content');
});

test('the probe sends one plain read and names each failure', async () => {
  const calls = [];
  const answer = (value) => async (url, options) => { calls.push([url, options]); if (value instanceof Error) throw value; return value; };
  const reply = (body, url = `${config.origin}/`) => Object.defineProperty(new Response(body, { headers: { 'content-type': 'text/html' } }), 'url', { value: url });
  assert.equal((await observe('browsing', config, answer(reply(renderLayout({ home: true }))))).good, true);
  const gate = await observe('browsing', config, answer(reply('<input type="password">', `${config.origin}/password`)));
  assert.deepEqual([gate.good, gate.category], [false, 'password_gate']);
  assert.equal((await observe('entry', config, answer(reply('<input type="password">', `${config.origin}/password`)))).good, true);
  assert.equal((await observe('browsing', config, answer(reply('x', 'https://other.example/')))).category, 'wrong_host');
  assert.equal((await observe('browsing', config, answer(Object.assign(new Error('x'), { name: 'TimeoutError' })))).category, 'timeout');
  assert.equal((await observe('browsing', config, answer(Object.assign(new Error('x'), { cause: { code: 'ENOTFOUND' } })))).category, 'dns');
  assert.equal((await observe('browsing', config, answer(Object.assign(new Error('x'), { cause: { code: 'CERT_HAS_EXPIRED' } })))).category, 'tls');
  assert.deepEqual(Object.keys(gate), ['at', 'indicator', 'good', 'category', 'ms'], 'nothing else is recorded');
  for (const [, options] of calls) assert.equal(options.method ?? 'GET', 'GET');
});

test('99% over 30 days allows 432 minutes', () => {
  assert.equal(reportAvailability([], config, NOW).allowedUnavailableMinutes, 432);
});

test('no data is unknown, never green', () => {
  const none = browsing([]);
  assert.deepEqual([none.state, none.observedRatio, none.missing, none.budgetSpent], ['unknown', null, SLOTS, null]);
  const half = browsing(series({ missing: (index) => index % 2 === 0 }));
  assert.deepEqual([half.state, half.observedRatio, half.coverage], ['unknown', 1, 0.5]);
});

test('a full good window meets the target and a bad one misses it', () => {
  assert.deepEqual([browsing(series()).state, browsing(series()).budgetSpent, browsing(series()).response], ['met', 0, null]);
  const edge = browsing(series({ bad: (index) => index >= 1000 && index < 1028 }));
  assert.deepEqual([edge.state, edge.budgetSpent], ['met', round4(28 / (SLOTS * 0.01))]);
  assert.match(edge.response, /^Stop risky releases|^Review recent/);
  const missed = browsing(series({ bad: (index) => index % 50 === 0 }));
  assert.equal(missed.state, 'missed');
  assert.match(missed.response, /^Stop risky releases/);
  assert.deepEqual(missed.failures, { server_error: Math.ceil(SLOTS / 50) });
});
const round4 = (value) => Number(value.toFixed(4));

test('alerts need both windows and enough observations', () => {
  assert.deepEqual(browsing(series({ bad: (index) => index < 8 })).alerts.map((item) => item.alert), ['fast_burn']);
  assert.deepEqual(browsing(series({ bad: (index) => index < 1 })).alerts, [], 'one failure does not page anyone');
  assert.deepEqual(browsing(series({ bad: (index) => index >= 30 && index < 60 })).alerts, [], 'an old, ended failure does not page anyone');
  assert.deepEqual(browsing(series({ bad: (index) => index < 8, missing: (index) => index > 1 })).alerts, [], 'too few observations');
});

test('repeated checks in one slot cannot hide a failure or a gap', () => {
  const failing = series({ bad: (index) => index === 5 });
  const hidden = [...failing, ...Array.from({ length: 50 }, (_, index) => ({ at: new Date(NOW - 5 * SLOT - 2000 - index).toISOString(), indicator: 'browsing', good: true, category: 'store_content' }))];
  assert.deepEqual(browsing(hidden).failures, { server_error: 1 });
  assert.equal(browsing(hidden).observations, SLOTS);
});

test('assistant figures come from log numbers and stay unknown without questions', () => {
  const entry = (outcome, extra = {}) => ({ event: 'chat', outcome, steps: 2, toolErrors: 0, firstTextMs: 1200, microUsd: 10_000, flags: [], ...extra });
  assert.equal(reportAssistant([], config).state, 'unknown');
  const refused = (reason) => ({ event: 'chat', outcome: 'unavailable', reason });
  const enough = config.assistant.minimumQuestions;
  assert.equal(reportAssistant(Array(enough - 1).fill(entry('answered')), config).state, 'unknown', 'too few to judge');
  const good = reportAssistant([...Array(enough).fill(entry('answered')), entry('cancelled'), { event: 'chat', outcome: 'visitor_limit', reason: 'visitor_limit' }, refused('switched_off')], config);
  assert.deepEqual([good.state, good.questions, good.visitorLimited, good.costUsd], ['met', enough, 1, enough / 100]);
  const closed = reportAssistant([entry('answered'), ...Array(2000).fill(refused('daily_budget'))], config);
  assert.deepEqual([closed.state, closed.breaches, closed.turnedAway], ['missed', ['answeredShare'], { daily_budget: 2000 }]);
  const answers = Array(60).fill(entry('answered'));
  assert.equal(reportAssistant([...answers, ...Array(2000).fill({ event: 'config', outcome: 'invalid' })], config).state, 'missed');
  assert.equal(reportAssistant([...answers, ...Array(2000).fill({ event: 'chat', outcome: 'origin_refused' })], config).state, 'unknown');
  const poor = reportAssistant([...Array(enough).fill(entry('answered', { firstTextMs: 9000, flags: ['amount_removed'] })), ...Array(enough).fill(entry('timeout', { firstTextMs: null, toolErrors: 1 }))], config);
  assert.deepEqual(poor.breaches, ['answeredShare', 'p95FirstTextMs', 'lookupErrorShare', 'filteredReplyShare']);
});

test('the scheduled check watches only what a locked store can pass, and cannot write', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const { watch, indicators } = loadConfig();
  assert.deepEqual(watch.indicators, ['entry']);
  assert.ok(watch.indicators.every((name) => indicators[name]));
  const workflow = fs.readFileSync(path.join(__dirname, '../../.github/workflows/availability.yml'), 'utf8');
  assert.match(workflow, /schedule:\s+- cron:/);
  assert.match(workflow, /permissions:\s+contents: read\s/);
  assert.doesNotMatch(workflow, /secrets\.|: write/);
  assert.equal(workflow.match(/probe\.cjs --watch/g).length, 2);
});
