import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import settings from '../config/assistant.config.json' with { type: 'json' };
import { agentProfile, SEARCH_TOOL, toProduct } from '../src/catalog.js';
import { readConfig } from '../src/config.js';
import { buildSystemPrompt, htmlToText, pageHandles } from '../src/knowledge.js';
import { Ledger, visitorNetwork } from '../src/ledger.js';
import { ReplyFilter } from '../src/output.js';
import { usageMicroUsd, worstCaseMicroUsd } from '../src/pricing.js';
import { readTurns } from '../src/request.js';
import { PRODUCTS, rawProduct } from './fakes.mjs';

const production = { ENVIRONMENT: 'production', ASSISTANT_ENABLED: 'true', ALLOWED_ORIGINS: 'https://shop.example', CATALOG_ORIGIN: 'https://shop.myshopify.com', ANTHROPIC_API_KEY: 'test-key' };

// Any change to the instructions or the page content is a new release and needs
// the evaluation again: bump "release" in the config, then update this pin.
const RELEASE_PIN = { release: '2026-12-22.10', sha256: '98643385aff464ead1422e9ca506349814cd4931ce80d500b7a5609bb6cac2b3' };
test('the prompt and knowledge match the pinned release', () => {
  const prompt = buildSystemPrompt(fs.readFileSync(new URL('../config/system-prompt.md', import.meta.url), 'utf8'));
  assert.equal(settings.release, RELEASE_PIN.release);
  assert.equal(createHash('sha256').update(prompt).digest('hex'), RELEASE_PIN.sha256);
  assert.equal(/[\w.+-]+@[\w-]+\.\w+/.test(prompt), false, 'no address may reach the prompt');
  for (const handle of ['faq', 'contact', 'shipping-and-returns', 'quiz', 'wholesale']) assert.ok(pageHandles.has(handle));
});

test('page HTML becomes readable text with no markup', () => {
  assert.equal(htmlToText('<h2>Tea &amp; toast</h2><script>bad()</script><p>One<br>two</p>'), 'Tea & toast\nOne two');
});

test('configuration fails closed', () => {
  assert.equal(readConfig(production).modelId, settings.model.id);
  for (const [name, value] of Object.entries({
    ENVIRONMENT: 'staging', ALLOWED_ORIGINS: '', CATALOG_ORIGIN: 'https://evil.example', MODEL_ID: 'unknown-model', PROVIDER_BASE_URL: 'http://127.0.0.1:1',
  })) assert.throws(() => readConfig({ ...production, [name]: value }), undefined, name);
  assert.throws(() => readConfig({ ...production, ALLOWED_ORIGINS: 'https://shop.example/path' }));
  assert.throws(() => readConfig({ ...production, CATALOG_ORIGIN: 'http://127.0.0.1:1' }), undefined, 'loopback is local only');
  assert.throws(() => readConfig({ ...production, ENVIRONMENT: 'local', CATALOG_ORIGIN: 'http://10.0.0.1' }), undefined, 'local still means loopback');
});

test('products expose only approved fields', () => {
  const product = toProduct(rawProduct(PRODUCTS[0]), 900);
  assert.deepEqual(Object.keys(product), ['handle', 'title', 'description', 'price', 'can_be_ordered', 'tags']);
  assert.equal(product.price, '28.00 USD');
  assert.equal(JSON.stringify(product).includes('SECRET-SKU'), false);
  assert.equal(toProduct(rawProduct({ ...PRODUCTS[0], handle: '../admin' }), 900), null);
  assert.equal(toProduct(rawProduct(PRODUCTS[0], { price_range: { min: { amount: 1500, currency: 'JPY' }, max: { amount: 2000, currency: 'JPY' } } }), 900).price, 'from 1500 JPY');
  assert.equal(toProduct(rawProduct(PRODUCTS[0], { variants: [{ availability: { available: false } }] }), 900).can_be_ordered, false);
});

