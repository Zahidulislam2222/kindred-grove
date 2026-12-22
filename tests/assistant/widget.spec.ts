import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
const { ENDPOINT, LOCALES } = require('./support/storefront.cjs');

const text = LOCALES.en.assistant;
const CHAT = `${ENDPOINT}/v1/chat`;
const line = (...events: object[]) => events.map((event) => `${JSON.stringify(event)}\n`).join('');
const cors = { 'access-control-allow-origin': 'http://127.0.0.1:4173', 'access-control-allow-headers': 'content-type' };

/** Answers every question from `reply` and records the request bodies. */
async function serve(page: Page, reply: (body: any, count: number) => { status?: number; body: string; type?: string }) {
  const seen: any[] = [];
  await page.route(CHAT, async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    seen.push({ body: route.request().postDataJSON(), headers: route.request().headers() });
    const { status = 200, body, type = 'application/x-ndjson; charset=utf-8' } = reply(seen.at(-1).body, seen.length);
    return route.fulfill({ status, body, headers: { ...cors, 'content-type': type } });
  });
  return seen;
}
const say = (answer: string, links: object[] = []) => () => ({ body: line({ type: 'text', text: answer }, { type: 'done', text: answer, links, release: 'x' }) });

async function open(page: Page, path = '/') {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => { if (/Content Security Policy|Refused to connect/i.test(message.text())) problems.push(message.text()); });
  await page.goto(path);
  await page.locator('[data-assistant-launcher]').click();
  await expect(page.locator('[data-assistant-panel]')).toBeVisible();
  return problems;
}
const ask = async (page: Page, question: string) => {
  await page.locator('[data-assistant-input]').fill(question);
  await page.keyboard.press('Enter');
};
const replies = (page: Page) => page.locator('.kg-assistant__message--assistant');

test('a shortened answer says so, and an input error is announced', async ({ page }) => {
  await serve(page, () => ({ body: line({ type: 'done', text: 'Keep it closed.', links: [], release: 'x', cutShort: true }) }));
  await open(page);
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-assistant-error][role="alert"]')).toHaveText(text.empty);
  await ask(page, 'storage?');
  await expect(replies(page).locator('.kg-assistant__note')).toHaveText(text.cut_short);
  await expect(page.locator('[data-assistant-status]')).toContainText(text.cut_short);
});

test('visitors are told who receives their words', async ({ page }) => {
  await open(page);
  for (const name of ['AI assistant', 'Anthropic', 'Shopify']) await expect(page.locator('#kg-assistant-notice')).toContainText(name);
});

test('asks, shows the answer with links, and announces it once', async ({ page }) => {
  const seen = await serve(page, say('We sell olive oil.', [{ type: 'product', handle: 'olive-oil', title: 'Olive Oil' }, { type: 'page', handle: 'faq' }, { type: 'page', handle: 'constructor' }, { type: 'product', handle: '../x', title: 'Bad' }]));
  const problems = await open(page);
  await expect(page.locator('[data-assistant-input]')).toBeFocused();
  await expect(page.getByRole('dialog', { name: text.title })).toContainText(text.notice);
  await ask(page, 'What do you sell?');
  await expect(replies(page).locator('p').first()).toHaveText('We sell olive oil.');
  await expect(page.getByRole('status').filter({ hasText: 'We sell olive oil.' })).toHaveCount(1);
  const links = replies(page).locator('a');
  await expect(links).toHaveCount(2);
  await expect(links.nth(0)).toHaveAttribute('href', 'http://127.0.0.1:4173/products/olive-oil');
  await expect(links.nth(1)).toHaveAttribute('href', 'http://127.0.0.1:4173/pages/faq');
  expect(seen[0].body).toEqual({ messages: [{ role: 'user', text: 'What do you sell?' }] });
  expect(seen[0].headers.cookie).toBeUndefined();
  expect(seen[0].headers.referer).toBeUndefined();
  await ask(page, 'And dates?');
  await expect(replies(page)).toHaveCount(2);
  expect(seen[1].body.messages.map((item: any) => item.role)).toEqual(['user', 'assistant', 'user']);
  expect(await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]))).not.toContain('olive');
  expect(problems).toEqual([]);
});

