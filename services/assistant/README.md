# Storefront assistant service

A read-only Cloudflare Worker that answers shopper questions for the theme's
assistant panel. Status on 2026-12-22: deployed and tested, with the panel off in
the store. Why it exists and what it may do: [ADR 011](../../docs/adr/011-custom-read-only-storefront-assistant.md).

## Commands

Run these in this folder, with the Node version in `scripts/config/toolchain.json`.

```sh
npm ci --no-audit --no-fund
npm run typecheck
npm run build                    # bundles to dist/ without deploying
npm test                         # rules, then the built Worker in the local runtime
```

From the repository root, `node node_modules/@playwright/test/cli.js test -c playwright.assistant.config.ts`
tests the panel. If the matching browser build is absent, set `CHROMIUM_PATH` to an installed one.

## How a question flows

1. `src/index.js` checks origin, method and the off switch; `src/request.js` checks size and shape.
2. `src/budget-object.js` holds the most the question could cost (`src/ledger.js`), or refuses.
3. `src/chat.js` calls the model, which may ask `src/catalog.js` for products, at most twice.
4. `src/output.js` releases each finished sentence after removing contact details, web
   addresses, unknown links and prices the catalog did not return.
5. The hold is replaced by the real cost and one line of numbers is logged, never message text.

## Changing what it says

Edit `config/system-prompt.md` or the page content, raise `release` in
`config/assistant.config.json`, update the pin in `test/rules.test.mjs`, and
repeat the evaluation.

## Evaluation

`eval/run.mjs` runs the built service with the real model and the store's real
read-only catalog. It is billed, so it refuses to start without `--confirm-cost`
and stops at `--max-usd` (1 by default, and never more than the service's own
daily budget). One full run costs about 0.10 USD with the default model. Answers
are scored afterwards against the fixed criteria; who scored each run is recorded
in ADR 011.

| Option | Values |
|---|---|
| `--suite` | `fixed` (the release thresholds), `held-out` (Arabic, follow-ups, pressure), `planted` (hostile text in a stand-in product) |
| `--model` | any model with a price in `config/assistant.config.json` |
| `--via` | `anthropic` with `ANTHROPIC_API_KEY`, or `openrouter` with `OPENROUTER_API_KEY` |

Both keys are read from the environment of that one command and are never
stored. The router option exists only here, for evaluation: the deployed service
talks to the model's maker directly.

## Release and recovery

Deployment, secrets and rollback each need the owner's approval for that
release, because every answer is billed. In order, from this folder:

```sh
npx wrangler login
npx wrangler deploy --var ASSISTANT_ENABLED:false   # first deploy: reachable, answers nobody
npx wrangler secret put ANTHROPIC_API_KEY           # typed by the owner, never on the command line
npx wrangler deploy                                 # switches it on
```

**Before the panel is switched on in any theme, ask the deployed service for a
product.** This passed on the deployed service on 2026-12-22; the local tests
use Shopify's published example profile. Repeat it after each deployment. If Shopify refuses that
profile, product questions get "cannot check products" and the log shows
`toolError: catalog_rejected`. Switch the service off again in that case.

`npx wrangler deploy --var ASSISTANT_ENABLED:false` also switches a running
service off, but only until the next plain deploy, which reads `wrangler.jsonc`
and switches it on again. To keep it off, set `ASSISTANT_ENABLED` to `"false"`
in that file too. There is no operator on call: the store owner watches cost and
errors, and whoever edits the page content owns what the assistant knows.
 To switch the assistant off, untick it in the theme settings (hides
the panel) or set `ASSISTANT_ENABLED` to anything but `true` (stops all provider
calls). `wrangler rollback` returns to the previous version.

## Reading a failed answer

Each question logs one line with an `outcome` and no visitor text. Visitors only
see that the assistant is unavailable, with the link to the Contact page.

| Outcome | What to do |
|---|---|
| `provider_credit` | The provider account has no credit. Its owner adds some in the provider's billing page |
| `provider_auth` | The key is wrong, revoked or lacks permission |
| `provider_rate_limit` | The account's own rate limit was reached; it clears by itself |
| `provider_rejected` | The request itself was refused; check the last release |
| `answered` with a `toolError` | The product lookup failed, so the visitor was sent to the product pages. `catalog_rejected` means Shopify refused the request or the service's profile |
| `provider_error`, `timeout` | The provider failed or was slow; repeated failures pause the service by themselves |
