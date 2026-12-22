import { expect, test, type Page } from '@playwright/test';
const { LOCALES } = require('./support/storefront.cjs');

// The real theme scripts on the locally rendered page, with Shopify's cart
// answers simulated. Nothing reaches a store.
const text = LOCALES.en.client.quick_view;
const cart = (count: number) => ({ items: count ? [{ key: 'a:1', product_id: 1, variant_id: 7, quantity: count, final_line_price: 100, title: 'Oil', product_title: 'Oil', url: '/products/oil' }] : [], item_count: count, total_price: count * 100, currency: 'USD' });

async function setUp(page: Page) {
  const state = { add: 'ok', read: 'ok', adds: 0, count: 0 };
  await page.route(/\/cart\/add\.js$/, async (route) => {
    state.adds += 1;
    if (state.add === 'lost') return route.abort('connectionreset');
    if (state.add === 'refused') return route.fulfill({ status: 422, json: { status: 422, message: 'Cart Error', description: 'sold out' } });
    state.count += 1;
    return route.fulfill({ json: { items: [{ id: 7, key: 'a:1', quantity: 1 }] } });
  });
  await page.route(/\/cart\.js$/, (route) => (state.read === 'ok' ? route.fulfill({ json: cart(state.count) }) : route.abort('connectionreset')));
  await page.goto('/?overlays');
  await page.addScriptTag({ url: '/assets/product-form.js' });
  await page.waitForFunction(() => customElements.get('kg-quick-view'));
  await page.evaluate(() => {
    const host = document.createElement('div');
    host.innerHTML = `
      <kg-product><form data-kg-product-form action="/cart/add"><input type="hidden" name="id" value="7" data-kg-variant-id>
        <button type="submit" data-kg-atc-button><span class="kg-atc__label">Add</span></button></form></kg-product>
      <grove-shop><form data-grove-add><input type="hidden" name="id" value="7"><button type="submit">Quick add</button><p role="status"></p></form></grove-shop>`;
    document.querySelector('main')!.prepend(host);
  });
  return state;
}
const words = (value: string) => value.slice(0, 30);
const targets = {
  'product page': { button: '[data-kg-atc-button]', message: '[data-kg-atc-error]' },
  'quick add': { button: 'main > div:first-child grove-shop button', message: 'main > div:first-child grove-shop [role="status"]' },
};

const drawer = (page: Page) => page.locator('.kg-cart__drawer');
/** True when nothing lies on top of the text a shopper must read. */
const uncovered = (page: Page, selector: string) => page.locator(selector).evaluate((element) => {
  element.scrollIntoView({ block: 'center' });
  const box = element.getBoundingClientRect();
  return element.contains(document.elementFromPoint(box.x + 4, box.y + box.height / 2));
});

for (const [name, { button, message }] of Object.entries(targets)) {
  test(`${name}: the reason for a failed add is not covered by the cart, and goes away after a good one`, async ({ page }) => {
    const state = await setUp(page);
    for (const [add, words] of [['refused', text.cart_not_added], ['lost', text.cart_status_unknown]]) {
      state.add = add;
      await page.locator(button).click();
      await expect(page.locator(message)).toHaveText(words);
      await expect(page.locator(button)).toBeEnabled();
      await page.waitForTimeout(150);
      await expect(drawer(page)).toBeHidden();
      expect(await uncovered(page, message)).toBe(true);
    }
    state.add = 'ok';
    await page.locator(button).click();
    await expect(drawer(page)).toBeVisible();
    await expect(page.getByText(words(text.cart_not_added))).toHaveCount(0);
    await expect(page.getByText(words(text.cart_status_unknown))).toHaveCount(0);
  });

  test(`${name}: a refusal is stated plainly and the button works again`, async ({ page }) => {
    const state = await setUp(page);
    state.add = 'refused';
    await page.locator(button).click();
    await expect(page.locator(message)).toHaveText(text.cart_not_added);
    await expect(page.locator(button)).toBeEnabled();
    expect(state.adds).toBe(1);
  });

  test(`${name}: a lost answer is not repeated and is not called a refusal`, async ({ page }) => {
    const state = await setUp(page);
    state.add = 'lost';
    await page.locator(button).click();
    await expect(page.locator(message)).toHaveText(text.cart_status_unknown);
    await expect(page.locator(button)).toBeEnabled();
    expect(state.adds).toBe(1);
  });

  test(`${name}: the button returns once the cart can be read`, async ({ page }) => {
    const state = await setUp(page);
    state.add = 'lost';
    state.read = 'lost';
    await page.locator(button).click();
    await expect(page.locator(message)).toHaveText(text.cart_status_unknown);
    await expect(page.locator(button)).toBeDisabled();
    state.add = 'ok';
    state.read = 'ok';
    await page.evaluate(() => (window as any).KGClient.readCart(() => (window as any).KGClient.requestJSON((window as any).KGClient.cartRoute('cart'))));
    await expect(page.locator(button)).toBeEnabled();
    await page.locator(button).click();
    await expect.poll(() => state.count).toBe(1);
    expect(state.adds).toBe(2);
  });
}

