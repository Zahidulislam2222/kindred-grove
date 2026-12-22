// Serves the real theme layout, snippets, locales and assets on loopback, so the
// assistant is tested under the theme's own page policy without a remote store.
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { Liquid } = require('liquidjs');

const root = path.resolve(__dirname, '../../..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const readLocale = (file) => JSON.parse(read(file).replace(/^\s*\/\*[\s\S]*?\*\//, ''));
const LOCALES = { en: readLocale('locales/en.default.json'), ar: readLocale('locales/ar.json') };
const PICKERS = { 'our-story': 'story', recipes: 'recipes', faq: 'faq', contact: 'contact', 'shipping-and-returns': 'shipping', quiz: 'quiz', wholesale: 'wholesale' };
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp' };

function createEngine() {
  const engine = new Liquid({ root: [path.join(root, 'snippets')], partials: [path.join(root, 'snippets')], extname: '.liquid', cache: true });
  // The header is rendered on request, the footer only for whole pages; other sections stay empty.
  engine.registerTag('section', {
    parse(token) { this.name = token.args.replace(/['"\s]/g, ''); },
    render(context) {
      if (this.name === 'overlays' && context.globals.with_overlays) return ['quick-view-modal', 'cart-drawer'].map((type) => renderSection(type, {}, context.globals, 'blocks')).join('');
      const wanted = { 'grove-header': context.globals.with_header, 'grove-footer': context.globals.with_footer }[this.name];
      return wanted ? `<div id="shopify-section-${this.name}" class="shopify-section">${renderSection(this.name, {}, context.globals)}</div>` : '';
    },
  });
  // Shopify's form tag, with the attributes the theme sets.
  engine.registerTag('form', {
    parse(token, remaining) {
      this.id = /id:\s*'([^']+)'/.exec(token.args)?.[1] ?? '';
      this.className = /class:\s*'([^']+)'/.exec(token.args)?.[1] ?? '';
      this.templates = [];
      const stream = this.liquid.parser.parseStream(remaining).on('tag:endform', () => stream.stop()).on('template', (template) => this.templates.push(template)).on('end', () => { throw new Error('form is not closed'); });
      stream.start();
    },
    * render(context, emitter) {
      emitter.write(`<form method="post" action="/submit" id="${this.id}" class="${this.className}">`);
      context.push({ form: {} });
      yield this.liquid.renderer.renderTemplates(this.templates, context, emitter);
      context.pop();
      emitter.write('</form>');
    },
  });
  engine.registerTag('content_for', {
    parse(token) { this.type = /type:\s*'([^']+)'/.exec(token.args)?.[1]; },
    render(context) { return renderSection(this.type, {}, context.globals, 'blocks'); },
  });
  engine.registerFilter('t', function translate(key, ...args) {
    let value = key.split('.').reduce((node, part) => node?.[part], LOCALES[this.context.getSync(['request', 'locale', 'iso_code'])]);
    if (value === undefined) return `translation missing: ${key}`;
    if (typeof value !== 'string') return '';
    for (const [name, replacement] of args.filter(Array.isArray)) value = value.replaceAll(new RegExp(`{{\\s*${name}\\s*}}`, 'g'), () => String(replacement));
    return value;
  });
  engine.registerFilter('asset_url', (name) => `/assets/${name}`);
  engine.registerFilter('stylesheet_tag', (url) => `<link rel="stylesheet" href="${url}">`);
  engine.registerFilter('money', (minor) => `$${(Number(minor) / 100).toFixed(2)}`);
  engine.registerFilter('handle', (value) => String(value).toLowerCase().replace(/[^a-z0-9]+/g, '-'));
  return engine;
}

const engine = createEngine();

const PRODUCTS = [
  { handle: 'organic-single-origin-olive-oil', title: 'Organic Single-Origin Olive Oil', price: 2800, id: 11 },
  { handle: 'medjool-dates', title: 'Medjool Dates', price: 1800, id: 12 },
].map((item) => ({ ...item, url: `/products/${item.handle}`, vendor: 'Kindred Grove', available: true, tags: [], images: [], variants: [{ id: item.id, price: item.price, available: true }], selected_or_first_available_variant: { id: item.id, price: item.price, available: true } }));