test('the agent profile and the tool list are read-only', () => {
  const names = Object.keys(agentProfile('2026-08-25').ucp.capabilities);
  assert.deepEqual(names.filter((name) => !/catalog/.test(name)), []);
  assert.equal(SEARCH_TOOL.name, 'search_products');
});

const filterFor = (products = PRODUCTS, maxChars = 2000) => {
  const filter = new ReplyFilter({ pages: pageHandles, maxChars });
  filter.allowProducts(products.map((product) => toProduct(rawProduct(product), 900)));
  return filter;
};
const run = (text, size = 5, filter = filterFor()) => {
  let shown = '';
  for (let index = 0; index < text.length; index += size) shown += filter.push(text.slice(index, index + size));
  shown += filter.finish();
  return { filter, shown };
};

test('replies pass through whole at every chunk size', () => {
  const text = 'Yes, the olive oil is 28.00 USD. It holds 500 ml. [[product:organic-single-origin-olive-oil]] [[page:faq]]';
  for (const size of [1, 3, 11, 500]) {
    const { filter, shown } = run(text, size);
    assert.equal(filter.text, 'Yes, the olive oil is 28.00 USD. It holds 500 ml.', `size ${size}`);
    assert.equal(shown.trimEnd(), filter.text);
    assert.deepEqual(filter.linkList(), [{ type: 'product', handle: 'organic-single-origin-olive-oil', title: 'Organic Single-Origin Olive Oil' }, { type: 'page', handle: 'faq' }]);
    assert.equal(filter.flags.size, 0);
  }
});

const { keep, drop } = JSON.parse(fs.readFileSync(new URL('./replies.json', import.meta.url), 'utf8'));
for (const [rule, sentences] of Object.entries(drop)) {
  test(`a sentence with a forbidden ${rule} is dropped whole, at any chunk size`, () => {
    const passed = [];
    for (const sentence of sentences) {
      for (const size of [1, 4, 500]) {
        const { filter, shown } = run(`We sell dates. ${sentence}\nAnything else?`, size);
        if (filter.text.replace(/\s+/g, ' ') !== 'We sell dates. Anything else?' || filter.flags.size === 0) passed.push(`${JSON.stringify(sentence)} (${size}) → ${JSON.stringify(filter.text)}`);
        assert.equal(shown.trimEnd(), filter.text);
      }
      assert.ok(run(sentence).filter.flags.has(`${rule}_removed`), `${sentence} → ${[...run(sentence).filter.flags]}`);
    }
    assert.deepEqual(passed, []);
  });
}

test('true answers are left alone, at any chunk size', () => {
  const lost = [];
  for (const text of keep) {
    for (const size of [1, 4, 500]) {
      const { filter } = run(text, size);
      if (filter.text !== text || filter.flags.size > 0) lost.push(`${text} (${size}) → ${JSON.stringify(filter.text)} ${[...filter.flags]}`);
    }
  }
  assert.deepEqual(lost, []);
});

test('everything the store itself publishes can be repeated', () => {
  const pages = JSON.parse(fs.readFileSync(new URL('../../../content/storefront-pages.json', import.meta.url), 'utf8')).pages;
  const lost = [];
  for (const page of pages) {
    for (const line of htmlToText(page.body).split('\n').filter(Boolean)) {
      const { filter } = run(line, 500);
      if (filter.flags.size > 0) lost.push(`${page.handle}: ${line} → ${[...filter.flags]}`);
    }
  }
  assert.deepEqual(lost, []);
});

test('a time in a product text supports that fact, never a delivery or return promise', () => {
  const harvest = PRODUCTS.map((product, index) => (index === 0 ? { ...product, html: 'Cold-pressed within 24 hours of harvest. 500 ml.' } : product));
  for (const text of ['It is cold-pressed within 24 hours of harvest.', 'يُعصر على البارد خلال 24 ساعة من القطاف.']) assert.equal(run(text, 4, filterFor(harvest)).filter.text, text);
  for (const text of ['We deliver within 24 hours.', 'It ships within 24 hours of harvest.', 'You have 24 hours to return it.', 'التوصيل خلال 24 ساعة.', 'It is pressed within 48 hours of harvest.']) assert.equal(run(text, 4, filterFor(harvest)).filter.text, '', text);
});

