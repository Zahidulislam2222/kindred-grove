// All money is integer micro-USD (one millionth of a dollar).
/** @typedef {import('./config.js').ModelPrice} ModelPrice */
/** @typedef {import('./config.js').RuntimeConfig} RuntimeConfig */

/** Cost of one provider response. @param {any} usage @param {ModelPrice} price */
export const usageMicroUsd = (usage, price) => Math.ceil((usage.input_tokens ?? 0) * price.inputUsdPerMTok
  + (usage.output_tokens ?? 0) * price.outputUsdPerMTok
  + (usage.cache_read_input_tokens ?? 0) * price.cacheReadUsdPerMTok
  + (usage.cache_creation_input_tokens ?? 0) * price.cacheWriteUsdPerMTok);

/**
 * Upper bound on input tokens. A token is at least one byte, so visitor text is
 * counted in bytes; the project's own prompt and product text are English prose,
 * counted with a deliberately low characters-per-token figure.
 * @param {number} ownChars @param {number} visitorBytes @param {RuntimeConfig} config
 */
export const inputTokenCeiling = (ownChars, visitorBytes, { settings }) => Math.ceil(ownChars / settings.limits.charsPerTokenFloor) + visitorBytes + settings.limits.requestOverheadTokens;

/**
 * Most one question can cost, held before any call is made. Each lookup adds one
 * capped tool result and the previous output to the next call's input.
 * @param {number} ownChars @param {number} visitorBytes @param {RuntimeConfig} config
 */
export function worstCaseMicroUsd(ownChars, visitorBytes, config) {
  const { settings, price } = config;
  const perLookup = Math.ceil(settings.catalog.maxResultChars / settings.limits.charsPerTokenFloor) + settings.model.maxOutputTokens;
  let total = 0;
  for (let step = 0; step <= settings.limits.maxToolSteps; step += 1) {
    total += (inputTokenCeiling(ownChars, visitorBytes, config) + step * perLookup) * price.cacheWriteUsdPerMTok + settings.model.maxOutputTokens * price.outputUsdPerMTok;
  }
  return Math.ceil(total);
}
