# Testing and CI boundaries — Kindred Grove

The sections dated October 2026 and earlier are records of that day. For today's commands and gates, see [Which gates exist](#which-gates-exist) and the commands above it. The offline suite had 152 tests on 2026-12-22.

## Public documentation release verification — 2026-10-08

The full offline security/configuration suite passed 102/102 after adding four public-documentation regressions. Local file links and heading anchors resolve; current landing documentation names password access, Shopify-managed backend ownership and future 1M+/99% objectives. Product framing checks preserve technical identifiers rather than rewriting protocol/evidence labels.

Theme Check reported zero errors and two existing orphan-snippet warnings. Semgrep CE ran 23 applicable rules on 40 tracked frontend/script files with zero findings; public-source and full-history Gitleaks scans found no secrets in their reviewed scope. The installed security hook passed. Fresh-context documentation review returned PASS after correcting stale current-state descriptions, historical ADR claims, a catalog-path description and an anchor regression.

All 154 shipping-source hashes still match the published artifact manifest. No frontend runtime, backend service, dependency or Shopify setting changes are included in this documentation release; the existing authenticated browser evidence below is retained with its original scope. Native theme packaging is verified separately. Standalone type check, JS/CSS lint and bundler build are absent; Bandit is inapplicable to shipping JS/CSS/Liquid. Hosted checks and exact remote source head must be observed after push; prior runs are not evidence for a new commit.

## Verified storefront release — 2026-10-08

The published normal storefront passed **55 browser checks, zero failures, three evidenced skips, zero flaky cases** in a fresh bare-domain Chromium context. An additional real native search/result/mobile-axe check passed **1/1**. The seven canonical pages were checked at 1440/390/320 px for HTTP 200, exact headings, real navigation, body content and reflow; all seven passed axe WCAG checks. Contact/wholesale/newsletter/native checkout controls were inspected without submitting messages, personal data, orders or payments. Cart 0→1→2→0, quiz question/result/reload, native consent, GPC/DNT, film/header and no-JavaScript navigation passed.

Skipped: selected product has fewer than two variants; the active collection has no sort control; the blog has no article to exercise. These are documented catalog limits, not passing flows.

Local gates: 98/98 security/configuration; 29 JavaScript syntax files; Theme Check zero errors/two existing orphan-snippet warnings; native theme package passed. Public-source Gitleaks and Semgrep returned zero findings; installed edit hook and fresh-context reviews passed. No standalone type-checker, JS/CSS linter or bundler-build script exists. Bandit is inapplicable to the non-Python shipping code. No dependencies were added.

All 154 reviewed local, frozen and downloaded live files match exact SHA-256. Native inventory and fresh browser responses confirm the intended theme is live. Existing old live theme is retained for rollback. DNS/TLS/primary domain are connected; Shopify still enforces its partner-development password. No paid plan change was made. Rights/provenance, real-order processing and inbox delivery remain outside this verification.

The first gate caught a regenerated quiz slug and missing cart fallback note; both were fixed before publication. The full rerun then caught two stale test assumptions; corrected tests passed without force clicks or event injection. Historical records below describe prior artifacts.


## Required local regression checks

The theme itself is unbundled. The Node package files provide a test harness;
install its exact dependency tree with the committed lockfile:

```sh
npm ci --no-audit --no-fund
node --test tests/security/*.test.cjs
npm run lint
node scripts/ci/licenses.cjs
shopify theme check --fail-level=error
```

The assistant has its own locked packages. Nothing here contacts a paid service or deploys:

```sh
cd services/assistant
npm ci --no-audit --no-fund
npm run typecheck
npm run build
npm test
cd ../..
npx playwright install chromium   # or set CHROMIUM_PATH to an installed Chromium
npm run test:assistant
```

The same command checks eight whole pages (home and the seven content pages) in English and Arabic, on a desktop and a 360-pixel screen: automated WCAG 2.2 A/AA rules, missing translations, sideways scrolling and script errors. The pages are the theme's own files rendered on this computer, so checkout, search, collections and app markup are not covered, and automated rules do not replace a check with a screen reader.

The assistant's answers are checked separately with the real model, which is billed. See the [service guide](../services/assistant/README.md#evaluation).

### Which gates exist