test('works entirely by keyboard and returns focus', async ({ page }) => {
  await serve(page, say('Hello.'));
  await page.goto('/');
  await page.locator('[data-assistant-launcher]').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-assistant-input]')).toBeFocused();
  await page.keyboard.type('one');
  await page.keyboard.press('Shift+Enter');
  await page.keyboard.type('two');
  await expect(page.locator('[data-assistant-input]')).toHaveValue('one\ntwo');
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-assistant-panel]')).toBeHidden();
  await expect(page.locator('[data-assistant-launcher]')).toBeFocused();
  await expect(page.locator('[data-assistant-launcher]')).toHaveAttribute('aria-expanded', 'false');
});

test('a suggested question sent by keyboard keeps focus in the dialog', async ({ page }) => {
  await serve(page, say('Hello.'));
  await open(page);
  await page.locator('.kg-assistant__starter').first().focus();
  await page.keyboard.press('Enter');
  await expect(replies(page)).toContainText('Hello.');
  await expect(page.locator('[data-assistant-input]')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-assistant-launcher]')).toBeFocused();
});

test('empty and over-long questions are explained and never sent or cut', async ({ page }) => {
  const seen = await serve(page, say('Hello.'));
  await open(page);
  await ask(page, '   ');
  await expect(page.locator('[data-assistant-error]')).toHaveText(text.empty);
  const long = 'a'.repeat(601);
  await ask(page, long);
  await expect(page.locator('[data-assistant-error]')).toHaveText(text.too_long.replace('{{ limit }}', '600'));
  await expect(page.locator('[data-assistant-input]')).toHaveValue(long);
  await expect(page.locator('[data-assistant-input]')).toHaveAttribute('aria-invalid', 'true');
  expect(seen).toHaveLength(0);
});

test('every failure keeps the question and offers the contact page', async ({ page }) => {
  const cases: [object, string][] = [
    [{ status: 429, type: 'application/json', body: '{"error":{"code":"visitor_limit"}}' }, text.visitor_limit],
    [{ status: 503, type: 'application/json', body: '{"error":{"code":"unavailable"}}' }, text.unavailable],
    [{ body: line({ type: 'error', code: 'timeout' }) }, text.timeout],
    [{ body: line({ type: 'error', code: 'withheld' }) }, text.declined],
    [{ body: line({ type: 'text', text: 'Half' }) }, text.unavailable],
    [{ body: 'not json\n' }, text.unavailable],
    [{ type: 'text/html', body: '<p>password</p>' }, text.unavailable],
    [{ status: 500, type: 'application/json', body: '{"error":{"code":"__proto__"}}' }, text.unavailable],
  ];
  const seen = await serve(page, (_body, count) => cases[count - 1][0] as any);
  await open(page);
  for (const [index, [, message]] of cases.entries()) {
    await ask(page, `question ${index}`);
    await expect(replies(page).nth(index)).toContainText(message);
    await expect(replies(page).nth(index).locator('a')).toHaveAttribute('href', /\/pages\/contact$/);
    await expect(page.locator('[data-assistant-input]')).toHaveValue(`question ${index}`);
  }
  expect(seen).toHaveLength(cases.length);
  expect(seen.at(-1).body.messages).toHaveLength(1);
});

test('a reply is plain text, never markup', async ({ page }) => {
  await serve(page, say('<img src=x onerror="window.hacked=1"> [click](javascript:alert(1))'));
  await open(page);
  await ask(page, 'hi');
  await expect(replies(page)).toContainText('<img src=x');
  await expect(replies(page).locator('img, a')).toHaveCount(0);
  expect(await page.evaluate(() => (window as any).hacked)).toBeUndefined();
});

/** Replaces fetch with a stream that sends one sentence and then waits. */
const slowStream = (page: Page) => page.addInitScript(() => {
  window.fetch = (async (_url: string, options: RequestInit) => {
    const body = new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(`${JSON.stringify({ type: 'text', text: 'First part. ' })}\n`));
        options.signal!.addEventListener('abort', () => controller.error(new DOMException('stopped', 'AbortError')));
      },
    });
    return new Response(body, { headers: { 'content-type': 'application/x-ndjson' } });
  }) as typeof fetch;
});

