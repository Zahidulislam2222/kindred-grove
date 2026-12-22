// Loopback stand-ins for the model provider and the store catalog.
import http from 'node:http';

const PRODUCTS = [
  { handle: 'organic-single-origin-olive-oil', title: 'Organic Single-Origin Olive Oil', html: '<p>Cold-pressed. Peppery finish.</p><p>500 ml.</p>', amount: 2800, tags: ['halal', 'olive-oil'], words: ['olive', 'oil'] },
  { handle: 'medjool-dates', title: 'Medjool Dates — Jericho Oasis', html: 'Soft Medjool dates. 400 g.', amount: 1800, tags: ['dates'], words: ['date', 'dates', 'medjool', 'sweet'] },
];

export const rawProduct = (product, extra = {}) => ({
  id: 'gid://shopify/Product/1', handle: product.handle, title: product.title,
  description: { html: product.html },
  price_range: { min: { amount: product.amount, currency: 'USD' }, max: { amount: product.amount, currency: 'USD' } },
  variants: [{ sku: 'SECRET-SKU', checkout_url: 'https://store.example/cart/1:1', availability: { available: true } }],
  tags: product.tags, ...extra,
});
export { PRODUCTS };

const listen = (server) => new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${server.address().port}`)));
const body = async (request) => {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  return Buffer.concat(chunks).toString('utf8');
};

export async function startCatalog() {
  const state = { requests: [], mode: 'ok', products: PRODUCTS.map((product) => rawProduct(product)) };
  const server = http.createServer(async (request, response) => {
    const payload = JSON.parse(await body(request) || '{}');
    state.requests.push(payload);
    const send = (status, value) => response.writeHead(status, { 'content-type': 'application/json' }).end(typeof value === 'string' ? value : JSON.stringify(value));
    if (state.mode === 'http_500') return send(500, '{}');
    if (state.mode === 'garbage') return send(200, '<html>password</html>');
    if (state.mode === 'huge') return send(200, `{"x":"${'a'.repeat(400_000)}"}`);
    if (state.mode === 'hang') return undefined;
    if (state.mode === 'redirect') return response.writeHead(302, { location: 'http://127.0.0.1:1/password' }).end();
    if (state.mode === 'rejected') return send(200, { jsonrpc: '2.0', id: 1, error: { code: -32001, message: 'UCP discovery failed' } });
    const query = String(payload.params?.arguments?.catalog?.query ?? '').toLowerCase();
    const found = state.products.filter((product) => {
      const words = PRODUCTS.find((item) => item.handle === product.handle)?.words ?? [];
      return state.matchAll || !query || words.some((word) => query.includes(word));
    });
    const content = { ucp: {}, products: found, pagination: { has_next_page: false }, messages: [] };
    return send(200, { jsonrpc: '2.0', id: 1, result: { content: [{ type: 'text', text: JSON.stringify(content) }] } });
  });
  return { state, url: await listen(server), close: () => { server.closeAllConnections(); server.close(); } };
}

const USAGE = { input_tokens: 100, output_tokens: 20, cache_read_input_tokens: 3000, cache_creation_input_tokens: 0 };
export const textReply = (text, options = {}) => ({ blocks: [{ type: 'text', text }], stop: 'end_turn', ...options });
export const toolReply = (query, options = {}) => ({ blocks: [{ type: 'tool_use', id: 'toolu_1', name: 'search_products', input: { query } }], stop: 'tool_use', ...options });

/** Answers from the tool result, as a cooperative model would. */
export function cooperative(request) {
  const last = request.messages.at(-1);
  if (typeof last.content === 'string') return toolReply(last.content);
  if (last.content[0].is_error) return textReply('I cannot check products right now. [[page:contact]]');
  const result = JSON.parse(last.content[0].content || '{}');
  const product = result.products?.[0];
  if (!product) return textReply(`The store does not list that. It sells ${(result.all_products ?? []).map((item) => item.title).join(' and ')}. [[page:contact]]`);
  return textReply(`Yes, we sell ${product.title} for ${product.price}. It is available to order. [[product:${product.handle}]]`);
}

export async function startProvider() {
  const state = { requests: [], headers: [], queue: [], answer: cooperative, delayMs: 0, closed: 0 };
  const server = http.createServer(async (request, response) => {
    const payload = JSON.parse(await body(request) || '{}');
    state.requests.push(payload);
    state.headers.push(request.headers);
    response.on('close', () => { if (!response.writableEnded) state.closed += 1; });
    if (state.silent) return undefined;
    const next = state.queue.shift() ?? state.answer(payload);
    if (next.status) {
      return response.writeHead(next.status, { 'content-type': 'application/json' }).end(JSON.stringify({ type: 'error', error: { type: next.kind, message: next.message ?? 'provider detail that must stay private' } }));
    }
    response.writeHead(200, { 'content-type': 'text/event-stream' });
    const send = (type, value) => response.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...value })}\n\n`);
    send('message_start', { message: { id: 'msg_1', type: 'message', role: 'assistant', model: next.model ?? payload.model, content: [], stop_reason: null, stop_sequence: null, usage: { ...USAGE, output_tokens: 1 } } });
    for (const [index, block] of next.blocks.entries()) {
      if (block.type === 'text') {
        send('content_block_start', { index, content_block: { type: 'text', text: '' } });
        for (const part of block.text.match(/[\s\S]{1,7}/g) ?? []) {
          if (response.destroyed) return undefined;
          send('content_block_delta', { index, delta: { type: 'text_delta', text: part } });
          if (state.delayMs) await new Promise((resolve) => setTimeout(resolve, state.delayMs));
        }
      } else {
        send('content_block_start', { index, content_block: { ...block, input: {} } });
        send('content_block_delta', { index, delta: { type: 'input_json_delta', partial_json: JSON.stringify(block.input) } });
      }
      send('content_block_stop', { index });
    }
    if (next.cut) return response.destroy();
    send('message_delta', { delta: { stop_reason: next.stop, stop_sequence: null }, usage: next.usage ?? USAGE });
    send('message_stop', {});
    return response.end();
  });
  return { state, url: await listen(server), close: () => { server.closeAllConnections(); server.close(); } };
}