| Gate | Decision | Reason |
|---|---|---|
| JavaScript lint | Adopted (`npm run lint`) | Correctness rules only. Rules for style are left out, and each switched-off rule states why in `eslint.config.mjs` |
| Type check | Adopted for the assistant service only | It handles money limits and untrusted input. Theme files carry no type annotations, so a checker would mostly report missing types; the behavior tests cover them |
| CSS lint | Not applicable | Theme Check, the token rules in [DESIGN.md](../DESIGN.md) and browser tests cover the known risks; a CSS linter would add style rules nobody asked for |
| Dependency licenses | Adopted | `scripts/config/licenses.json` lists what was reviewed; an unknown license fails |
| Software inventory (SBOM) | On demand | `npm sbom --sbom-format cyclonedx` in the root and in `services/assistant`; both were produced on 2026-12-22 and are not committed because the lockfiles are the source |
| Visual comparison (Percy) | Optional, separate package in `tests/visual` | Its dependencies had 18 known vulnerabilities on 2026-12-22, and it needs an external account |

The commit gate looks for secrets in staged changes only, so before staging, scan the files themselves: `gitleaks dir <path> -c .gitleaks.toml --redact`.

The commit gate scans changed files with Semgrep, and the hosted check scans `assets`, `scripts` and the assistant source with the same rule set. The hosted check has no Bandit step because the shipped code has no Python.

The security suite uses Node's built-in test runner. The Gitleaks configuration
regression test also requires Gitleaks 8.30.1 on `PATH` or `GITLEAKS_BIN` set to
that executable. CI downloads the official Linux x64 archive, verifies its
published SHA-256 recorded in `scripts/config/toolchain.json`, and scans it
before running tests. CI also runs the pinned Semgrep Community Edition
`p/security-audit` rules over `assets/` and `scripts/` with metrics disabled.
This local CE scan is a useful static check but is not the paid Semgrep platform
or a substitute for review. Bandit is not applicable: no Python shipping source
is included in this scan scope, so it is not reported as a passing gate. The
toolchain manifest owns the Node.js, Shopify CLI, Semgrep, and Gitleaks versions.

The CI workflow runs only local regression tests with read-only repository
access on GitHub-hosted runners. It makes no Shopify, Percy, Lighthouse, or other
storefront/API request. Theme Check also runs on PRs and pushes to `main` and
`staging` using the pinned Shopify CLI.

## Storefront test harness

E2E and axe accessibility workflows are manual-only because they create a
temporary Shopify preview theme and require Shopify access credentials. They
fail during preflight when required credentials are absent; they do not report
a successful skip. When run with valid configuration, they push an unpublished
theme, test it, and attempt cleanup. Cleanup is best-effort, so a failed run can
leave a temporary unpublished theme to inspect and remove through Shopify.

The local harness expects `BASE_URL` to be HTTPS (or localhost HTTP), with an
optional same-origin `PREVIEW_URL`. A storefront password, if needed, is passed
as `SHOPIFY_STORE_PASSWORD`. Example target values below are safe example values and
must be replaced with the intended test storefront and preview URL:

```sh
BASE_URL="https://shop.example.test" \
PREVIEW_URL="https://shop.example.test/?preview_theme_id=123" \
npm run test:e2e

# For both suites, configure .env explicitly and load it for each invocation:
node --env-file=.env node_modules/@playwright/test/cli.js test tests/a11y --project=chromium
```

The browser tests do not place orders or submit the wholesale inquiry form.
A cart mutation that does not persist must fail with observed HTTP/UI evidence;
do not turn it into a skip by guessing that bot protection caused it. The final Phase 2 development run passed 41 cases, with zero failures, five
documented skips and no flaky results.
Missing credentials also fail workflow preflight.

## Optional external integrations

Visual regression through Percy and the Shopify Lighthouse audit are manual
workflows. They are absent from the required offline PR checks. Percy requires
an account token and applicable plan entitlement; do not assume it is free.
Lighthouse requires Shopify Dev Dashboard credentials and contacts Shopify's
service. Verify the relevant account terms before manually invoking either
workflow. Missing required credentials fail before the external service call.

## Deploy workflow status

The dev, staging, and production workflow files are manual verification gates,
not functioning deploy pipelines. Each runs local regression/theme checks where
configured and then fails closed because no automated remote-drift comparison
and post-deploy parity proof has been implemented. Production has no `push` or
`publish` command: production writes are disabled. It accepts only an explicit
`production-live` target input.
Do not interpret a manual trigger as deployment authorization or a successful
release.

