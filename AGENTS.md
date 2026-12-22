# Kindred Grove — project rules for coding agents

These are the project-specific rules. The maintainer's global engineering rules still apply and are referenced here by number instead of being copied. `CLAUDE.md` imports this file, so both stay consistent.

## What this project is

A native Shopify storefront theme (Liquid Theme Blocks, CSS tokens, vanilla Web Components, no bundler) for a pantry brand, on a Shopify dev store. Shopify owns the backend, cart and checkout; this repository owns presentation, browser behavior, maintained page content and test tooling. Release type and platform limits are in [ARCHITECTURE.md](docs/ARCHITECTURE.md#release-classification-and-constraints).

## Read before nontrivial work (rule 25)

1. This file.
2. `memory/MEMORY.md` — current state and work in flight (private).
3. `TASKS.md` — tracker (private).
4. The relevant part of `PROJECT-DOSSIER.md` (private requirements and architecture owner), then [BUILD-PLAN.md](BUILD-PLAN.md), [ARCHITECTURE.md](docs/ARCHITECTURE.md) and [DESIGN.md](DESIGN.md).

Items 2 and 3 and the dossier are private and absent from a fresh clone. Without them, use the [build plan](BUILD-PLAN.md) for state and the [requirements](docs/PROJECT-REQUIREMENTS.md).

Documents orient; they do not prove current behavior. Trace the affected flow in source and tests before changing it.

## Phase order

The build plan has exactly ten phases and runs them strictly in number order. Do not start a phase before the previous one is closed and reported, and do not reorder or add phases. Collect and verify a phase's owner actions before it starts so it does not stop midway (rule 26).

## Commands

```sh
npm ci --no-audit --no-fund
node --test tests/security/*.test.cjs
npm run lint
npm run test:assistant
shopify theme check --fail-level=error
node --env-file=.env node_modules/@playwright/test/cli.js test tests/e2e --project=chromium
node --env-file=.env node_modules/@playwright/test/cli.js test tests/a11y --project=chromium
pre-commit run --all-files
```

The first test command is the offline security, configuration and public-document suite; run it after every change. Browser commands need the configured target and storefront password from the private environment. There is no bundler, no CSS lint and no type check of theme files; report those gates as absent, never as passed. The assistant service has its own type check, build and tests ([TESTING.md](docs/TESTING.md)). Tool versions are pinned in `scripts/config/toolchain.json`; use that Node version, because the glob form of `node --test` needs Node 21 or newer. The pre-commit Semgrep hook runs Semgrep inside WSL, is configured in `scripts/config/precommit.json`, and blocks the commit whenever Semgrep cannot run.

## Conventions

- Follow the recorded stack and design. Do not substitute a framework, bundler, database, service, pattern or visual style. Propose the change with reasons and trade-offs, record the decision (ADR in `docs/adr/`), and get owner agreement first.
- Add a dependency only for a stated need with no existing equivalent (rule 14). The shipping theme has no runtime dependencies.
- Merchant content lives in Shopify settings; interface text in `locales/`; maintained page content in `content/storefront-pages.json`. Add locale keys for every language together.
- Changeable values have one owner, listed in [CONFIGURATION.md](docs/CONFIGURATION.md). No provider, version, price, timeout, limit or path literal in feature code (rule 12).
- Browser configuration travels as escaped, non-executable template attributes and is validated before use. Escape every value for its real HTML, attribute, URL or script context.
- Use the shared bounded client transport for Shopify requests. Never retry a cart write automatically; after an uncertain outcome, read the cart and reconcile.
- Optional storage or processing stays off until the consent adapter allows that purpose. No telemetry SDK, no customer payloads in logs.
- Web Components clean up listeners and observers on disconnect and tolerate reconnection. Keep native fallbacks, keyboard access, reduced motion and right-to-left support.
- Visual values come from tokens and theme settings. Reuse existing tokens and components before adding new ones; see [DESIGN.md](DESIGN.md).
- Keep theme settings, section and block schemas, locale keys and the client-config payload backward compatible with saved merchant settings, or ship a migration note.
- Public Markdown must not link to private files, and its prose is checked by `tests/security/public-docs.test.cjs` for retired product framing. Write a restricted term only as inline code when it is a real identifier.

## Protected areas

| Area | Rule |
|---|---|
| `my-project-view/` and the client document | Locked. Edit only when the owner explicitly asks for a client document update in the current conversation (rule 6) |
| `CREDENTIALS.md`, `.env*` (except `.env.example`) | Private and ignored. Never print, log, commit or copy values into any other file, argument or URL (rules 8, 12) |
| `PROJECT-DOSSIER.md`, `memory/`, `study/`, `TASKS.md`, `manual-tests/` | Private and ignored. Never stage them or link to them from public files |
| Dossier section 6 (incident log) and `DEFECT-LOG.md` | Append-only. Never delete or rewrite a resolved story |
| `scripts/wholesale-draft-order-worker.js`, `scripts/seed-dev-store.mjs`, `extensions/checkout-trust-badges/` | Retired or inactive source kept as history. Do not reactivate, deploy or give them credentials (ADR-009) |
| `manual-tests/` and `tests/` | Never delete test tooling during cleanup; improve in place (rule 13) |
| `.github/workflows/deploy-*.yml` | Fail closed by design. Do not run them or loosen them |
| Security hooks and scanners | Never disable, suppress, bypass, or exclude source to make a check pass (rule 14) |

## Deployment order (rule 9)

No remote write without the owner's authorization for that specific release.

1. Verify the intended store and the native theme role. A theme name is not a role.
2. Download a snapshot of the remote files to be touched and compare with local.
3. If the remote is ahead, stop and reconcile into local first.
4. Run local gates on a frozen artifact and get a fresh-context review.
5. Upload only the reviewed files to the unpublished target.
6. Pull back and prove exact hash parity.
7. Exercise the real browser flows. An HTTP 200 or a password page is not proof.
8. Publication is a separate, explicit owner decision.

Never replay a deployment, DNS change, form submission or cart write blindly after an interruption; read the checkpoint and the remote state first.

## Gates before saying "done" (rule 15)

- Acceptance criteria written first; every criterion reported as Verified, Failed, Unverified, Deferred or Not applicable.
- Offline suite, Theme Check and the affected browser flows run; skipped or missing gates named.
- Review by a context that did not write the change.
- Escaped defects appended to `DEFECT-LOG.md`; notable work recorded in the dossier, tracker and memory in the same session.
- No claim of secure, compliant, production ready, measured uptime or capacity without evidence for that exact scope (rule 4).

## Money and outside actions (rule 5)

Free and local tools only. Before any step that could cost money (paid API, plan upgrade, card-backed signup, paid monitor, metered inference), stop, state the amount, what it covers and one-time or recurring, and wait for explicit confirmation. Never place a real order, send real messages or submit real personal data in tests.