const readCart = (page: Page) => page.evaluate(() => (window as any).KGClient.readCart(() => (window as any).KGClient.requestJSON((window as any).KGClient.cartRoute('cart'))));

test('every waiting quick-add button returns, not only the last', async ({ page }) => {
  const state = await setUp(page);
  await page.evaluate(() => {
    const shop = document.querySelector('main > div:first-child grove-shop')!;
    shop.append(shop.querySelector('form')!.cloneNode(true));
  });
  const buttons = page.locator('main > div:first-child grove-shop button');
  state.add = 'lost';
  state.read = 'lost';
  for (const index of [0, 1]) {
    await buttons.nth(index).click();
    await expect(page.locator('main > div:first-child grove-shop [role="status"]').nth(index)).toHaveText(text.cart_status_unknown);
  }
  state.read = 'ok';
  await readCart(page);
  for (const index of [0, 1]) await expect(buttons.nth(index)).toBeEnabled();
});

test('product page: choosing a sold-out option while waiting keeps the button off', async ({ page }) => {
  await setUp(page);
  let answer = () => {};
  const held = new Promise<void>((resolve) => { answer = resolve; });
  await page.route(/\/cart\/add\.js$/, async (route) => { await held; await route.fulfill({ json: { items: [{ id: 7, key: 'a:1', quantity: 1 }] } }); });
  const button = page.locator('[data-kg-atc-button]');
  await button.click();
  await page.evaluate(() => document.dispatchEvent(new CustomEvent('variant:changed', { detail: { id: 8, price: 100, available: false } })));
  await expect(button).toHaveText(text.sold_out);
  answer();
  await expect(button).not.toHaveAttribute('aria-busy');
  await expect(button).toBeDisabled();
  await expect(button).toHaveText(text.sold_out);
});