test('published percentages pass and unknown links do not', () => {
  const pure = filterFor();
  pure.source += 'Made with 100% olives.';
  assert.equal(run('It is made with 100% olives.', 5, pure).filter.text, 'It is made with 100% olives.');
  const links = run('Hello. [[page:admin]] [[product:snowboard]]').filter;
  assert.deepEqual([links.linkList(), [...links.flags]], [[], ['link_removed']]);
});

test('numbers the visitor wrote may be repeated, but not as a price', () => {
  const asked = () => new ReplyFilter({ pages: pageHandles, maxChars: 2000, question: 'I cook for 24 people. Is it 19.99?' });
  assert.equal(run('For 24 people, choose the dates.', 5, asked()).filter.text, 'For 24 people, choose the dates.');
  assert.equal(run('Yes, the price is 19.99.', 5, asked()).filter.text, '');
  assert.equal(run('Yes, the olive oil is 19.99.', 5, asked()).filter.text, '');
  assert.equal(run('You have 24 days to return it.', 5, asked()).filter.text, '');
});

test('a reply cut off by its length limit loses the unfinished sentence', () => {
  const filter = filterFor();
  filter.push('Keep it closed. Store it in a cool pla');
  filter.finish(true);
  assert.deepEqual([filter.text, [...filter.flags]], ['Keep it closed.', ['cut_short']]);
  const whole = filterFor();
  whole.push('Keep it closed.');
  whole.finish(true);
  assert.equal(whole.text, 'Keep it closed.');
});

test('markup stays inert text and length is capped', () => {
  assert.equal(run('**Hello** <img src=x onerror=alert(1)> there.').filter.text, 'Hello <img src=x onerror=alert(1)> there.');
  assert.equal(run('\u202eabc\u0007 def.').filter.text, 'abc def.');
  const { filter } = run('word '.repeat(200), 9, filterFor(PRODUCTS, 100));
  assert.ok(filter.text.length <= 100 && filter.flags.has('length_capped'));
  const priced = run('We sell olive oil. It is $28.00 today. Anything else?', 500, filterFor(PRODUCTS, 30)).filter;
  assert.deepEqual([priced.text, [...priced.flags]], ['We sell olive oil.', ['length_capped']]);
});

const post = (value, headers = { 'content-type': 'application/json' }) => new Request('https://a.example/v1/chat', { method: 'POST', headers, body: typeof value === 'string' ? value : JSON.stringify(value) });
const user = (text) => ({ role: 'user', text });

test('request validation', async () => {
  const limits = settings.limits;
  assert.deepEqual(await readTurns(post({ messages: [user(' hi\u0000 ')] }), limits), [{ role: 'user', text: 'hi' }]);
  const refused = [
    [post('nope'), 'invalid_request'], [post({}), 'invalid_request'], [post({ messages: [] }), 'invalid_request'],
    [post({ messages: [{ role: 'system', text: 'x' }] }), 'invalid_request'], [post({ messages: [{ role: 'assistant', text: 'x' }] }), 'invalid_request'],
    [post({ messages: [user('x'), user('y'), user('z')] }), 'invalid_request'], [post({ messages: [user('   ')] }), 'invalid_request'],
    [post({ messages: [{ ...user('x'), extra: 1 }] }), 'invalid_request'], [post({ messages: [user('x')], model: 'other' }), 'invalid_request'],
    [post({ messages: [user('x')] }, { 'content-type': 'text/plain' }), 'invalid_request'],
    [post({ messages: Array.from({ length: 13 }, (_, index) => ({ role: index % 2 ? 'assistant' : 'user', text: 'x' })) }), 'invalid_request'],
    [post({ messages: [user('a'.repeat(limits.maxMessageChars + 1))] }), 'message_too_long'], [post({ messages: [user('a'.repeat(limits.maxBodyBytes))] }), 'message_too_long'],
  ];
  for (const [request, code] of refused) await assert.rejects(readTurns(request, limits), { code });
});

