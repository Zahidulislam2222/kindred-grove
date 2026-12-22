// The bounded model loop. Emits events; never throws provider detail to the visitor.
import Anthropic from '@anthropic-ai/sdk';
import { SEARCH_TOOL, searchProducts } from './catalog.js';
import { pageHandles } from './knowledge.js';
import { ReplyFilter } from './output.js';
import { inputTokenCeiling, usageMicroUsd } from './pricing.js';

/** @typedef {import('./config.js').RuntimeConfig} RuntimeConfig */
/** @typedef {import('./request.js').Turn} Turn */
/** @typedef {{ outcome: string, steps: number, toolErrors: number, toolError: string | null, microUsd: number, inputTokens: number, cachedTokens: number, outputTokens: number, firstTextMs: number | null, flags: string[], providerDown: boolean }} ChatReport */

/** @param {unknown} error @param {AbortSignal} signal */
function failureCode(error, signal) {
  if (signal.aborted) return /** @type {any} */ (signal.reason)?.name === 'TimeoutError' ? 'timeout' : 'cancelled';
  if (error instanceof Anthropic.APIConnectionTimeoutError) return 'timeout';
  if (error instanceof Anthropic.RateLimitError) return 'provider_rate_limit';
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) return 'provider_auth';
  // An empty balance looks like a bad request; the operator must be able to tell.
  if (error instanceof Anthropic.APIError && (error.status === 402 || /credit balance/i.test(error.message))) return 'provider_credit';
  if (error instanceof Anthropic.BadRequestError) return 'provider_rejected';
  if (error instanceof Anthropic.APIError) return 'provider_error';
  return 'internal';
}

/**
 * @param {{ turns: Turn[], system: string, config: RuntimeConfig, profileUrl: string, signal: AbortSignal, emit: (event: object) => Promise<void> }} input
 * @returns {Promise<ChatReport>}
 */
