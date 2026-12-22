// Single reader for deployment settings. Tunable values live in
// config/assistant.config.json; per-environment values in wrangler.jsonc vars;
// the provider key is a Worker secret.
import settings from '../config/assistant.config.json' with { type: 'json' };

/** @typedef {typeof settings} Settings */
/** @typedef {{ inputUsdPerMTok: number, outputUsdPerMTok: number, cacheReadUsdPerMTok: number, cacheWriteUsdPerMTok: number }} ModelPrice */
/**
 * @typedef {object} RuntimeConfig
 * @property {Settings} settings
 * @property {boolean} enabled
 * @property {boolean} local
 * @property {string} modelId
 * @property {ModelPrice} price
 * @property {ReadonlySet<string>} allowedOrigins
 * @property {string} catalogUrl
 * @property {string | null} agentProfileUrl
 * @property {string} apiKey
 * @property {string | undefined} providerBaseUrl
 */

const LOOPBACK = new Set(['127.0.0.1', 'localhost']);

/** @param {unknown} raw @param {string} name @param {boolean} local */
function checkedUrl(raw, name, local) {
  let url;
  try {
    url = new URL(String(raw));
  } catch {
    throw new Error(`${name} must be an absolute URL.`);
  }
  const loopback = local && url.protocol === 'http:' && LOOPBACK.has(url.hostname);
  if ((url.protocol !== 'https:' && !loopback) || url.username || url.password || url.hash) {
    throw new Error(`${name} must be an HTTPS URL without credentials.`);
  }
  return url;
}

/**
 * Loopback targets are accepted only when ENVIRONMENT is "local", so a deployed
 * Worker can never be pointed at a stand-in provider or catalog.
 * @param {Record<string, any>} env
 * @returns {RuntimeConfig}
 */
export function readConfig(env) {
  const environment = env.ENVIRONMENT;
  if (environment !== 'production' && environment !== 'local') throw new Error('ENVIRONMENT must be production or local.');
  const local = environment === 'local';
  const modelId = env.MODEL_ID || settings.model.id;
  const price = /** @type {Record<string, ModelPrice>} */ (settings.models)[modelId];
  if (!price) throw new Error('MODEL_ID has no recorded price.');
  const origins = String(env.ALLOWED_ORIGINS || '').split(',').map((value) => value.trim()).filter(Boolean);
  if (origins.length === 0) throw new Error('ALLOWED_ORIGINS is required.');
  const allowedOrigins = new Set(origins.map((value) => {
    const url = checkedUrl(value, 'ALLOWED_ORIGINS', local);
    if (url.origin !== value) throw new Error('ALLOWED_ORIGINS entries must be bare origins.');
    return url.origin;
  }));
  const store = checkedUrl(env.CATALOG_ORIGIN, 'CATALOG_ORIGIN', local);
  if (!local && !store.hostname.endsWith('.myshopify.com')) throw new Error('CATALOG_ORIGIN must be a myshopify.com host.');
  if (!local && env.PROVIDER_BASE_URL) throw new Error('PROVIDER_BASE_URL is local only.');
  return {
    settings,
    enabled: env.ASSISTANT_ENABLED === 'true',
    local,
    modelId,
    price,
    allowedOrigins,
    catalogUrl: new URL(settings.catalog.path, store).href,
    agentProfileUrl: env.AGENT_PROFILE_URL ? checkedUrl(env.AGENT_PROFILE_URL, 'AGENT_PROFILE_URL', local).href : null,
    apiKey: typeof env.ANTHROPIC_API_KEY === 'string' ? env.ANTHROPIC_API_KEY : '',
    providerBaseUrl: env.PROVIDER_BASE_URL ? checkedUrl(env.PROVIDER_BASE_URL, 'PROVIDER_BASE_URL', local).href : undefined,
  };
}
