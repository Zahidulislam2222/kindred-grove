# Contributing

This repository contains the published Kindred Grove Shopify theme, native content definitions and its test tooling. Visitors use a separately shared storefront password; Shopify manages the commerce backend. Read [BUILD-PLAN.md](BUILD-PLAN.md) for the active milestone and [ARCHITECTURE.md](docs/ARCHITECTURE.md) for service boundaries. Do not infer deployment status from a branch or theme name.

## Setup

Until [PR #8](https://github.com/Zahidulislam2222/kindred-grove/pull/8) is merged, current work is on the branch `feat/grove-journey-preview`; `main` is older and lacks most of the tests described here. Never push to `main` directly: its old workflow can write to the live theme.

Install Git, [Node.js](https://nodejs.org/en/download) and the tools below, in the versions listed in `scripts/config/toolchain.json`. [Gitleaks](https://github.com/gitleaks/gitleaks/releases) is a downloaded program; one offline test fails without it:

```sh
npm install --global "@shopify/cli@4.8.1"
gitleaks version   # from https://github.com/gitleaks/gitleaks/releases, on PATH or named by GITLEAKS_BIN
pipx install bandit
pipx install pre-commit
pre-commit install
```

The commit hook also runs Semgrep. On Windows it runs inside the WSL distribution named in `scripts/config/precommit.json` (install it there with `pipx install semgrep==1.168.0`). If Semgrep cannot run, the commit is blocked on purpose.

Then install the locked test packages:

```sh
git switch feat/grove-journey-preview
npm ci --no-audit --no-fund
npx playwright install chromium   # the assistant tests can use CHROMIUM_PATH instead
cp .env.example .env
```

The offline tests, lint and `npm run test:assistant` need no `.env` and no store. Only tests against a real store do. The store address, theme IDs and visitor password come from the repository owner, privately. There is no offline preview of the whole shop.

Fill only the inputs needed for the intended task. Load environment variables explicitly; `.env` is not automatically loaded by every CLI. See [CONFIGURATION.md](docs/CONFIGURATION.md) and [TESTING.md](docs/TESTING.md). Never put credential values into source, command arguments, screenshots or public logs.

Before a Shopify write, obtain the native theme inventory and a remote snapshot, identify the exact target and compare it with the known baseline. Reconcile unexplained remote changes locally before editing or uploading. A development watcher uploads edits automatically; use it only when that behavior is intended. Integration review uses a frozen artifact, followed by a fresh drift check, upload and pulled hash comparison.

## Change and review workflow

1. Write concrete acceptance criteria before nontrivial implementation.
2. Keep a feature/fix scoped to a reviewable branch. Preserve unrelated local work.
3. Implement the smallest change, using existing configuration and native platform boundaries.
4. Run relevant tests, Theme Check, secret scanning, static analysis and the actual CLI/HTTP/browser flow. Report missing gates and skipped tests separately from passes.
5. Obtain an independent review against the criteria. Record any escaped defect and the gate added to catch it.
6. Deploy only the reviewed artifact after target/drift validation; prove pulled parity afterward.

Use a concise PR title and description explaining the resulting behavior, evidence and remaining limitations. Screenshots from local Playwright are sufficient for visual review; no paid integration is required. Conventional commit names are useful, but do not invent an AI model attribution or imply a human reviewed a change when they did not.

## Local gates

```sh
node --test tests/security/*.test.cjs
npm run lint
node scripts/ci/licenses.cjs
npm run test:assistant
shopify theme check --fail-level=error
node --env-file=.env node_modules/@playwright/test/cli.js test tests/e2e --project=chromium
node --env-file=.env node_modules/@playwright/test/cli.js test tests/a11y --project=chromium
```

The browser commands require the explicitly configured target and, where applicable, password. Scanner tests require the pinned Gitleaks binary on `PATH` or via `GITLEAKS_BIN`. Tests must not submit real personal information, place orders or invoke paid services.

JavaScript lint exists; there is no CSS lint, no type check of theme files and no bundler build. [TESTING.md](docs/TESTING.md#which-gates-exist) gives the reasons. Theme Check validates Liquid; it does not replace browser behavior or security review. Current warnings and actual results belong in the change report. Documentation-only changes need link/content/secret verification, not an invented runtime test result. Workflow changes need workflow-specific validation and must not be called hosted CI passes until run remotely.

## Code conventions

- Keep merchant content in Shopify settings and interface messages in locale JSON. Add corresponding locale keys together.
- Escape each value for its actual HTML, attribute, URL or JavaScript context. Serialize browser data into escaped non-executable templates and validate it before use.
- Use the shared bounded client transport for additive Shopify requests. Pass locale-aware route data from Shopify. Never retry a cart mutation automatically after an uncertain outcome.
- Web Components must clean up listeners, observers and nonessential reads on disconnection and tolerate reconnection.
- Show safe localized failures. Do not send customer payloads or raw errors to a telemetry SDK. Optional collection requires the explicit privacy boundary and applicable consent.
- Preserve legacy safeguards, native fallbacks, keyboard access, reduced motion and direction-aware CSS. Color/spacing/motion decisions belong in the existing token/settings layer.
- Add genuine CI regression tests under the existing `tests/` conventions. Personal diagnostic scripts remain in a separate ignored project folder. Improve existing test tools in place; do not delete them during cleanup.

## Release and hosted CI status

Current native protection check, 2026-10-08: main requires one approving review and linear history; no named status contexts are required. The current public refresh preserves these rules. Source publication uses the reviewed feature branch and existing PR; it does not bypass approval or deploy the theme. Documentation regressions now verify links/heading anchors, current access/backend descriptions and maintained project language. Include these checks in the full offline security suite.

Local release workflow files currently fail closed before writes; releases follow the reviewed manual procedure in [OPERATIONS.md](docs/OPERATIONS.md#release-and-rollback-commands). The old default-branch production workflow still permits automatic live writes until the replacement is reviewed and merged; do not run it. The latest repository inspection found no required `main` status contexts and an inactive Gitleaks workflow; the checked-in branch-protection file is a reference, not evidence of enforcement.

On 2026-09-24, [PR #8](https://github.com/Zahidulislam2222/kindred-grove/pull/8) at source commit `078aae7` passed hosted [Security and config regression](https://github.com/Zahidulislam2222/kindred-grove/actions/runs/35937547220) and [Liquid linting](https://github.com/Zahidulislam2222/kindred-grove/actions/runs/35937547177). Main still requires one approving review; no status contexts are configured as required. Gitleaks remains disabled by inactivity remotely, with source/history/staged scans performed locally. No hosted browser or deployment run was invoked.

Follow [TESTING.md](docs/TESTING.md) and [OPERATIONS.md](docs/OPERATIONS.md). Remote protection, reviewer requirements and workflow execution must be verified before claiming they are active. Optional Percy/Lighthouse integrations remain outside the required offline gate and must not be enabled without checking entitlement and cost.