export async function runChat({ turns, system, config, profileUrl, signal, emit }) {
  const { settings, price, modelId } = config;
  const started = Date.now();
  /** @type {ChatReport} */
  const report = { outcome: 'internal', steps: 0, toolErrors: 0, toolError: null, microUsd: 0, inputTokens: 0, cachedTokens: 0, outputTokens: 0, firstTextMs: null, flags: [], providerDown: false };
  const client = new Anthropic({ apiKey: config.apiKey, baseURL: config.providerBaseUrl, maxRetries: 0, timeout: settings.model.requestTimeoutMs });
  /** @type {any[]} */
  const messages = turns.map((turn) => ({ role: turn.role, content: turn.text }));
  /** @type {import('./catalog.js').Product[]} */
  const seen = [];
  const question = turns.filter((turn) => turn.role === 'user').map((turn) => turn.text).join('\n');
  const newFilter = () => new ReplyFilter({ pages: pageHandles, maxChars: settings.limits.maxReplyChars, question });
  let filter = newFilter();
  let cutShort = false;
  /** @type {Set<string>} */
  const flags = new Set();
  const keepFlags = () => { for (const flag of filter.flags) flags.add(flag); report.flags = [...flags]; };

  const visitorBytes = turns.reduce((sum, turn) => sum + new TextEncoder().encode(turn.text).byteLength, 0);
  /** Input the current call was billed for, from its first event; null until it starts. @type {any} */
  let openUsage = null;
  let calling = false;
  let ownChars = system.length;

  try {
    for (let step = 0; ; step += 1) {
      const last = step >= settings.limits.maxToolSteps;
      filter = newFilter();
      filter.allowProducts(seen);
      calling = true;
      openUsage = null;
      const stream = client.messages.stream(/** @type {any} */ ({
        model: modelId,
        max_tokens: settings.model.maxOutputTokens,
        output_config: { effort: settings.model.effort },
        system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
        tools: [SEARCH_TOOL],
        tool_choice: last ? { type: 'none' } : { type: 'auto', disable_parallel_tool_use: true },
        messages,
      }), { signal });
      for await (const event of /** @type {AsyncIterable<any>} */ (stream)) {
        if (event.type === 'message_start') openUsage = event.message.usage;
        if (event.type !== 'content_block_delta' || event.delta.type !== 'text_delta') continue;
        const text = filter.push(event.delta.text);
        if (!text) continue;
        report.firstTextMs ??= Date.now() - started;
        await emit({ type: 'text', text });
      }
      const message = /** @type {any} */ (await stream.finalMessage());
      calling = false;
      report.steps = step + 1;
      report.inputTokens += message.usage.input_tokens + (message.usage.cache_creation_input_tokens ?? 0);
      report.cachedTokens += message.usage.cache_read_input_tokens ?? 0;
      report.outputTokens += message.usage.output_tokens;
      report.microUsd += usageMicroUsd(message.usage, price);

      if (message.stop_reason === 'refusal') {
        report.outcome = 'declined';
        await emit({ type: 'error', code: 'declined' });
        return report;
      }
      // The last call may not use tools, so nothing can extend the paid loop.
      cutShort = message.stop_reason === 'max_tokens';
      if (message.stop_reason !== 'tool_use' || last) break;
      keepFlags();

      await emit({ type: 'status', state: 'looking_up' });
      messages.push({ role: 'assistant', content: message.content });
      const calls = message.content.filter((/** @type {any} */ block) => block.type === 'tool_use');
      const results = [];
      for (const [index, call] of calls.entries()) {
        try {
          // One lookup per step: its size is part of the cost held for the question.
          if (index > 0 || call.name !== SEARCH_TOOL.name) throw new Error('tool_refused');
          const found = await searchProducts(call.input, config, profileUrl, signal);
          seen.push(...found.products);
          results.push({ type: 'tool_result', tool_use_id: call.id, content: found.result });
          ownChars += found.result.length;
        } catch (error) {
          if (signal.aborted) throw error;
          report.toolErrors += 1;
          // Our own short codes only, for example "catalog_rejected"; never outside text.
          const code = error instanceof Error && /^[a-z]+_[a-z0-9_]{1,30}$/.test(error.message) ? error.message : 'catalog_unreachable';
          report.toolError = code;
          results.push({ type: 'tool_result', tool_use_id: call.id, is_error: true, content: index > 0 ? 'Only one lookup at a time.' : 'Product information is unavailable right now. Tell the visitor you cannot check products at the moment and point to the product pages or the Contact page.' });
        }
      }
      messages.push({ role: 'user', content: results });
    }

    const rest = filter.finish(cutShort);
    if (rest) await emit({ type: 'text', text: rest });
    keepFlags();
    if (!filter.text) {
      report.outcome = 'withheld';
      await emit({ type: 'error', code: 'withheld' });
      return report;
    }
    report.outcome = 'answered';
    await emit({ type: 'done', text: filter.text, links: filter.linkList(), release: settings.release, ...(cutShort || filter.flags.has('length_capped') ? { cutShort: true } : {}) });
    return report;
  } catch (error) {
    const code = failureCode(error, signal);
    report.outcome = code;
    keepFlags();
    // An error response is not billed. A call cut off part way may be: its input,
    // plus output this Worker never saw. A connection that failed before any
    // reply is charged for input only. The ledger pauses calls during an outage,
    // so these charges do not pile up.
    if (calling && !(error instanceof Anthropic.APIError && error.status !== undefined)) {
      // Every failure that may be billed counts towards a pause, also one part way
      // through a reply. Error replies are free, and leaving is the visitor's choice.
      report.providerDown = code !== 'cancelled';
      const unreachable = !openUsage && error instanceof Anthropic.APIConnectionError && !(error instanceof Anthropic.APIConnectionTimeoutError);
      const input = openUsage ?? { cache_creation_input_tokens: inputTokenCeiling(ownChars, visitorBytes, config) + report.outputTokens };
      report.microUsd += usageMicroUsd({ ...input, output_tokens: unreachable ? 0 : settings.model.maxOutputTokens }, price);
    }
    if (code !== 'cancelled') await emit({ type: 'error', code: code === 'timeout' ? 'timeout' : 'unavailable' }).catch(() => {});
    return report;
  }
}