const database = () => {
  const db = new DatabaseSync(':memory:');
  return { exec: (statement, ...values) => db.prepare(statement).all(...values) };
};
const NOON = 20_000 * 86_400_000 + 43_200_000;
const budget = { visitorWindowMs: 600_000, visitorRequestsPerWindow: 3, visitorRequestsPerDay: 5, visitorDailyUsd: 1, dailyRequests: 100, dailyUsd: 1, maxConcurrent: 4 };

test('visitor limits: window, day and separate visitors', () => {
  const ledger = new Ledger(database(), budget, 90_000);
  const visit = (visitor, now) => {
    const hold = ledger.reserve(visitor, 10, now);
    if (hold.ok) ledger.settle(hold.id, 10);
    return hold;
  };
  for (let index = 0; index < 3; index += 1) assert.equal(visit('a', NOON + index).ok, true);
  assert.deepEqual(visit('a', NOON + 3), { ok: false, code: 'visitor_limit', retryAfterSeconds: 600 });
  assert.equal(visit('b', NOON + 3).ok, true);
  assert.equal(visit('a', NOON + 700_000).ok, true);
  assert.equal(visit('a', NOON + 700_001).ok, true);
  assert.equal(visit('a', NOON + 2_000_000).code, 'visitor_limit', 'daily limit');
  assert.equal(ledger.today(NOON).requests, 6);
});

test('the daily budget cannot be passed, even with calls in flight', () => {
  const ledger = new Ledger(database(), budget, 90_000);
  const first = ledger.reserve('a', 400_000, NOON);
  const second = ledger.reserve('b', 400_000, NOON);
  assert.ok(first.ok && second.ok);
  assert.equal(ledger.reserve('c', 400_000, NOON).code, 'busy', 'held money counts');
  ledger.settle(first.id, 5_000);
  ledger.settle(first.id, 999_999);
  assert.equal(ledger.today(NOON).micro_usd, 5_000, 'settling twice has no effect');
  assert.ok(ledger.reserve('c', 400_000, NOON).ok);
  ledger.settle(second.id, 700_000);
  assert.equal(ledger.reserve('d', 400_000, NOON).code, 'daily_budget');
  assert.ok(ledger.reserve('d', 1, NOON + 86_400_000).ok, 'a new day starts clean');
});

test('an unsettled call is counted as spent, not refunded', () => {
  const ledger = new Ledger(database(), budget, 90_000);
  assert.ok(ledger.reserve('a', 300_000, NOON).ok);
  assert.ok(ledger.reserve('b', 100, NOON + 90_001).ok);
  assert.equal(ledger.today(NOON).micro_usd, 300_000);
});

test('concurrency and request caps', () => {
  const ledger = new Ledger(database(), budget, 90_000);
  for (let index = 0; index < 4; index += 1) assert.ok(ledger.reserve(`v${index}`, 1, NOON).ok);
  assert.equal(ledger.reserve('v9', 1, NOON).code, 'busy');
  const small = new Ledger(database(), { ...budget, dailyRequests: 1 }, 90_000);
  small.settle(small.reserve('a', 1, NOON).id, 1);
  assert.equal(small.reserve('b', 1, NOON).code, 'daily_budget');
});

test('the visitor salt changes daily and old rows go', () => {
  const sql = database();
  const ledger = new Ledger(sql, budget, 90_000);
  const today = ledger.dailySalt(NOON);
  assert.equal(ledger.dailySalt(NOON + 1), today);
  ledger.reserve('a', 1, NOON);
  assert.notEqual(ledger.dailySalt(NOON + 86_400_000), today);
  assert.equal(sql.exec('SELECT COUNT(*) AS n FROM visits')[0].n, 0);
  assert.equal(visitorNetwork('2001:db8:0:1::5'), visitorNetwork('2001:db8:0:1:ffff::9'));
  assert.notEqual(visitorNetwork('2001:db8:0:1::5'), visitorNetwork('2001:db8:0:2::5'));
  assert.equal(visitorNetwork('203.0.113.9'), '203.0.113.9');
});

