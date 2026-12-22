import instructions from '../config/system-prompt.md';
import { agentProfile } from './catalog.js';
import { runChat } from './chat.js';
import { readConfig } from './config.js';
import { buildSystemPrompt } from './knowledge.js';
import { worstCaseMicroUsd } from './pricing.js';
import { readTurns, RequestError } from './request.js';

export { BudgetObject } from './budget-object.js';

const PROFILE_PATH = '/ucp/agent-profile.json';
const system = buildSystemPrompt(instructions);

const BASE_HEADERS = {
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'content-security-policy': "default-src 'none'; frame-ancestors 'none'",
};

/** @param {unknown} body @param {number} status @param {Record<string, string>} [headers] */
const json = (body, status, headers = {}) => new Response(JSON.stringify(body), {
  status,
  headers: { ...BASE_HEADERS, 'content-type': 'application/json; charset=utf-8', ...headers },
});

/** Records outcomes and numbers only. Message text never reaches this function. @param {object} entry */
const record = (entry) => console.log(JSON.stringify(entry));

/** @param {Request} request @param {any} env @param {any} ctx @param {import('./config.js').RuntimeConfig} config */
async function chat(request, env, ctx, config) {
  const requestId = crypto.randomUUID();
  const started = Date.now();
  const origin = request.headers.get('origin') || '';
  if (!config.allowedOrigins.has(origin)) {
    record({ event: 'chat', requestId, outcome: 'origin_refused' });
    return json({ error: { code: 'origin_not_allowed' } }, 403);
  }
  const cors = { 'access-control-allow-origin': origin, 'access-control-expose-headers': 'x-request-id, retry-after', vary: 'Origin', 'x-request-id': requestId };
  /** @param {number} status @param {string} code @param {Record<string, string>} [extra] */
  const refuse = (status, code, extra = {}, reason = code) => {
    record({ event: 'chat', requestId, outcome: code, reason, ms: Date.now() - started });
    return json({ error: { code } }, status, { ...cors, ...extra });
  };
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: { ...BASE_HEADERS, ...cors, 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400' } });
  }
  if (request.method !== 'POST') return refuse(405, 'invalid_request', { allow: 'POST, OPTIONS' });
  if (!config.enabled || !config.apiKey) return refuse(503, 'unavailable', {}, 'switched_off');

  let turns;
  try {
    turns = await readTurns(request, config.settings.limits);
  } catch (error) {
    if (error instanceof RequestError) return refuse(error.status, error.code);
    return refuse(400, 'invalid_request');
  }

  const ledger = env.BUDGET.get(env.BUDGET.idFromName('service'));
  const visitorBytes = turns.reduce((sum, turn) => sum + new TextEncoder().encode(turn.text).byteLength, 0);
  const held = worstCaseMicroUsd(system.length, visitorBytes, config);
  let hold;
  try {
    hold = await ledger.reserve(request.headers.get('cf-connecting-ip') || 'unknown', held);
  } catch {
    // Without a working budget check nothing may be spent.
    return refuse(503, 'unavailable', {}, 'ledger_error');
  }
  if (!hold.ok) {
    const status = hold.code === 'visitor_limit' ? 429 : 503;
    return refuse(status, hold.code === 'visitor_limit' ? 'visitor_limit' : 'unavailable', { 'retry-after': String(hold.retryAfterSeconds), 'x-assistant-reason': hold.code }, hold.code);
  }

  const profileUrl = config.agentProfileUrl ?? new URL(PROFILE_PATH, request.url).href;
  const gone = new AbortController();
  request.signal?.addEventListener('abort', () => gone.abort(), { once: true });
  const signal = AbortSignal.any([gone.signal, AbortSignal.timeout(config.settings.limits.totalTimeoutMs)]);
  const { readable, writable } = new TransformStream();
  const writer = writable.getWriter();
  writer.closed.catch(() => gone.abort());
  const encoder = new TextEncoder();
  /** @param {object} event */
  const emit = (event) => writer.write(encoder.encode(`${JSON.stringify(event)}\n`));

  // A visitor who leaves is only noticed when something is written, so write often.
  const heartbeat = setInterval(() => { emit({ type: 'ping' }).catch(() => gone.abort()); }, config.settings.limits.heartbeatMs);

  ctx.waitUntil((async () => {
    const report = await runChat({ turns, system, config, profileUrl, signal, emit });
    clearInterval(heartbeat);
    await writer.close().catch(() => {});
    const today = await ledger.settle(hold.id, report.microUsd, report.providerDown ? true : report.steps > 0 ? false : null).catch(() => null);
    record({ event: 'chat', requestId, ms: Date.now() - started, release: config.settings.release, model: config.modelId, ...report, dayRequests: today?.requests ?? null, dayMicroUsd: today?.micro_usd ?? null });
  })());
  return new Response(readable, { headers: { ...BASE_HEADERS, ...cors, 'content-type': 'application/x-ndjson; charset=utf-8' } });
}

export default {
  /** @param {Request} request @param {any} env @param {any} ctx */
  async fetch(request, env, ctx) {
    let config;
    try {
      config = readConfig(env);
    } catch (error) {
      record({ event: 'config', outcome: 'invalid', reason: error instanceof Error ? error.message : 'unknown' });
      return json({ error: { code: 'unavailable' } }, 503);
    }
    const { pathname } = new URL(request.url);
    if (pathname === '/v1/chat') return chat(request, env, ctx, config);
    if (request.method !== 'GET' && request.method !== 'HEAD') return json({ error: { code: 'not_found' } }, 404);
    if (pathname === '/health') {
      const ready = config.enabled && config.apiKey !== '';
      return json({ status: ready ? 'ready' : 'disabled', release: config.settings.release }, 200);
    }
    if (pathname === PROFILE_PATH) return json(agentProfile(config.settings.catalog.protocolVersion), 200, { 'cache-control': 'public, max-age=3600' });
    return json({ error: { code: 'not_found' } }, 404);
  },
};
