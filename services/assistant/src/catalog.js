// Read-only product lookup through the store's Storefront Catalog MCP endpoint.
import { htmlToText } from './knowledge.js';

/** @typedef {{ handle: string, title: string, description: string, price: string, can_be_ordered: boolean, tags: string[] }} Product */
/** @typedef {import('./config.js').RuntimeConfig} RuntimeConfig */

export const SEARCH_TOOL = Object.freeze({
  name: 'search_products',
  description: 'Search the products this store sells. Returns title, handle, description, price and whether each product can be ordered. Use an empty query to list everything the store sells. Read-only.',
  input_schema: {
    type: /** @type {const} */ ('object'),
    properties: { query: { type: 'string', description: 'A few words, for example "olive oil". Empty string lists all products.' } },
    required: ['query'],
    additionalProperties: false,
  },
  strict: true,
});

const HANDLE = /^[a-z0-9][a-z0-9_-]{0,254}$/;

/** @param {number} minor @param {string} currency */
export function formatPrice(minor, currency) {
  const digits = new Intl.NumberFormat('en-US', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2;
  return `${(minor / 10 ** digits).toFixed(digits)} ${currency}`;
}

/** Keeps only the fields the assistant may talk about. @param {any} raw @param {number} maxDescription @returns {Product | null} */
export function toProduct(raw, maxDescription) {
  const price = raw?.price_range?.min;
  if (typeof raw?.handle !== 'string' || !HANDLE.test(raw.handle) || typeof raw.title !== 'string'
    || !Number.isSafeInteger(price?.amount) || price.amount < 0 || !/^[A-Z]{3}$/.test(price?.currency || '')) return null;
  const max = raw.price_range.max;
  const from = Number.isSafeInteger(max?.amount) && max.amount > price.amount ? 'from ' : '';
  const variants = Array.isArray(raw.variants) ? raw.variants : [];
  return {
    handle: raw.handle,
    title: raw.title.slice(0, 200),
    description: htmlToText(String(raw.description?.html ?? '')).slice(0, maxDescription),
    price: from + formatPrice(price.amount, price.currency),
    can_be_ordered: variants.some((/** @type {any} */ variant) => variant?.availability?.available === true),
    tags: (Array.isArray(raw.tags) ? raw.tags : []).filter((/** @type {any} */ tag) => typeof tag === 'string').slice(0, 10).map((/** @type {string} */ tag) => tag.slice(0, 40)),
  };
}

/** @param {Response} response @param {number} limit */
async function readBounded(response, limit) {
  if (!response.body) throw new Error('catalog_empty');
  const decoder = new TextDecoder();
  let size = 0;
  let text = '';
  for await (const chunk of /** @type {any} */ (response.body)) {
    size += chunk.byteLength;
    if (size > limit) throw new Error('catalog_too_large');
    text += decoder.decode(chunk, { stream: true });
  }
  return text + decoder.decode();
}

/** @type {Map<string, { expires: number, products: Product[] }>} */
const cache = new Map();
export const clearCatalogCache = () => cache.clear();

/** @param {string} query @param {RuntimeConfig} config @param {string} profileUrl @param {AbortSignal} signal @returns {Promise<Product[]>} */
async function search(query, config, profileUrl, signal) {
  const limits = config.settings.catalog;
  const key = `${config.catalogUrl}\n${query.toLowerCase()}`;
  const hit = cache.get(key);
  if (hit && hit.expires > Date.now()) return hit.products;
  const response = await fetch(config.catalogUrl, {
    method: 'POST',
    redirect: 'manual',
    signal: AbortSignal.any([signal, AbortSignal.timeout(limits.timeoutMs)]),
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: {
        name: 'search_catalog',
        arguments: {
          meta: { 'ucp-agent': { profile: profileUrl } },
          catalog: { query, pagination: { limit: limits.maxProducts } },
        },
      },
    }),
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error(`catalog_http_${response.status}`);
  }
  const payload = JSON.parse(await readBounded(response, limits.maxResponseBytes));
  const result = payload?.result;
  if (payload?.error || !result || result.isError) throw new Error('catalog_rejected');
  const content = result.structuredContent ?? JSON.parse(result.content?.[0]?.text ?? 'null');
  if (!Array.isArray(content?.products)) throw new Error('catalog_shape');
  const products = content.products.slice(0, limits.maxProducts)
    .map((/** @type {any} */ raw) => toProduct(raw, limits.maxDescriptionChars))
    .filter((/** @type {Product | null} */ product) => product !== null);
  if (cache.size >= limits.maxCachedQueries) cache.delete(cache.keys().next().value ?? '');
  cache.set(key, { expires: Date.now() + limits.cacheTtlMs, products });
  return products;
}

/**
 * Runs the one tool. With no match it also returns everything the store sells,
 * so the reply can say what exists instead of guessing.
 * @param {unknown} input @param {RuntimeConfig} config @param {string} profileUrl @param {AbortSignal} signal
 */
export async function searchProducts(input, config, profileUrl, signal) {
  const raw = /** @type {any} */ (input)?.query;
  if (typeof raw !== 'string') throw new Error('tool_input');
  const query = raw.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, config.settings.catalog.maxQueryChars);
  const matches = [...await search(query, config, profileUrl, signal)];
  const others = matches.length === 0 && query ? [...await search('', config, profileUrl, signal)] : [];
  // The result size is part of the cost held for a question, so it is a hard cap.
  const listed = matches.length > 0 ? matches : others;
  const encode = () => JSON.stringify(matches.length > 0 || !query
    ? { products: listed }
    : { products: [], note: 'No product matches this query. The store sells only these:', all_products: listed });
  while (listed.length > 0 && encode().length > config.settings.catalog.maxResultChars) listed.pop();
  return { products: listed, result: encode() };
}

/** The profile tells Shopify which capabilities this agent uses: catalog reads only. @param {string} version */
export function agentProfile(version) {
  const capability = [{ version }];
  return {
    ucp: {
      version,
      services: { 'dev.ucp.shopping': [{ version, spec: `https://ucp.dev/${version}/specification/overview`, transport: 'mcp', schema: `https://ucp.dev/${version}/services/shopping/mcp.openrpc.json` }] },
      capabilities: {
        'dev.ucp.shopping.catalog.search': capability,
        'dev.ucp.shopping.catalog.lookup': capability,
        'dev.shopify.catalog': [{ version, extends: ['dev.ucp.shopping.catalog.lookup', 'dev.ucp.shopping.catalog.search'] }],
      },
      payment_handlers: {},
    },
  };
}
