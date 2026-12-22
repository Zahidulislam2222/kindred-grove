// Free, read-only check: the built Worker, a stand-in provider, and the store's
// real product catalog. Shows that live lookups work without a store credential.
import { startService } from '../test/harness.mjs';

const service = await startService({
  CATALOG_ORIGIN: 'https://kindred-grove.myshopify.com',
  AGENT_PROFILE_URL: 'https://shopify.dev/ucp/agent-profiles/examples/2026-08-25/valid-with-capabilities.json',
});
try {
  for (const question of ['olive oil', 'dates', 'snowboard']) {
    const started = performance.now();
    const reply = await service.ask(question);
    console.log(`${question}: ${Math.round(performance.now() - started)} ms`, JSON.stringify(reply.last));
  }
} finally {
  await service.stop();
}