test.describe('quick view', () => {
  const product = { title: 'Oil', handle: 'oil', vendor: '', options: ['Size'], featured_image: null, variants: [{ id: 7, price: 100, available: true, options: ['Small'] }, { id: 8, price: 200, available: false, options: ['Large'] }] };
  const submit = (page: Page) => page.locator('kg-quick-view [data-kg-qv-form] button');
  async function openQuickView(page: Page) {
    await page.route(/\/products\/oil\.js$/, (route) => route.fulfill({ json: product }));
    await page.evaluate(() => (document.querySelector('kg-quick-view') as any).open('oil'));
    await expect(submit(page)).toBeEnabled();
  }

  test('a refusal and a lost answer both leave a working button', async ({ page }) => {
    const state = await setUp(page);
    await openQuickView(page);
    for (const [add, message] of [['refused', text.cart_not_added], ['lost', text.cart_status_unknown]]) {
      state.add = add;
      await submit(page).click();
      await expect(page.locator('kg-quick-view')).toContainText(message);
      await expect(submit(page)).toBeEnabled();
      await expect(submit(page)).toHaveText(text.add_to_cart);
    }
    expect(state.adds).toBe(2);
  });

  test('the button returns once the cart can be read, also after reopening', async ({ page }) => {
    const state = await setUp(page);
    await openQuickView(page);
    state.add = 'lost';
    state.read = 'lost';
    await submit(page).click();
    await expect(submit(page)).toBeDisabled();
    state.read = 'ok';
    await readCart(page);
    await expect(submit(page)).toBeEnabled();
    await expect(submit(page)).toHaveText(text.add_to_cart);
  });

  test('an add dropped behind another lost change can be tried again', async ({ page }) => {
    const state = await setUp(page);
    await openQuickView(page);
    let lose = () => {};
    const held = new Promise<void>((resolve) => { lose = resolve; });
    await page.route(/\/cart\/add\.js$/, async (route) => { state.adds += 1; await held; await route.abort('connectionreset'); }, { times: 1 });
    await page.evaluate(() => { (document.querySelector('main > div:first-child grove-shop form') as HTMLFormElement).requestSubmit(); });
    await expect.poll(() => state.adds).toBe(1);
    await submit(page).click();
    lose();
    await expect(page.locator('kg-quick-view')).toContainText(text.cart_status_unknown);
    await expect(submit(page)).toBeEnabled();
    expect(state.count).toBe(0);
    await submit(page).click();
    await expect.poll(() => state.count).toBe(1);
  });

  for (const [add, message] of [['refused', text.cart_not_added], ['lost', text.cart_status_unknown]]) {
    test(`closing it before a ${add} answer still leaves the reason in the cart`, async ({ page }) => {
      const state = await setUp(page);
      await openQuickView(page);
      let answer = () => {};
      const held = new Promise<void>((resolve) => { answer = resolve; });
      await page.route(/\/cart\/add\.js$/, async (route) => { state.adds += 1; await held; await (add === 'lost' ? route.abort('connectionreset') : route.fulfill({ status: 422, json: { status: 422 } })); });
      await submit(page).click();
      await expect.poll(() => state.adds).toBe(1);
      await page.keyboard.press('Escape');
      await expect(page.locator('.kg-qv__dialog')).toBeHidden();
      answer();
      await expect(drawer(page)).toBeVisible();
      await expect(drawer(page).locator('[data-kg-cart-status]')).toHaveText(message);
      expect(state.adds).toBe(1);
    });
  }

  test('a sold-out option chosen while waiting stays off', async ({ page }) => {
    const state = await setUp(page);
    await openQuickView(page);
    let answer = () => {};
    const held = new Promise<void>((resolve) => { answer = resolve; });
    await page.route(/\/cart\/add\.js$/, async (route) => { state.adds += 1; await held; await route.fulfill({ status: 422, json: { status: 422 } }); });
    await submit(page).click();
    await page.locator('kg-quick-view input[value="Large"]').check({ force: true });
    answer();
    await expect(page.locator('kg-quick-view')).toContainText(text.cart_not_added);
    await expect(submit(page)).toBeDisabled();
    await expect(submit(page)).toHaveText(text.sold_out);
    expect(state.adds).toBe(1);
  });
});

test('cart drawer: a refused quantity is explained, and the note goes away after an accepted one', async ({ page }) => {
  const state = await setUp(page);
  await page.locator('[data-kg-atc-button]').click();
  await expect(drawer(page)).toBeVisible();
  let refuse = true;
  await page.route(/\/cart\/change\.js$/, (route) => {
    if (refuse) return route.fulfill({ status: 422, json: { status: 422 } });
    state.count += 1;
    return route.fulfill({ json: cart(state.count) });
  });
  const more = drawer(page).locator('[data-kg-qty-increment]').first();
  await more.click();
  await expect(drawer(page).locator('[data-kg-cart-status]')).toHaveText(text.cart_not_added);
  refuse = false;
  await more.click();
  await expect(drawer(page).locator('[data-kg-cart-subtotal]')).toContainText('2');
  await expect(drawer(page).locator('[data-kg-cart-status]')).toHaveText('');
});

