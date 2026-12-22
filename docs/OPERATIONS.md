# Availability, incident response and recovery

Status: 99% is a proposed per-path service objective. Probe and report tools exist and a local restore was rehearsed on 2026-12-22. A restore on an unpublished Shopify theme was timed the same day. Continuous monitoring and an accountable on-call rotation are not yet in place or verified. Documentation reviewed 2026-12-22; dated measurements keep their dates.

This runbook describes future operating practice for the Shopify storefront. Shopify hosts core theme rendering, cart and checkout services; the merchant owns store configuration, commerce operations and provider relationships. The theme team can observe and reduce client-side failures, but cannot promise or directly repair Shopify platform availability. This document is not an SLA, staffed support commitment or claim of measured uptime.

## Proposed service objective and indicators

Adopt a 99% good-event target over a rolling 30-day window separately for browsing, cart and checkout navigation after the merchant names an accountable owner and approves measurement coverage. Google SRE recommends defining an SLI as good events divided by eligible total events, then using the resulting error budget to make operational decisions. Missing telemetry is unknown, not a good event. [Google SRE Workbook: implementing SLOs](https://sre.google/workbook/implementing-slos/).

| Path SLI | A good event means | Failure examples |
|---|---|---|
| Browsing | An eligible observation reaches the intended storefront over valid TLS, renders actual page/product content for the requested market, and the browser can use primary navigation. A 200 response alone is insufficient. | Wrong theme/market, password/challenge/error HTML, blank or unusable product content, TLS failure, navigation failure, timeout. |
| Cart | An isolated, empty test context can add one known available test variant, read the expected item/quantity, and clear that same cart without duplicate mutation. | Add not persisted, wrong quantity, ambiguous result not reconciled, remove/clear failure, wrong storefront or market. |
| Checkout navigation | A cart with a test item can navigate to a genuine Shopify-hosted checkout without submitting customer or payment data or placing an order. This measures navigation only, not payment authorization or completed purchases. | Dead end, invalid checkout route, error/challenge page, navigation timeout. |

Calculate event SLI as `good eligible observations / all eligible observations`. Keep an end-to-end view that includes Shopify and other dependencies; add separately attributed theme/platform/provider breakdowns for diagnosis rather than excluding dependency errors. Report the event denominator, observation schedule, actual received count and missing count. Use a separate latency SLI such as “good requests completing within a reviewed threshold / eligible requests”; do not silently mix latency targets into availability after collection starts.

At 99% continuous-time availability over 30 days, the illustrative time allowance is 432 minutes (7 hours 12 minutes). A request/event error budget is separately `eligible events × 1%`; do not translate failed probe counts into downtime without matching the measurement model. A 99% objective is a target only after the merchant approves it. It is not observed performance or a promise of uptime.

Shopify's Help Center states 99.9% uptime over the past 90 days, with exclusions. That is the platform's own figure for the platform, not a measurement of this store ([Help Center](https://help.shopify.com/en/manual/intro-to-shopify/overview), read 2026-12-22). Live platform status: [shopifystatus.com](https://www.shopifystatus.com/).

## Probe and error-budget report

`scripts/availability/config.json` is the single owner of the target, probe interval, timeouts, alert thresholds and budget responses.

```sh
node scripts/availability/probe.cjs            # one read-only check of each path; exit code 1 when any is not good
node scripts/availability/probe.cjs --record   # also appends the result to an ignored local folder
node scripts/availability/report.cjs           # 30-day figures from recorded results
```

- The probe reads three public addresses, sends no password, cookie or cart write, and never retries. It decides by content: a password, challenge, error or unexpected page is never a good shopping result.
- The report counts one result per scheduled slot. Missing slots are unknown, and below 90% coverage the state is `unknown`, not green.
- When half of the budget is spent, recent changes are reviewed before the next release. When all of it is spent, only fixes and rollbacks ship.
- With `--assistant` it also reads the assistant's own log lines: answered share, time to first text, lookup errors, filtered sentences and cost. Wrong answers cannot be read from logs; they need the fixed evaluation.

Observed once on 2026-12-22 from the maintainer's computer: the password gate loads in about one second; browsing and cart reads are **not available to an anonymous visitor**, because the development store is locked. That is the correct result. Adding, changing and removing cart items is checked only by the browser suite.

Alerts: `.github/workflows/availability.yml` runs `probe.cjs --watch` every 30 minutes on GitHub at no charge, and checks again a minute later before it fails. A failed run is the alert: GitHub emails the repository owner, who last edited the schedule, if their Actions notifications are on. The schedule runs only from `main`. It checks that the locked store answers, not that shopping works; when the store opens, add `browsing` and `cart_read` to `watch` in the configuration.

Alert test, 2026-12-22: the check was made to fail on purpose on the pull request. It failed twice, a minute apart, at 13:13:16 UTC, and GitHub's email was in the owner's inbox at 13:13:36. Triage from that email: open the run, read the printed `category` (here `password_gate` where `store_content` was expected), compare it with the accepted category in `scripts/availability/config.json` and with the Shopify status page, then act on the runbook below. The cause was the changed setting, so the setting was restored and the next check passed.

Not done: there is no 30-day measurement, because the hosted check keeps no results. GitHub can start scheduled runs late and stops them after 60 days without repository activity.

## Monitoring design and alert policy

Apart from the scheduled check above, no monitoring service is active. The private domain audit is on-demand and can be interrupted with its host. Before enabling a monitor, verify its current free entitlement, request limits, region, retention, privacy behavior and any cost; do not add a paid service or schedule mutation probes by assumption. Shopify's own performance dashboard and status information can provide platform context, but do not replace a real shopper-path SLI. Use browser synthetic lab checks for known routes and optional privacy-approved field performance only after consent and data processing are reviewed. Shopify recommends combining appropriate field/lab performance evidence; theme performance metrics include TTFB, LCP, CLS and INP. [Shopify performance guidance](https://shopify.dev/docs/storefronts/themes/best-practices/performance/index).

Record only timestamp, region, tested theme role/revision, market, path indicator, duration, result and a coarse failure category. Exclude passwords, cookies, cart tokens, customer fields, full checkout/session URLs and raw provider bodies. Monitoring configuration (probe frequency, timeout, alert thresholds and minimum observation counts) must have one centrally maintained owner when implemented; do not scatter values through probe code.

Proposed initial alert policy, pending named on-call owner and traffic-volume review:

- Fast-burn page: any path's event-based error budget burn exceeds 14.4× over both 1-hour and 6-hour windows, provided each window meets its minimum observation count. This indicates rapid budget consumption, not necessarily a platform outage.
- Sustained-burn ticket: burn exceeds 6× across 6-hour and 3-day windows, with adequate observation volume.
- Coverage alert: scheduled observations are missing for a whole region/window or below the agreed coverage floor; show status as unknown rather than green.
- Direct incident trigger: checkout navigation, cart mutation correctness, data exposure or TLS for the intended domain is materially broken even if a low-traffic ratio has not crossed an alert threshold.

These are proposed starting thresholds, not deployed settings. Low-volume probes can make one failure appear statistically dramatic; require a volume floor and combine with a real symptom review. The merchant/platform operator must assign alert recipients and response hours before turning a notification channel on. Google SRE describes multi-window, multi-burn-rate alerting and cautions that low traffic needs different interpretation. [Google SRE Workbook: alerting on SLOs](https://sre.google/workbook/alerting-on-slos/).

## Roles and incident response

Before production operation, record named primary and backup incident owners, merchant escalation/contact method, platform/vendor status links, change authority and staffed response hours. None are inferred here. A small team without 24/7 coverage must say so and choose an objective/monitoring approach it can actually support.

During an incident:

1. **Declare and bound.** Record UTC start, affected path/market/region, customer impact, current revision and confidence. Use sanitized screenshots/headers and coarse errors only. Avoid collecting customer records while diagnosing.
2. **Protect shoppers.** Stop nonessential release activity and campaign changes. If a theme change plausibly caused the issue, disable the affected optional feature through an already-reviewed setting or prepare a verified theme rollback. Do not “fix” a commerce outage by editing catalog, customer, payment or DNS data without an authorized separate procedure.
3. **Separate dependencies.** Check the Shopify status and admin/storefront state, current market/catalog availability, domain/TLS, theme and app changes, and configured payment/shipping providers. Keep the failed end-to-end event counted; record probable attribution separately.
4. **Recover safely.** Compare the deployed theme to its reviewed local release manifest. Restore only a known-good theme artifact through the reviewed release path. Do not publish an untested local edit during the incident. For cart uncertainty, inspect the isolated/current cart state before any retry; do not replay writes blindly.
5. **Verify.** Recheck the same route, market and browser path. For cart, use a fresh isolated test context, verify exact add/read/clear, and ensure its test cart is empty afterward. Checkout verification stops at navigation and submits no personal/payment data.
6. **Communicate and learn.** The merchant owns customer-facing updates and legal escalation. Record impact interval, indicators and coverage, change/failure timeline, decisions, recovery proof, data-handling assessment and follow-up actions. Add escaped defects to the defect log and regression gates; publish only scrubbed engineering notes.

For suspected personal-data exposure, contain access, preserve only minimal access-controlled evidence, and notify the merchant/controller promptly through the agreed private channel. The controller and counsel assess affected data, people, processors and jurisdictions, including applicable authority and individual notice duties. A code rollback does not complete breach assessment or notification. The current privacy document lists unverified merchant/platform obligations; see [PRIVACY.md](PRIVACY.md) and [COMPLIANCE-RESEARCH.md](COMPLIANCE-RESEARCH.md). No regulator or customer notification is automated by this theme.

## Backups, recovery targets and power loss

Keep separate recovery boundaries:

| Asset/state | Recovery source | Target / limitation |
|---|---|---|
| Theme source | Version-controlled reviewed source plus release commit/hash manifest; keep the previous known-good release identifiable. | Proposed theme RPO: last reviewed artifact. Recovery restores theme code only. |
| Deployed theme files | Before-write remote inventory and downloaded snapshot; compare against local, reconcile drift, then upload only reviewed files. Pull after upload and compare exact hashes. | Proposed rollback RTO: 30 minutes. File restoration is rehearsed locally; the remote part is not, so the target is unproven. |
| Theme configuration | Snapshot relevant theme settings data and record changed native settings before each approved release. Store secrets separately in approved ignored recovery storage. | Restore only known reviewed settings. Never copy secret values into public docs, screenshots, logs or reports. |
| Products, orders, customers, payment records | Shopify/admin-owned records and the merchant's verified platform backup/export process. | Outside theme backup/RPO/RTO. Do not treat a theme snapshot as a catalog or customer-data backup. Confirm export, retention and restoration procedure with the merchant/platform. |
| Domain and market settings | Before/after inventory and approved change record. | Do not alter unrelated DNS, market, payment or account configuration as part of theme recovery. |

Before any remote write: verify intended store and theme role; inventory native state; download the exact before snapshot; compare with local; stop if remote has unexplained newer changes; complete local tests/review; record explicit file selection. After write: pull the changed set to a separate directory, compare byte/hash parity and exercise the actual development browser flow. A name or URL containing “dev” is not proof of unpublished role. Shopify CLI supports development themes for preview/testing; use the documented path and verify the target identity. [Shopify CLI theme development](https://shopify.dev/docs/storefronts/themes/tools/cli).

Power-loss checkpoint records belong in the project's ignored `memory/` area: current phase, exact owned files, baseline snapshots, command/result evidence, remote writes (if any), unresolved gates and next safe action. After restart, inspect that checkpoint, current Git state and remote state before repeating an operation. A missing result is not evidence that a write failed; check first. Never replay a domain mutation, cart write, form submission or deployment blindly.

## Release, rollback and recovery rehearsal

Use this release sequence:

1. Freeze the candidate; capture source revision and hashes.
2. Read current Shopify store/theme inventory and pull a separate remote snapshot.
3. Compare all in-scope files; reconcile unexplained remote-ahead edits before authoring or deployment.
4. Run local tests, scanner/security gates and Theme Check; record absent tooling explicitly.
5. Have a reviewer who did not author the candidate inspect the exact diff and acceptance evidence.
6. Confirm destination store, role and permissions; upload only the selected candidate files to an unpublished/development theme.
7. Pull and compare downloaded hashes; run the real browser regression against that exact target.
8. Treat production publication as a separate release decision with merchant authorization, communications, rollback identity and owner. Approval for one release is not approval for the next.

### Release and rollback commands

`<store>` and `<theme id>` come from the private environment. Check the role in the list first: a name containing "dev" or "production" proves nothing. Steps 1 to 4 only read.

```sh
# 1. Which theme is live, and which is the unpublished target?
shopify theme list --store <store> --json
# 2. Download the target into an empty folder and fingerprint it.
shopify theme pull --store <store> --theme <theme id> --path <snapshot folder>
node scripts/release/manifest.cjs create <snapshot folder> <before.json>
# 3. Is the target still what was last released? Exit code 1 means someone changed it: stop and reconcile.
node scripts/release/manifest.cjs check <snapshot folder> docs/releases/2026-12-22.json
# 4. After tests and review, freeze exactly what was reviewed.
node scripts/release/manifest.cjs create . <reviewed.json>
```

A configuration snippet (`snippets/client-config.liquid`), the locales it reads and the scripts that use it belong together: upload locales and snippets first, scripts last, so a visitor never gets a new script with an old configuration.

Page text (`content/storefront-pages.json`) is not part of a theme. It lives in Shopify pages that every theme shares, so changing it changes the live store at once and needs its own approval.

Each upload needs the owner's approval for that release. Immediately before it, run `check . <reviewed.json>`: a non-zero exit means a file changed after review, so nothing is uploaded. Upload the changed files only, to the unpublished theme, naming each one:

```sh
shopify theme push --store <store> --theme <unpublished theme id> --nodelete --only <file> --only <file>
```

Then download the theme again into a new empty folder and run `check <new folder> <reviewed.json>`; it must report `"identical": true`. Exercise the real browser flows before anyone considers publishing.

If the check lists files under `changedMerchantFiles`, someone saved settings in the admin. Copy those files into the source, review them and start again; never upload over them.

Publishing is a separate owner decision and changes what every visitor sees. After it, save the reviewed manifest as `docs/releases/<date>.json`.

```sh
shopify theme publish --store <store> --theme <reviewed theme id>
```

**Rollback.** The published release is commit `8f3562e` (tag `release-2026-12-22`), recorded in `docs/releases/2026-12-22.json`. The release before it is `3d61bf8` (tag `release-2026-10-08`), recorded in `docs/releases/2026-10-08.json`; its theme is still in the store, unpublished.

1. Fastest, when the previous theme is still in the store and matches its record: publish that theme with the command above.
2. Otherwise rebuild it: `git -c core.autocrlf=false archive <release commit> assets blocks config layout locales sections snippets templates`, extract into an empty folder (without that setting, Git for Windows changes line endings in older releases and the check fails), `check` it against its record, and upload it to an unpublished theme. `--nodelete` keeps files the bad release added, so they appear under `added`; remove only those named files, or upload to a new theme with `--unpublished` instead. Publish after `check` reports `"identical": true` and the shop works in a browser.

A manifest is never overwritten.

### Rehearsal results — 2026-12-22

| Check | Result |
|---|---|
| Published theme against its release record | Verified before publishing (October release, 154 of 154) and after it (December release, 158 of 158) |
| Rebuild the published theme from its Git commit | Verified: 154 of 154 files identical |
| Local restore: a copy was damaged (one file changed, one missing, one added), detected, restored and proven | Verified: 6 seconds of machine time on a developer computer |
| Restore on an unpublished Shopify theme, timed against the 30-minute target | Verified 2026-12-22 on the staging theme: the October release was uploaded, downloaded again and proven identical (154 of 154 files) in 21 seconds of machine time, and again in 20 seconds. After the second restore a real browser added a product to the cart, opened the drawer and loaded five pages. The newer version was then put back the same way (158 of 158). Not included: noticing the fault and deciding |

Rehearse restoration on an unpublished theme: select the previous reviewed manifest, restore its files/settings, compare downloaded hashes, and rerun theme/cart/privacy/navigation smoke checks. Time the exercise from recovery declaration to verified restored behavior; compare with the proposed ≤30-minute target and update it honestly. Do not test data restoration by deleting, resetting or mutating live catalog, customer or order records.

## Known failure handling

### Availability qualification and interruption recovery

The future 99% objective becomes operational only after the service owner approves definitions, monitoring coverage, alert recipients and response hours. Observe browsing, cart correctness and checkout navigation separately over a rolling 30-day window. Report both success ratios and missing observations; keep dependency failures in the end-to-end indicator. Platform status and a homepage HTTP200 are diagnostic inputs, not substitutes for actual shopper-path results.

Keep two browsing checks distinct: the public entry check verifies the expected password gate on this development store; the authorized storefront check verifies real page content after visitor-password entry. Neither result alone establishes anonymous storefront availability. A future production launch must require real content from a fresh unauthenticated visitor context. Password/challenge pages must never count as a successful shopping observation.

| Operating milestone | Acceptance evidence | Owner |
|---|---|---|
| Measurement definition | Named paths, eligible/good events, latency thresholds, markets/regions, coverage floor and privacy-safe fields | Service owner |
| Monitor validation | Controlled non-production failure is detected; absence is shown as unknown; credentials remain private | Technical operator |
| Alert delivery | Primary and backup actually receive a controlled notification; escalation and off-hours coverage are agreed | Incident owner |
| Rolling-window review | Numerator, denominator, observation coverage, failures and budget use are recorded for 30 days | Service owner |
| Recovery rehearsal | Previous theme restored on an unpublished target; elapsed time, hash parity and real smoke checks recorded | Release owner |
| Campaign go/no-go | Dependency capacity approval, incident coverage, fulfillment/support readiness and known rollback | Merchant and capacity owner |

For power loss or an interrupted push, record the intended commit and phase before mutation. On resume inspect Git status, native remote head and CI before replaying. For an interrupted document edit, re-read the current document revision and check which planned corrections exist. For PDF refresh, keep the canonical last-known-good export until the same document's new export has a valid header, readable pages and a non-empty result; replace atomically after preserving a recovery copy. These operations do not authorize deleting source, orders, customer records or previous incident stories.

Suggested incident classification: exposure or payment/cart correctness failures receive immediate containment and merchant escalation; broad browsing outages prioritize platform diagnosis and known-good restoration; isolated content defects enter the defect log with a reproducible route/revision. Response times become commitments only when staffing and channels are verified. Post-incident review records the symptom, cause, fix, proof, escaped gate and lesson without public shopper/access details.

| Failure | Immediate behavior | Recovery evidence |
|---|---|---|
| Hero image/video unavailable | Keep poster, text, product links and reduced-motion/static presentation usable. | Browser test confirms content and shopping links remain available. |
| Native privacy API unavailable | Deny theme-owned optional processing; preserve core storefront operation. | Test denial and no owned optional storage/network activity. |
| Cart mutation times out | Do not automatically repeat an uncertain write; read state and communicate the observed result. | Exact count and line state after reconciliation; no duplicate item. |
| Shopify/provider throttles | Honor returned state, bound/cancel reads, avoid retry bursts; keep affected SLI failures counted. | Status/headers category, retry behavior and recovery window without logging raw shopper response. |
| Remote theme drift | Stop the write, preserve snapshot and reconcile into local source. | Before/after file list and exact hashes. |
| Error budget drains rapidly | Freeze nonessential changes; prioritize dependency diagnosis and proven restoration. | SLI window, burn calculation, affected routes and post-recovery checks. |

Related operating evidence is tracked in [BUILD-PLAN.md](../BUILD-PLAN.md). Current targets and procedures are proposals until the owner, monitoring implementation and rehearsal are recorded.

## Retirement

Retiring the storefront or the assistant needs the owner's approval for each step. Read the current state first; deletion cannot be undone.

| Order | What | Before it is removed |
|---|---|---|
| 1 | Assistant panel and service, if deployed | Clear the theme setting so the panel disappears, then switch the service off, then delete it. Its counters hold hashed visitor keys and spending, never messages |
| 2 | Provider key and credit | Revoke the key, turn automatic top-up off, and check the final bill. Unused credit follows the provider's terms |
| 3 | Availability probe and its alerts | Stop the schedule first, so the shutdown does not raise alarms; keep or delete the collected results deliberately |
| 4 | Storefront content and customer data | Export what the law or the business requires, answer open privacy requests, and remove installed apps, which hold their own copies |
| 5 | Subdomain | Remove the DNS record after the store stops using it, so the name cannot point at a service someone else controls |
| 6 | Repository secrets and access | Revoke deployment tokens and collaborator access; archive the repository instead of deleting it |

Charges known on 2026-12-22: the assistant's test service is billed per answer, at most 1 USD a day from prepaid credit; its hosting is on a free plan. Nothing else recurs from this repository.
