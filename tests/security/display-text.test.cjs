'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { LOCALES, renderLayout } = require('../assistant/support/storefront.cjs');

const titleOf = (html) => /<title>\s*([\s\S]*?)\s*<\/title>/.exec(html)[1];

test('the tab title shows a dash, not its code', () => {
  assert.equal(titleOf(renderLayout({ pageTitle: 'Contact' })), 'Contact — Kindred Grove');
  assert.equal(titleOf(renderLayout()), 'Kindred Grove');
  assert.equal(titleOf(renderLayout({ pageTitle: 'Oil & <dates>' })), 'Oil &amp; &lt;dates&gt; — Kindred Grove');
});

test('no translated text holds a character that is shown as code after escaping', () => {
  const walk = (node, key = '') => (typeof node === 'string' ? [[key, node]] : Object.entries(node).flatMap(([name, value]) => walk(value, `${key}.${name}`)));
  for (const [locale, texts] of Object.entries(LOCALES)) {
    for (const [key, value] of walk(texts)) {
      if (key.endsWith('_html')) continue;
      assert.equal(/&(?:#\d+|[a-z]+);/i.test(value), false, `${locale}${key}`);
      if (key.startsWith('.cart.')) assert.equal(value.includes("'"), false, `${locale}${key} needs a typographic apostrophe`);
    }
  }
});

test('Arabic pages replace the brand font tokens, not only the generic ones', () => {
  const css = fs.readFileSync(path.join(__dirname, '../../assets/grove.css'), 'utf8');
  const rule = /\[dir="rtl"\]\s*\{([^}]*)\}/.exec(css)[1];
  assert.match(rule, /--grove-serif:'Aref Ruqaa'/);
  assert.match(rule, /--grove-sans:'IBM Plex Sans Arabic'/);
  assert.ok(css.indexOf('[dir="rtl"]') > css.indexOf(':root {'), 'equal weight, so it must come later');
});
