// Lets the evaluation use an OpenRouter key when the Anthropic account cannot be
// used. It changes only the address, the key and the model's name, so the Worker
// under test is exactly the one that would be deployed. Evaluation only: visitor
// questions never go this way.
import http from 'node:http';
import { Readable } from 'node:stream';

const ORIGIN = 'https://openrouter.ai';

/** "claude-opus-5-6" is called "anthropic/claude-opus-5.6" there. @param {string} model */
export const routerName = (model) => `anthropic/${model.replace(/-(\d+)-(\d+)$/, '-$1.$2')}`;

/** Total the key has spent, in USD, as the account itself reports it. @param {string} key */
export async function spentUsd(key) {
  const response = await fetch(`${ORIGIN}/api/v1/key`, { headers: { authorization: `Bearer ${key}` } });
  if (!response.ok) throw new Error(`The key was refused with ${response.status}.`);
  return Number((await response.json()).data.usage);
}

/** @param {string} key */
export async function startRelay(key) {
  const failures = [];
  const server = http.createServer(async (request, response) => {
    try {
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      const abort = new AbortController();
      response.on('close', () => abort.abort());
      const answer = await fetch(`${ORIGIN}/api/v1/messages`, {
        method: 'POST', signal: abort.signal,
        headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json', 'anthropic-version': String(request.headers['anthropic-version'] ?? '2023-06-01') },
        // Only the model's own maker may answer, never a cheaper stand-in.
        body: JSON.stringify({ ...body, model: routerName(body.model), provider: { only: ['anthropic'], allow_fallbacks: false } }),
      });
      if (!answer.ok) failures.push(`${answer.status} ${(await answer.clone().text()).replaceAll(key, '[key]').slice(0, 300)}`);
      response.writeHead(answer.status, { 'content-type': answer.headers.get('content-type') ?? 'application/json' });
      if (answer.body) Readable.fromWeb(/** @type {any} */ (answer.body)).on('error', () => response.destroy()).pipe(response);
      else response.end();
    } catch {
      response.destroy();
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(undefined)));
  const { port } = /** @type {import('node:net').AddressInfo} */ (server.address());
  return { url: `http://127.0.0.1:${port}`, failures, stop: () => new Promise((resolve) => { server.closeAllConnections(); server.close(resolve); }) };
}