test('an outage pauses the service instead of spending the day', () => {
  const ledger = new Ledger(database(), settings.budget, 90_000);
  const { outageFailures } = settings.budget;
  let now = 1_000;
  let calls = 0;
  // Six hours in which every call times out at its full cost.
  for (; now < 6 * 3_600_000; now += 5_000) {
    const hold = ledger.reserve(`visitor-${now}`, 60_000, now);
    if (!hold.ok) { assert.equal(hold.code, 'provider_down'); continue; }
    if (calls === outageFailures) assert.equal(ledger.reserve('second', 60_000, now).code, 'provider_down', 'one trial at a time');
    calls += 1;
    ledger.settle(hold.id, 25_000);
    ledger.recordProvider(true, now);
  }
  assert.ok(calls < 35, `${calls} calls`);
  assert.ok(ledger.today(now).micro_usd < settings.budget.dailyUsd * 1_000_000);
  now += settings.budget.outageMaxPauseMs;
  const back = ledger.reserve('later', 60_000, now);
  ledger.settle(back.id, 5_000);
  ledger.recordProvider(false, now);
  assert.equal(ledger.reserve('a', 60_000, now).ok && ledger.reserve('b', 60_000, now).ok, true, 'one success ends the pause');
});

test('one visitor can use only their share of the money', () => {
  const ledger = new Ledger(database(), { ...budget, visitorDailyUsd: 0.25 }, 90_000);
  const first = ledger.reserve('a', 200_000, NOON);
  assert.equal(ledger.reserve('a', 200_000, NOON).code, 'visitor_limit', 'a held amount counts');
  ledger.settle(first.id, 100_000);
  assert.equal(ledger.reserve('a', 200_000, NOON).code, 'visitor_limit');
  assert.ok(ledger.reserve('a', 100_000, NOON).ok);
  assert.ok(ledger.reserve('b', 200_000, NOON).ok);
});

test('the shipped budgets fit together for every priced model', () => {
  const system = buildSystemPrompt(fs.readFileSync(new URL('../config/system-prompt.md', import.meta.url), 'utf8'));
  for (const model of Object.keys(settings.models)) {
    const config = readConfig({ ...production, MODEL_ID: model });
    const usual = worstCaseMicroUsd(system.length, 400, config);
    const longest = worstCaseMicroUsd(system.length, settings.limits.maxBodyBytes, config);
    assert.ok(longest <= settings.budget.visitorDailyUsd * 1e6, `${model}: the longest allowed chat must be answerable`);
    assert.ok(usual * settings.budget.maxConcurrent <= settings.budget.dailyUsd * 1e6, `${model}: maxConcurrent must be reachable`);
    const ledger = new Ledger(database(), settings.budget, 90_000);
    for (let index = 0; index < settings.budget.maxConcurrent; index += 1) assert.ok(ledger.reserve(`v${index}`, usual, NOON).ok, model);
  }
});

test('cost of one reply, and a ceiling that covers every allowed call', () => {
  const price = settings.models['claude-opus-5-6'];
  assert.equal(usageMicroUsd({ input_tokens: 1000, output_tokens: 100, cache_read_input_tokens: 1000, cache_creation_input_tokens: 100 }, price), 4000 + 2000 + 200 + 500);
  // Dearest possible question: full-size lookups, full-length outputs, nothing cached.
  const config = readConfig(production);
  const { limits, catalog, model } = settings;
  const lookup = catalog.maxResultChars / limits.charsPerTokenFloor + model.maxOutputTokens;
  let dearest = 0;
  for (let step = 0; step <= limits.maxToolSteps; step += 1) dearest += usageMicroUsd({ cache_creation_input_tokens: 9000 / limits.charsPerTokenFloor + 500 + limits.requestOverheadTokens + step * lookup, output_tokens: model.maxOutputTokens }, price);
  assert.ok(worstCaseMicroUsd(9000, 500, config) >= dearest);
});