test('text appears as it arrives; stop and start over both work', async ({ page }) => {
  await slowStream(page);
  await open(page);
  await ask(page, 'hi');
  await expect(replies(page)).toContainText('First part.');
  await expect(page.locator('[data-assistant-send]')).toBeHidden();
  await page.locator('[data-assistant-stop]').click();
  await expect(replies(page)).toContainText(text.stopped);
  await expect(page.locator('[data-assistant-send]')).toBeVisible();
  await expect(page.locator('[data-assistant-input]')).toBeFocused();
  await ask(page, 'again');
  await expect(replies(page)).toHaveCount(2);
  await page.locator('[data-assistant-restart]').click();
  await expect(page.locator('.kg-assistant__message')).toHaveCount(0);
  await expect(page.locator('[data-assistant-send]')).toBeVisible();
  await expect(page.locator('.kg-assistant__starter')).toHaveCount(3);
});

test('a long chat is trimmed to what the service accepts', async ({ page }) => {
  const seen = await serve(page, say('ج'.repeat(1900)));
  await open(page);
  for (let index = 0; index < 8; index += 1) {
    await ask(page, `سؤال ${index}`);
    await expect(replies(page)).toHaveCount(index + 1);
    await expect(page.locator('[data-assistant-send]')).toBeVisible();
  }
  for (const { body } of seen) {
    expect(Buffer.byteLength(JSON.stringify(body))).toBeLessThanOrEqual(8192);
    expect(body.messages.length % 2).toBe(1);
    expect(body.messages[0].role).toBe('user');
  }
});

test('removing and re-adding the element does not double its behaviour', async ({ page }) => {
  const seen = await serve(page, say('Hello.'));
  await page.goto('/');
  await page.evaluate(() => { const element = document.querySelector('kg-assistant')!; const parent = element.parentElement!; element.remove(); parent.append(element); });
  await page.locator('[data-assistant-launcher]').click();
  await ask(page, 'hi');
  // The empty reply appears before the question is sent, so wait for the answer itself.
  await expect(replies(page)).toContainText('Hello.');
  await expect(replies(page)).toHaveCount(1);
  expect(seen).toHaveLength(1);
});

for (const locale of ['en', 'ar']) {
  test(`accessible and inside the screen: ${locale}`, async ({ page }) => {
    await serve(page, say(locale === 'ar' ? 'نبيع زيت الزيتون والتمر.' : 'We sell olive oil and dates.', [{ type: 'page', handle: 'faq' }]));
    await page.goto(`/?locale=${locale}`);
    const audit = async () => (await new AxeBuilder({ page }).include('kg-assistant').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()).violations.map((item) => `${item.id}: ${item.nodes[0].target}`);
    expect(await audit()).toEqual([]);
    await page.locator('[data-assistant-launcher]').click();
    await ask(page, 'x'.repeat(601));
    expect(await audit()).toEqual([]);
    await ask(page, 'x');
    await expect(replies(page).locator('a')).toHaveCount(1);
    expect(await audit()).toEqual([]);
    const box = (await page.locator('[data-assistant-panel]').boundingBox())!;
    const { width, height } = page.viewportSize()!;
    expect(box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    if (width > 800) expect(locale === 'ar' ? box.x < width / 2 : box.x > width / 2).toBe(true);
    await expect(page.locator('kg-assistant')).not.toContainText('translation missing');
    if (process.env.ASSISTANT_SHOTS) await page.screenshot({ path: `test-results/assistant-${locale}-${width}.png` });
  });
}

test('off means no markup, no script and no extra allowed host', async ({ page }) => {
  await page.goto('/?off');
  await expect(page.locator('kg-assistant')).toHaveCount(0);
  expect(await page.content()).not.toContain('assistant.example.com');
  expect(await page.content()).not.toContain('assistant.js');
});

test('without JavaScript nothing is shown', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('http://127.0.0.1:4173/');
  await expect(page.locator('kg-assistant')).toBeHidden();
  await context.close();
});