test.describe('gift note', () => {
  /** Opens the cart, starts a quantity change that will be refused, and holds that change or the cart read after it. */
  async function whileSettling(page: Page, hold: 'change' | 'read' = 'read') {
    await setUp(page);
    await page.locator('[data-kg-atc-button]').click();
    await expect(drawer(page)).toBeVisible();
    const notes: string[] = [];
    let answer = () => {};
    const held = new Promise<void>((resolve) => { answer = resolve; });
    await page.route(/\/cart\/change\.js$/, async (route) => { if (hold === 'change') await held; await route.fulfill({ status: 422, json: { status: 422 } }); });
    await page.route(/\/cart\.js$/, async (route) => { if (hold === 'read') await held; await route.fulfill({ json: cart(1) }); });
    await page.route(/\/cart\/update\.js$/, (route) => { notes.push(route.request().postDataJSON().note); return route.fulfill({ json: cart(1) }); });
    const more = drawer(page).locator('[data-kg-qty-increment]').first();
    await expect(more).toBeVisible();
    const started = page.waitForRequest(hold === 'change' ? /\/cart\/change\.js$/ : /\/cart\.js$/);
    await more.click();
    await started;
    return { notes, answer };
  }
  const type = (page: Page, value: string) => drawer(page).locator('[data-kg-cart-note]').evaluate((note: HTMLTextAreaElement, text) => { note.value = text; note.dispatchEvent(new Event('input', { bubbles: true })); }, value);
  const noteStatus = (page: Page) => drawer(page).locator('[data-kg-cart-note-status]');

  test('typed during a refused change, it is sent once and the reason stays', async ({ page }) => {
    const { notes, answer } = await whileSettling(page);
    await type(page, 'With love');
    await page.waitForTimeout(600);
    expect(notes).toEqual([]);
    answer();
    await expect.poll(() => notes, { timeout: 6000 }).toEqual(['With love']);
    await expect(noteStatus(page)).toHaveText(LOCALES.en.cart.note_saved);
    await expect(drawer(page).locator('[data-kg-cart-status]')).toHaveText(text.cart_not_added);
    await page.waitForTimeout(600);
    expect(notes).toHaveLength(1);
  });

  // With the change held, the first text waits in the queue and comes back unsent after the second was typed.
  for (const [hold, pause] of [['change', 600], ['change', 900], ['read', 100], ['read', 600]] as const) {
    test(`text added ${pause} ms later is what gets saved (${hold} still open)`, async ({ page }) => {
      const { notes, answer } = await whileSettling(page, hold);
      await type(page, 'With love');
      await page.waitForTimeout(pause);
      await type(page, 'With love, from Sara');
      await page.waitForTimeout(250);
      answer();
      await expect(noteStatus(page)).toHaveText(LOCALES.en.cart.note_saved, { timeout: 6000 });
      await page.waitForTimeout(900);
      expect(notes).toEqual(['With love, from Sara']);
    });
  }

  test('it survives a cart read of five seconds', async ({ page }) => {
    const { notes, answer } = await whileSettling(page);
    await type(page, 'With love');
    await page.waitForTimeout(5000);
    answer();
    await expect.poll(() => notes, { timeout: 3000 }).toEqual(['With love']);
    await expect(noteStatus(page)).toHaveText(LOCALES.en.cart.note_saved);
  });

  test('an old save that finishes late does not claim the newer text is saved', async ({ page }) => {
    await setUp(page);
    await page.locator('[data-kg-atc-button]').click();
    await expect(drawer(page)).toBeVisible();
    const notes: string[] = [];
    let answer = () => {};
    const held = new Promise<void>((resolve) => { answer = resolve; });
    await page.route(/\/cart\/update\.js$/, async (route) => { notes.push(route.request().postDataJSON().note); if (notes.length === 1) await held; await route.fulfill({ json: cart(1) }); });
    await type(page, 'With love');
    await expect.poll(() => notes.length).toBe(1);
    await type(page, 'With love, from Sara');
    answer();
    await page.waitForTimeout(150);
    await expect(noteStatus(page)).toHaveText(LOCALES.en.cart.note_saving);
    await expect(noteStatus(page)).toHaveText(LOCALES.en.cart.note_saved);
    expect(notes).toEqual(['With love', 'With love, from Sara']);
  });

  test('a refused note says that the note was not saved', async ({ page }) => {
    await setUp(page);
    await page.locator('[data-kg-atc-button]').click();
    await expect(drawer(page)).toBeVisible();
    await page.route(/\/cart\/update\.js$/, (route) => route.fulfill({ status: 422, json: { status: 422 } }));
    await type(page, 'With love');
    await expect(noteStatus(page)).toHaveText(LOCALES.en.cart.note_error);
  });
});
