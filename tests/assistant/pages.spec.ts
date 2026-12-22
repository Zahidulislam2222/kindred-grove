import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

// The theme's own files rendered on this computer. Shopify's checkout, search,
// collection and app markup are not covered; tests/a11y scans the real store.
const PATHS = ['/home', ...['our-story', 'recipes', 'faq', 'contact', 'shipping-and-returns', 'quiz', 'wholesale'].map((handle) => `/pages/${handle}?full`)];

for (const path of PATHS) {
  for (const locale of ['en', 'ar']) {
    test(`${path} in ${locale}: accessible, whole and inside the screen`, async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto(`${path}${path.includes('?') ? '&' : '?'}locale=${locale}`);
      await expect(page.locator('h1')).toHaveCount(1);
      await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr');
      expect(await page.locator('body').innerText()).not.toMatch(/translation missing|Liquid error|\{\{|\{%/);
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
      expect(violations.map((item) => `${item.id}: ${item.nodes.map((node) => node.target).join(' | ')}`)).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
      expect(errors).toEqual([]);
    });
  }
}
