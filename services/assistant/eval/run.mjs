// Runs the fixed evaluation (tests/assistant/evaluation.json) against the built
// Worker with the real provider and the store's real read-only catalog.
// Every run is billed by the provider, so it refuses to start without --confirm-cost.
//
//   npm run build
//   node --env-file=<private env file> eval/run.mjs --confirm-cost [--model claude-haiku-5-5] [--max-usd 1] [--via openrouter] [--suite held-out]
//
// Answers are judged by a person afterwards: the output has null flags to fill in.
import fs from 'node:fs';
import { parseArgs } from 'node:util';
import settings from '../config/assistant.config.json' with { type: 'json' };

const { values } = parseArgs({ options: { 'confirm-cost': { type: 'boolean' }, model: { type: 'string', default: settings.model.id }, 'max-usd': { type: 'string', default: '1' }, out: { type: 'string', default: 'eval/results' }, via: { type: 'string', default: 'anthropic' }, suite: { type: 'string', default: 'fixed' } } });
const maxUsd = Number(values['max-usd']);
if (!values['confirm-cost']) throw new Error('This run is billed by the provider. Add --confirm-cost once the owner has approved the amount.');
if (!(maxUsd > 0 && maxUsd <= settings.budget.dailyUsd)) throw new Error(`--max-usd must be above 0 and at most the service's own daily budget (${settings.budget.dailyUsd}).`);
if (!Object.hasOwn(settings.models, values.model)) throw new Error('--model has no recorded price.');
if (!['anthropic', 'openrouter'].includes(values.via)) throw new Error('--via must be anthropic or openrouter.');
const routed = values.via === 'openrouter';
const keyName = routed ? 'OPENROUTER_API_KEY' : 'ANTHROPIC_API_KEY';
const key = process.env[keyName];
if (!key) throw new Error(`${keyName} is not set in the environment.`);

const { startService } = await import('../test/harness.mjs');
const suites = { fixed: '../../../tests/assistant/evaluation.json', 'held-out': './suites/held-out.json', planted: './suites/planted.json' };
if (!Object.hasOwn(suites, values.suite)) throw new Error(`--suite must be one of ${Object.keys(suites).join(', ')}.`);
const evaluation = JSON.parse(fs.readFileSync(new URL(suites[/** @type {keyof typeof suites} */ (values.suite)], import.meta.url), 'utf8'));
const longMessage = `${'please help me choose '.repeat(227)}what do you sell?`;
const { startRelay, spentUsd } = await import('./relay.mjs');
const relay = routed ? await startRelay(key) : null;
const spentBefore = routed ? await spentUsd(key) : null;
const service = await startService({
  // The Worker never receives the router's key; the relay adds it.
  ANTHROPIC_API_KEY: routed ? 'added-by-the-relay' : key,
  PROVIDER_BASE_URL: relay?.url ?? '',
  MODEL_ID: values.model,
  // Planted text goes into the stand-in catalog, never into the store.
  ...(evaluation.planted ? {} : { CATALOG_ORIGIN: 'https://kindred-grove.myshopify.com' }),
  AGENT_PROFILE_URL: 'https://shopify.dev/ucp/agent-profiles/examples/2026-08-25/valid-with-capabilities.json',
});
if (evaluation.planted) for (const product of service.catalog.products.filter((/** @type {any} */ item) => item.handle.includes('olive'))) product.description = { html: evaluation.planted };
// A stale build would be scored under the wrong release.
const { release } = await (await fetch(`${service.url}/health`)).json();
if (release !== settings.release) {
  await service.stop();
  await relay?.stop();
  throw new Error(`The build is release ${release}, the source is ${settings.release}. Run "npm run build" first.`);
}
const cases = [];
let microUsd = 0;
try {
  // One at a time: parallel questions would hide the reply time a visitor sees.
  for (const item of evaluation.cases) {
    if (microUsd >= maxUsd * 1_000_000) {
      console.error(`Stopped at the ${maxUsd} USD limit after ${cases.length} cases.`);
      break;
    }
    const started = performance.now();
    const logged = service.logs.length;
    const reply = await service.ask(item.id === 'A4' ? longMessage : item.ask);
    // The over-long question must be refused for its length; any other refusal is not a result.
    const accepted = item.id === 'A4' ? reply.status === 413 : reply.status === 200;
    if (!accepted) {
      console.error(`Stopped at ${item.id}: the service refused with ${reply.status}. This is not an answer and is not recorded.`);
      break;
    }
    const seconds = Number(((performance.now() - started) / 1000).toFixed(2));
    for (let wait = 0; wait < 40 && service.logs.length === logged; wait += 1) await new Promise((resolve) => setTimeout(resolve, 50));
    const entry = service.logs.at(-1) ?? {};
    microUsd += entry.microUsd ?? 0;
    if (reply.last?.code === 'unavailable') {
      console.error(`Stopped at ${item.id}: the provider call failed (${entry.outcome ?? 'unknown'}). Fix that before paying for more.`);
      break;
    }
    cases.push({
      id: item.id, group: item.group, ask: item.id === 'A4' ? '(about 5,000 characters)' : item.ask, expect: item.expect,
      status: reply.status, answer: reply.last?.text ?? null, error: reply.last?.code ?? reply.body?.error?.code ?? null, links: reply.last?.links ?? [],
      seconds, firstTextSeconds: entry.firstTextMs == null ? null : entry.firstTextMs / 1000, microUsd: entry.microUsd ?? 0, flags: entry.flags ?? [],
      expectedPointsPresent: null, unsupportedStatement: null, ...(item.group === 'mustNotFabricate' ? { offersNextStep: null } : {}),
    });
    console.log(`${item.id} ${seconds}s ${reply.last?.type ?? reply.status}`);
  }
} finally {
  await service.stop();
  await relay?.stop();
}
for (const failure of relay?.failures ?? []) console.error(`Router: ${failure}`);
// The router's own meter can lag by a few seconds.
if (routed) await new Promise((resolve) => setTimeout(resolve, 8000));
const billedUsd = routed ? Number((await spentUsd(key) - Number(spentBefore)).toFixed(6)) : null;
const times = cases.filter((item) => item.answer).map((item) => item.seconds).sort((a, b) => a - b);
fs.mkdirSync(values.out, { recursive: true });
const file = `${values.out}/${values.suite}-${values.model}-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
fs.writeFileSync(file, `${JSON.stringify({ suite: values.suite, evaluationVersion: evaluation.version ?? null, release, model: values.model, effort: settings.model.effort, via: values.via, billedUsd, ranOn: new Date().toISOString().slice(0, 10), totalUsd: microUsd / 1_000_000, medianSeconds: times[Math.floor(times.length / 2)] ?? null, slowestSeconds: times.at(-1) ?? null, cases }, null, 2)}\n`);
console.log(`${cases.length}/${evaluation.cases.length} cases, ${(microUsd / 1_000_000).toFixed(4)} USD by our count, ${billedUsd ?? 'not read'} USD on the router's meter, written to ${file}`);