Before any write workflow is enabled, implement and independently review a
release routine that verifies the exact remote target and baseline, blocks when
remote code is ahead or drift is unexplained, applies reviewed local artifacts,
and proves local/remote parity afterward. A missing baseline or verification
must stop the write.

## GitHub configuration state

`.github/branch-protection.json` is a reference-only proposal; its wrapper fields make it unsuitable as a
direct GitHub API request. It recommends the CI security/config, Theme Check,
and Gitleaks statuses after they have been enabled and observed.
On 2026-09-24, [PR #8](https://github.com/Zahidulislam2222/kindred-grove/pull/8) at source commit `078aae7` passed hosted [Security and config regression](https://github.com/Zahidulislam2222/kindred-grove/actions/runs/35937547220) and [Liquid linting](https://github.com/Zahidulislam2222/kindred-grove/actions/runs/35937547177). Main still requires one approving review; no status contexts are configured as required. Gitleaks remains disabled by inactivity remotely, with source/history/staged scans performed locally. No hosted browser or deployment run was invoked.

## Phase 2 acceptance evidence — 2026-09-24

- Criteria 6/6 met for the reviewed development artifact; independent scoped review accepted.
- Security/configuration: 95/95. Browser E2E plus four base axe routes: 41 passed, 0 failed, 5 skipped, 0 flaky. Separate alternate Quiz/Wholesale functional checks 2/2 and active axe checks 2/2, zero violations.
- Theme Check: 0 errors, 2 existing orphan-snippet warnings. JavaScript syntax, Gitleaks, Semgrep and installed edit-hook checks passed in their recorded scopes. Standalone type-check, JS/CSS lint and bundler-build scripts are absent; Bandit is inapplicable to shipping JS/CSS/Liquid.
- Exact SHA-256 parity across all 150 local, frozen and downloaded development files. No live publication.
- Real flows: cart 0→1→2→0, native consent choices/withdrawal/reload, explicit GPC/DNT emulation, header/video/copy, keyboard/focus, reduced motion, no-JS navigation at 320/390 px, product reflow at 320/370/371/390/1440 px, and five-question Quiz/result collection/reload without answer persistence.

Skips remain explicit: single-variant catalog, canonical Quiz and Wholesale pages returning 404, no article and Shopify-hosted account redirect. Alternate-template checks do not create merchant resources; Quiz used a feature override after native Accept. No screen-reader, complete browser zoom, legal compliance, platform capacity or continuous uptime claim follows from these results. The two hosted source checks above are verified separately; browser evidence remains the development run. The subsequent source/documentation handoff does not implement later engineering milestones.

## Checks before publishing, 2026-12-22

Done by hand in the owner's signed-in desktop Chrome, on the unpublished theme, because the scripted store suites would type the visitor password:

| Flow | Result |
|---|---|
| Cart | Add, increase, gift note, cart page with checkout button, clear; refused adds were simulated in the page and explained |
| Gift note | Two texts typed while a change was being refused: only the newer one was sent, and Shopify kept it |
| Search and sorting | "olive" finds the oil; price sorting reloads the list |
| Quiz | Five questions to a result; no answer stored |
| Privacy | All optional purposes off before a choice and after "Decline all"; no storage key from this theme; the three hosts contacted belong to the store or Shopify |
| Keyboard | See [manual checks](../tests/a11y/MANUAL-CHECKS.md) |

Not covered: a phone or narrow window, other browsers, a screen reader, other markets and languages (Arabic is not switched on in the store), form submission and checkout.

## Checks after publishing, 2026-12-22

On the live theme, in desktop Chrome without a preview setting:

| Check | Result |
|---|---|
| Files | 158 of 158 identical to the reviewed release |
| Cart | 0 → 1 → 2, drawer opened, gift note saved by Shopify, cart cleared |
| Pages | Every address linked from the header, footer and main pages answered without an error |
| Assistant | Not shown, as intended |

Automated totals for this release, on a fresh Windows clone: 152 offline, 112 browser and 49 service tests passed; lint, service types, licenses and the full-history secret scan passed; Theme Check reported 0 errors and 2 known warnings.