/** A real section rendered with its schema defaults plus the given saved settings. */
function renderSection(name, saved, globals, folder = 'sections') {
  const [markup, rest] = read(`${folder}/${name}.liquid`).split('{% schema %}');
  const schema = JSON.parse(rest.split('{% endschema %}')[0]);
  const settings = { ...Object.fromEntries((schema.settings || []).map((item) => [item.id, item.default])), ...saved };
  return engine.parseAndRenderSync(markup, { section: { id: name, settings }, block: { id: name, settings } }, { globals });
}

/** @param {{ locale?: string, settings?: Record<string, unknown>, home?: boolean, page?: string, overlays?: boolean, pageTitle?: string }} options */
function renderLayout({ locale = 'en', settings = {}, home = false, page = '', overlays = false, pageTitle = 'Kindred Grove' } = {}) {
  const pages = JSON.parse(read('content/storefront-pages.json')).pages;
  const pickers = Object.fromEntries(pages.map((page) => [`storefront_${PICKERS[page.handle]}_page`, { url: `/pages/${page.handle}`, title: page.title, handle: page.handle }]));
  // Shopify shares its global objects with every {% render %}; pass them the same way.
  const globals = {
    settings: { demo_mode: false, feature_flags_json: '[]', grove_oil_product: PRODUCTS[0], grove_dates_product: PRODUCTS[1], ...pickers, ...settings },
    shop: { name: 'Kindred Grove', permanent_domain: 'shop.example', currency: 'USD', published_locales: [{}] },
    request: { locale: { iso_code: locale } },
    cart: { currency: { iso_code: 'USD' }, item_count: 0 },
    routes: { root_url: '/', predictive_search_url: '/search/suggest', cart_add_url: '/cart/add', cart_url: '/cart', cart_change_url: '/cart/change', cart_update_url: '/cart/update', all_products_collection_url: '/collections/all' },
    template: 'index',
    page_title: pageTitle,
    canonical_url: 'https://shop.example/',
    content_for_header: '',
    content_for_layout: '<h1>Pantry</h1><p><a href="/collections/all">Browse</a></p>',
  };
  if (home) {
    globals.with_header = true;
    globals.content_for_layout = renderSection('grove-home', { ...readLocale('templates/index.json').sections.grove.settings, products: PRODUCTS }, globals);
  }
  if (overlays) globals.with_overlays = true;
  if (page) {
    const { handle, title, body } = pages.find((item) => item.handle === page);
    const picked = pickers[`storefront_${PICKERS[handle]}_page`];
    Object.assign(globals, { with_header: true, with_footer: true, with_overlays: true, template: 'page', page_title: title });
    globals.page = Object.assign(picked, { id: handle, title, content: body });
    globals.content_for_layout = renderSection('grove-page', {}, globals);
  }
  return engine.parseAndRenderSync(read('layout/theme.liquid'), {}, { globals });
}

const ENDPOINT = 'https://assistant.example.com';

function startStorefront(port) {
  const server = http.createServer((request, response) => {
    const url = new URL(request.url, 'http://127.0.0.1');
    if (url.pathname.startsWith('/assets/')) {
      const file = path.join(root, 'assets', path.basename(url.pathname));
      if (!fs.existsSync(file)) return response.writeHead(404).end();
      return response.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' }).end(fs.readFileSync(file));
    }
    if (url.pathname === '/home') return response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(renderLayout({ locale: url.searchParams.get('locale') || 'en', home: true, overlays: true }));
    const page = url.searchParams.get('full') !== null && url.pathname.startsWith('/pages/') ? path.basename(url.pathname) : '';
    if (page) return response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(renderLayout({ locale: url.searchParams.get('locale') || 'en', page }));
    if (url.pathname !== '/') return response.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html><title>Page</title><h1>Page</h1>');
    const html = renderLayout({ locale: url.searchParams.get('locale') || 'en', overlays: url.searchParams.get('overlays') !== null, settings: { assistant_enabled: url.searchParams.get('off') === null, assistant_endpoint: ENDPOINT } });
    return response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(html);
  });
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve(server)));
}

module.exports = { ENDPOINT, LOCALES, renderLayout, startStorefront };
if (require.main === module) startStorefront(Number(process.argv[2]));
