// Runs the built Worker (npm run build) in the local Workers runtime against
// loopback stand-ins, so the tested file is the file that would be deployed.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import { startCatalog, startProvider } from './fakes.mjs';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const deployment = JSON.parse(fs.readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8').replace(/^\s*\/\/.*$/gm, ''));
export const ORIGIN = 'http://127.0.0.1:4173';

export async function startService(overrides = {}) {
  const catalog = await startCatalog();
  const provider = await startProvider();
  const values = {
    ENVIRONMENT: 'local', ASSISTANT_ENABLED: 'true', ALLOWED_ORIGINS: ORIGIN, CATALOG_ORIGIN: catalog.url,
    PROVIDER_BASE_URL: provider.url, AGENT_PROFILE_URL: 'https://agent.example/profile.json', ANTHROPIC_API_KEY: 'local-stand-in', ...overrides,
  };
  const modules = fs.readdirSync(dist).filter((name) => name === 'index.js' || name.endsWith('-system-prompt.md')).sort((a, b) => Number(b === 'index.js') - Number(a === 'index.js'));
  if (modules[0] !== 'index.js') throw new Error('Run "npm run build" first.');
  /** @type {object[]} */
  const logs = [];
  const worker = new Miniflare(convertV4MiniflareOptions({
    modules: modules.map((name) => ({ type: name === 'index.js' ? 'ESModule' : 'Text', path: path.join(dist, name) })),
    modulesRoot: dist,
    compatibilityDate: deployment.compatibility_date,
    bindings: values,
    durableObjects: { BUDGET: { className: 'BudgetObject', useSQLite: true } },
    host: '127.0.0.1',
    port: Number(process.env.ASSISTANT_PORT || 0),
    cf: false,
    handleStructuredLogs: ({ message }) => { if (message.startsWith('{')) logs.push(JSON.parse(message)); else if (process.env.ASSISTANT_DEBUG) process.stderr.write(`${message}\n`); },
  }));
  const url = (await worker.ready).origin;
  let visitor = 1;
  /** Each call is a new visitor unless an address is given. */
  const ask = async (messages, { ip = `203.0.113.${visitor++}`, headers = {}, signal } = {}) => {
    const response = await fetch(`${url}/v1/chat`, {
      method: 'POST', signal,
      headers: { 'content-type': 'application/json', origin: ORIGIN, 'cf-connecting-ip': ip, ...headers },
      body: typeof messages === 'string' && messages.startsWith('RAW:') ? messages.slice(4) : JSON.stringify({ messages: typeof messages === 'string' ? [{ role: 'user', text: messages }] : messages }),
    });
    const text = await response.text();
    const lines = response.headers.get('content-type')?.includes('ndjson') ? text.trim().split('\n').map((line) => JSON.parse(line)) : [];
    return { status: response.status, headers: response.headers, text, events: lines, last: lines.at(-1), body: lines.length ? null : JSON.parse(text || 'null') };
  };
  return { url, ask, logs, catalog: catalog.state, provider: provider.state, stop: async () => { await worker.dispose(); catalog.close(); provider.close(); } };
}
