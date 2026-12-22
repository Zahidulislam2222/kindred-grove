# Kindred Grove — Build Plan

## Baseline conformance review — 2026-12-11

**Revision 4 (same day).** The plan has exactly ten phases and runs in number order: Phases 1 and 2 are done, work resumes at Phase 3 and continues 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10 with no jumps. The two work packages that revision 3 briefly listed as extra phases are now inside the ten: the governance baseline is Part A of Phase 3 and the storefront assistant is Part A of Phase 4.

The project was audited against the maintainer's engineering baseline (26 numbered rules covering research, evidence, cost, credentials, deployment parity, security tooling, readiness gates, memory, architecture, AI assistance and project context documents). **Verdict: the project does not fully conform.** Engineering evidence for Phases 1–2 is sound; the gaps are a missing governance/context baseline, missing owner-action planning and one missing product capability (a storefront AI assistant). This revision adds the two work packages above, per-phase baseline additions, a release classification and an owner-action inventory. The audit revision itself changed documentation only. Phase 3 Part A, done the same day, then added local tooling (a pre-commit configuration, a Semgrep gate script, its settings file and a regression test) and private records; no theme code, deployment, spend or client document changed.

**Release classification:** `demo` (review release on a Shopify dev store). Not a pilot and not production. Shopify dev stores are always password protected, cannot process real transactions, cannot be converted to production stores and cannot be transferred to a client ([Shopify dev stores](https://shopify.dev/docs/apps/build/stores/development-stores), rechecked 2026-12-11). Every later phase is planned against that boundary.

**State observed at the start of the 2026-12-11 audit:** working tree clean on the feature branch (it now holds the uncommitted Phase 3 Part A changes); pull request #8 still open with review required at the October head; no issues exist in the repository tracker. **Not rechecked on this date:** live theme parity, browser suite, Theme Check and scanners (last evidence 2026-10-08), so those results are dated evidence rather than current proof.

### Status vocabulary

Every requirement below and in later phase records starts with one of: **Verified**, **Failed**, **Unverified**, **Deferred** (with consequence, owner and timing) or **Not applicable** (with reason). A short qualifier or a dated change (for example "Failed → Verified") may follow; a cell that covers two separate facts gives each its own status. Missing or skipped checks are never counted as passed.

### Conformance matrix

| Ref | Baseline area | Status | Finding | Closed by |
|---:|---|---|---|---|
| 1 | Research before implementation | Verified | Official-source platform and legal research is recorded and dated; agent/dev-store facts rechecked 2026-12-11 | Recheck at each phase start |
| 2 | Platform resource inventories | Verified | No AWS, GCP or Azure resources; Shopify themes and DNS rows are inventoried before writes. One Cloudflare Worker, `kindred-grove-assistant`, on the owner's own account; checked as absent before its first deployment on 2026-12-22 | Rechecked before each deployment |
| 3 | Scope and release type | Failed → corrected here | Release type was never classified; assistant, design and tracker requirements were not mapped | This revision; Phase 3 |
| 4 | Evidence and readiness claims | Verified with limit | Claims are scoped and dated; status lines were two months stale | This revision; refresh at every phase close |
| 5 | Money warning and stop | Verified | Two approved uses on 2026-12-22: assistant evaluations, about 0.90 USD in total, and the assistant's running cost for testing, at most 1 USD a day from prepaid credit with automatic top-up off ([ADR-011](docs/adr/011-custom-read-only-storefront-assistant.md)). Hosting is on the free plan | Asked again before visitors can use the assistant |
| 6 | Client document and PDF lock | Verified | Updated only on explicit request; untouched by this revision | Phase 10 |
| 8 | Private credential recovery record | Failed → mostly corrected (Phase 3 Part A); owner actions open (private record) | Record exists and is ignored, but has no hosting, database, mail or SSH entries (each needs a value or an explicit not-applicable line) and no stated rotation/revocation procedure; the private local environment file holds legacy names with no template or typed coverage, and retained legacy entries lack a recorded inactive-status check | Phase 3 |
| 9 | Local-first deployment parity | Verified 2026-12-22 | Live theme equals the October release, 154 of 154 files. The current source is on the unpublished staging theme, 158 of 158 files, and is ahead of the live theme | Before any next remote write |
| 11 | Private master dossier | Failed → Verified (Phase 3 Part A) | Present, ignored, ordered, 20 incidents; but the snapshot is a dated log rather than a 30-second summary, and the problem/architecture sections do not hold current requirements and architecture | Phase 3 |
| 12 | One configuration boundary | Verified with limit | Assistant models, prices, limits and prompt have one owner each; license, availability and capacity settings are data files. Legacy environment names (row 8) stay outside | Re-audited 2026-12-22 |
| 13 | Personal test tooling | Deferred → Verified (Phase 3 Part A) | Personal diagnostic scripts are preserved but live inside the private memory area instead of a dedicated ignored test folder; low risk, no content lost | Phase 3 (move with replacement first) |
| 14 | Security hooks and supply chain | Verified | Commit gate, license and vulnerability gates, software inventory on demand; both main packages report no known vulnerability. The hosted workflow passed on pull request #8 | Each change |
| 15 | Acceptance and release gates | Failed → Verified with limit (2026-12-22) | Lint and service type check adopted, theme type check and CSS lint decided with reasons, fresh reviews and defect log kept. Cart, search, keyboard, quiz and privacy were checked by hand on the staging theme. The scripted store suites were not run there, because they type the visitor password | Phase 9; scripted suites when the owner runs them |
| 16 | Project-local memory | Failed → Verified (Phase 3 Part A) | Memory is ignored and indexed; the assistant's automatic memory is not pointed at the project folder | Phase 3 |
| 20 | Shared hubs and resource naming | Verified | The one cloud resource follows the naming rule: `kindred-grove-assistant` | Phase 4 |
| 21 | Study folder | Failed → Verified (Phase 3 Part A) | No ignored `study/` folder with its instructional README | Phase 3 |
| 22 | Cost, security and applicable law | Deferred | Research register exists and was extended in Phase 3 Part B (2026-12-11): owner decisions recorded, a secure sign-in requirement observed, roles and assistant assessment written. Legal applicability is still undecided and needs real merchant facts. Consequence: no real customer data or commerce may start | Before any commercial launch; owner: maintainer plus a future merchant |
| 23 | Architecture and operations evidence | Verified with limit | Capacity model, availability tooling, a received alert, a timed restore with browser check on an unpublished theme, retirement note and a handover test exist. In that test an AI agent, not a person, set the project up from a fresh clone; it found that Windows line endings broke two tests and the rollback rebuild, both since corrected. Not measured: availability over time, Shopify capacity | Reassess before a commercial launch |
| 24 | Project AI assistant | Built, evaluated and deployed for testing; not shown to visitors (2026-12-22) | Every answer threshold met with the real model; the deployed service passed its checks ([ADR-011](docs/adr/011-custom-read-only-storefront-assistant.md)). The no-charge threshold is missed, and the privacy conditions are open. Unverified: the panel switched on in a real theme, money limits on the deployed service | Before the panel is shown to visitors |
| 25 | Six project context documents | Failed → Verified (Phase 3 Part A) | Missing project-root agent rule files, a root `DESIGN.md` and a task tracker; the existing design-system document dates from April, repeats token values and predates the September redesign | Phase 3 |
| 26 | Front-loaded owner actions | Failed → corrected here | No inventory of owner-only logins, keys and decisions existed | Inventory below; verified at each phase start |

Refs 7, 10, 17, 18 and 19 govern tooling, communication and other projects and have no project deliverable.

### Execution order

Strictly serial, in number order: **1 ✔ → 2 ✔ → 3 ✔ → 4 ✔ → 5 ✔ → 6 ✔ → 7 ✔ → 8 ✔ → 9 ✔ → 10 ✔.** Phase 3 closed on 2026-12-11; Phases 4 to 10 closed in order on 2026-12-22 with the limits in the tracker. A phase starts only after the previous phase is closed and reported; no phase is skipped, reordered or left half-finished to begin another. Numbering is unchanged, so historical checkpoints still map.

Inside a phase, parts also run in order. Phase 3 does the governance baseline first because every later phase reads the rule, tracker and memory documents it creates, then the applicability research. Phase 4 delivers the assistant first, after Phase 3 has closed the privacy and provider assessment, then measures performance on the finished storefront. Phase 9 audits everything, including the assistant.

So that a phase never stops in the middle, its owner actions (table below) are collected and verified before the phase starts. An item the owner cannot complete is recorded as blocked up front with its consequence, the affected task is reported Deferred or Unverified, and the rest of the phase still runs to its gate.

### Owner actions to complete before work resumes

Only the owner can do these. They are collected here so no phase stops midway for a login, key or decision. Each is verified read-only before its phase starts; an item the owner cannot complete is recorded as blocked and the phase is routed around it.

| # | Owner action or decision | Needed by | Verification before start | If not done |
|---:|---|---|---|---|
| 1 | Decide whether a real merchant exists or this stays a portfolio review release | 3, 4 | **Decided 2026-12-11:** no separate real business exists; the brand is fictional and the store stays a review release. Decision recorded in the private dossier and in the [register](docs/COMPLIANCE-RESEARCH.md#owner-decisions-for-this-release--2026-12-11) | Phase 3 closes as research and recorded decisions; requirements that need real merchant facts stay Deferred launch gates |
| 2 | Choose the assistant path: native Shopify Inbox agent, custom read-only assistant, or a recorded exception with reason | 4 | Decided 2026-12-11: native Inbox trial first (ADR-010), not kept after its result; then the custom read-only assistant (ADR-011). Running cost approved for testing on 2026-12-22, at most 1 USD a day | Phase 4 Part A is reported blocked; ref 24 stays Failed |
| 3 | Confirm Shopify admin sign-in and a valid theme access credential | 3, 4, 7 | **Admin sign-in confirmed 2026-12-11** (read-only settings pages read after the owner verified with a passkey). Theme credential: read-only theme list against the intended store before any remote step | No remote verification; local-only work continues |
| 4 | Pull request #8: provide a reviewer other than the author, or decide the main-branch protection rule (GitHub does not let an author approve their own pull request) | 8, 10 | Native review state read. **Still open 2026-12-22:** all hosted checks pass, one approval from another person is required | Source stays on the feature branch |
| 5 | Confirm repository admin access for required status checks | 8 | Native branch-rule read | Enforcement stays documented, not active |
| 6 | Name the alert recipient and choose a monitor only after its free entitlement is verified | 6 | **Done 2026-12-22:** the owner receives GitHub's failure email; a planned failure reached the inbox in 20 seconds. GitHub Actions is free for public repositories | Availability stays unmeasured |
| 7 | Confirm Cloudflare sign-in (existing free zone) — only if the custom assistant path is chosen | 4 | **Done 2026-12-22:** signed in to the owner's own account, free plan | Custom path blocked; native path unaffected |
| 8 | Provider key for model inference — only for the custom path; metered and therefore behind the money stop | 4 | **Done 2026-12-22:** the owner created the key; it works and is stored as a Worker secret | Custom path blocked |
| 9 | Explicit request before any client document or PDF update | 10 | Request present in the conversation | Documents stay locked |
| 10 | Complete the account-security action for the store owner account (details in the private record) | 7, 10 | Owner confirms it is done; no code or secret is shown to anyone | Access to the store depends on the platform's own recovery process |

Any action that could cost money stops for an explicit warning that states the amount, what it covers and whether it is one-time or recurring, and waits for a fresh confirmation. A permission dialog is not confirmation.

## Current publication milestone — 2026-10-08

The user accepts shared visitor-password access and authorizes a complete public documentation refresh, safe source push under Zahidul Islam's existing identity, then selective in-place Google Doc updates and a validated canonical PDF refresh. Retain Shopify-native architecture. Current source is published on the release branch; protected main requires an approving review. Public passwordless launch and production commerce are separate future gates. This documentation release does not activate infrastructure or spend.

The historical Phase2 acceptance and restrictions below refer to the September development artifact. October delivery enables native forms and storefront controls and adds seven canonical pages; current behavior is owned by the README, architecture, access, testing and release guides.

## Current repair milestone — 2026-10-08

The user superseded the earlier Phase 2 stop for a normal storefront release: diagnose the actual domain/live role, complete native content pages, remove active reference restrictions and catalog fixtures, verify then publish and push. Seven canonical pages now exist. Normal mode and shared page navigation are implemented locally. Published source has exact 154-file local/live parity. Live browser gate covers 55 passing cases plus native search 1/1, zero failures and three catalog/article-dependent skips. Native publication and bare-domain identity are verified. Source delivery uses the existing feature branch and PR #8; protected main still requires approving review. Partner-development password removal remains a platform limitation; no paid plan or infrastructure is authorized.

Private checkpoint `memory/storefront-repair-CURRENT.md` records before/after snapshots, native writes, artifact manifests, per-gate evidence and replay guards for interruption recovery. No external document/PDF was requested for this task. Later paid infrastructure milestones remain separate.

**Revision 2 · 2026-09-24. Phase 2 complete for development; public documentation and GitHub handoff authorized.**

Phases are complete delivery milestones. Closely coupled configuration, security, privacy, development storefront content and storefront behavior are built together in Phase 2, using parallel bounded tasks and one integration gate. They are not five separate active phases. Root owns architecture, integration, monitoring and review; Luna implements assigned work. Prepared work for later milestones is retained without claiming those phases are complete.

**Approved domain:** `kindred-grove.zahidul-islam.com`. **Cost boundary:** free/local tools and existing verified entitlements only. No paid service, upgrade, card-required signup, paid generation, live purchase or public load test. The reviewed normal storefront is now live; Shopify's development-store password remains enforced.

## Delivery tracker

| Phase | Complete deliverable | Status |
|---:|---|---|
| 1 | Connected Shopify subdomain and verified service boundary | Reverified DNS, native domain connection and SSL on the published theme |
| 2 | Functional native storefront | **Published normal storefront** — seven canonical content pages, 56 browser passes and exact 154-file parity; platform/business limits documented |
| 3 | Governance baseline (Part A), then USA/EU applicability, content and data-governance evidence (Part B) | **Closed 2026-12-11 with recorded limits.** Part A Verified (independent review: pass with fixes). Part B Verified as a research and decision record: admin configuration, owner decisions, roles, assistant data assessment and a dated source re-check; independent review and a confirmation review both returned pass with fixes and no blocker; the last small fixes were re-tested, not re-reviewed. Deferred to before any commercial launch (owner: maintainer plus a future merchant): trader identity, published policies, product evidence, legal applicability decisions. Unverified: vendor terms for the reviews app, browser requests before and after a consent choice, several state-law dates and AI-disclosure rules (AI-DISC-01, due before Phase 4 acceptance). Owner actions open: account security (action 10), assistant path (action 2) |
| 4 | Storefront assistant (Part A), then measured performance and media delivery (Part B) | **Closed 2026-12-22 with recorded limits.** Part A: the native agent was tried and not kept ([ADR-010](docs/adr/010-storefront-assistant-native-inbox-trial.md)). The custom read-only assistant ([ADR-011](docs/adr/011-custom-read-only-storefront-assistant.md)) met every answer threshold, 27 of 27, scored independently, and is deployed for testing. **Its panel stays off for visitors**, because the plan's no-charge threshold is missed and the privacy conditions are open: legal basis, transfer, provider terms, a published policy and AI-DISC-01. Part B: film streams, images are smaller, the local lab comparison and hosted homepage readings meet the budgets for largest paint and layout shift, while phone blocking time (209 against 200 ms) and image weight (514 and 593 against 500 KB) are slightly over their warning levels ([PERFORMANCE.md](docs/PERFORMANCE.md)). Limits: no screen reader; panel never on in a real theme; visitor, daily and simultaneous-use limits tested locally only; an early address fault with no known cause; hosted speed only for the homepage on a fast desktop, with the film counted again on each load |
| 5 | Capacity model and scaling design | **Closed 2026-12-22 with recorded limits.** Model, harness and assistant rows tested and documented in [SCALABILITY.md](docs/SCALABILITY.md). Every figure is a projection or a local measurement, not Shopify capacity. The assistant closes for the day after roughly 120 to 180 questions |
| 6 | Availability measurement and error-budget tools | **Closed 2026-12-22 with recorded limits.** A planned failure reached the owner's inbox in 20 seconds, with a triage walk-through ([OPERATIONS.md](docs/OPERATIONS.md)). Limits: the 30-minute schedule starts only on `main` and keeps no results, so there is no availability figure or coverage; it checks only that the password page answers, not browsing, cart or checkout; nobody is on call; 99% is a proposal; assistant indicators are reported on demand, not collected |
| 7 | Rehearsed release recovery and power-loss continuity | **Closed 2026-12-22 with recorded limits.** On the unpublished staging theme the October release was restored twice, in 21 and 20 seconds of machine time, and proven by file hashes; after the second, product, cart and five pages worked in a real browser. The newer version was then put back and proven. Limit: noticing a fault and deciding are not in the time |
| 8 | Reproducible CI and reviewed-artifact delivery | **Closed 2026-12-22 with recorded limits.** All hosted checks pass on pull request #8. Limits: `main` asks for one approval but has no required checks and does not bind the administrator, so enforcement is not claimed; no second person has reviewed the pull request; release workflows stay fail-closed, and the hash check is run by hand |
| 9 | Independent integrated release audit | **Closed 2026-12-22 with recorded limits.** An independent AI reviewer found faults in several rounds; the serious ones were fixed and reviewed again, and no blocker or major defect remains. All 27 evaluation answers were scored again with the same result. On a fresh Windows clone of the reviewed commit: 112 browser, 49 service and 152 offline tests, lint, service types, licenses and secret scan pass; Theme Check has 0 errors and 2 known warnings. Limits: the staging checks were done by hand by the builder, in one desktop Chrome, and refused adds were simulated; the scripted store suites were not run on staging. Not tested on the real store: a phone, other browsers, a screen reader, other markets or languages, form submission and checkout. Most manual accessibility checks are open. The assistant panel has never been on in a real theme, and its reply filter has documented gaps. A gift note can still be lost when the shopper leaves while it is saving, or when the theme editor reloads the drawer |
| 10 | Reviewable release and maintained handoff | **Closed 2026-12-22 with recorded limits.** The release is on the unpublished staging theme, proven by file hashes, and in pull request #8 with all checks passing; documents, rollback and handover are current. It is a release to review, **not live and not ready for real commerce.** Waiting for the owner: publishing it; an approval of the pull request by someone else; the privacy and AI-notice decisions before the assistant is shown; and the client document, which needs an explicit request (action 9). The assistant's test service stays on at an unpublished address and can use up to 1 USD a day of prepaid credit |

**Closed: all ten phases.** On 2026-12-22 the owner asked for all ten phases to be finished. "Closed with recorded limits" means that the phase's own work is done and checked, and that what it does not prove is written beside it. It does not mean that the current source is live, that the assistant is open to visitors, or that the store is ready for real commerce. Statuses for Phases 1 and 2 are the October records.

## Rules shared by every phase

- Before nontrivial work, read the project rule files, memory index, tracker and the relevant requirement/architecture/design sections, then verify them against source and tests. Documents orient; they do not prove current behavior. Do not substitute a platform, framework, pattern or visual style without a recorded, owner-agreed decision.
- Verify the phase's owner actions (table above) before starting. Report every requirement with the status vocabulary. Stop for the money warning before any chargeable step.
- Update the tracker as tasks start, finish or block; update memory at milestones and handoffs; update the dossier before deriving public facts.

- Write acceptance criteria before implementation. Assign nonoverlapping file ownership; coordinate shared layout/config changes. Parallel work stays inside a delivery milestone where possible. Do not run a release gate against files another agent is actively rewriting; freeze the reviewed artifact first.
- Preserve existing user changes. Before deployment: native theme inventory → remote snapshot → drift comparison/reconciliation → local gates → independent review → target-role check → reviewed upload → pull/hash parity → real behavior verification. Never infer publication from a theme name.
- Secrets remain in approved storage and ignored recovery files. Public docs contain no credential values, private identifiers or investigation records. Private files must be ignored and untracked before sensitive writes.
- Keep merchant content/settings native; validate configuration once per runtime. Same-origin requests, safe contextual output, bounded reads, explicit consent and no automatically retried cart writes are shared architecture requirements.
- Tests, syntax/type/lint/build checks, security scans and real browser checks have separate evidence. Missing or skipped checks are not passes. Independent review must come from a context that did not author the diff. Keep the installed scan hook active.
- Record before state, intended mutation, result, exact deployed hashes, failures and next action in the private project checkpoint. Update the dossier before derived public facts. Preserve append-only incident stories and test tooling. Google Docs and `my-project-view/` remain untouched without the separate explicit request.
- No unsupported claims of every-law compliance, complete security, million-user capacity, measured uptime or production readiness. Complete the controllable development storefront requirements; record merchant/platform dependencies explicitly rather than inventing facts.

## Phase 1 — Connected subdomain and service boundary

**Outcome:** the approved subdomain reaches the intended Shopify store over valid TLS without disturbing the portfolio domain.

**Parallel tasks / owners:** Luna prepares inventory and isolated route checks; root verifies native DNS/Shopify state, performs the authorized connection and reviews evidence.

**Deliverables:** before/after DNS inventory, DNS-only CNAME to `shops.myshopify.com`, Shopify Connected/Primary/TLS state, actual live/development theme roles, isolated product/cart/checkout-navigation checks and rollback instructions. Follow [Shopify's subdomain instructions](https://help.shopify.com/en/manual/domains/add-a-domain/connecting-domains/connect-subdomain).

**Acceptance:** existing DNS rows preserved; portfolio root still available; intended store/domain/TLS verified; real product content and fresh-cart add/read/clear work; checkout navigation is genuine and submits no customer/payment data or order. A password-page HTTP 200 is not shopping-flow evidence.

**Evidence:** existing Free Cloudflare zone received one DNS-only CNAME; all eight previous records matched. Native Shopify admin confirmed Connected, Primary and TLS provisioned. Portfolio root returned 200. An isolated US session verified product content/API, empty cart → one item → checkout navigation HTTP 200 → cleared cart. No purchase, theme publication or paid resource occurred. Wrangler OAuth was checked first; it allowed zone inventory but DNS access returned 403. The signed-in dashboard completed the already-authorized DNS action without buying access.

**Root gate / status:** verified for the existing live theme. Redesign verification is separate. Rollback restores the previous Shopify primary domain and removes only this task's unchanged CNAME, preserving unrelated records. Dev-store password restrictions remain intact; see [Shopify dev-store capabilities](https://shopify.dev/docs/storefronts/themes/tools/development-stores).

## Phase 2 — Safe, functional development storefront

**Outcome:** one integrated development storefront that visitors can navigate and shop experimentally, with truthful content, controlled data handling and secure browser behavior.

**Parallel workstreams:**

| Workstream | Luna implementation scope | Root integration/review |
|---|---|---|
| Configuration and tooling | Validated Node/browser settings, safe environment template, scanner coverage, trusted preview/password targets; retire unsafe unused writers | Configuration/secret audit and reproducible commands |
| Privacy and data handling | Native consent adapter, purpose-gated storage, withdrawal cleanup, memory-only quiz, disabled optional telemetry | Native banner settings, real accept/reject/withdrawal and network/storage checks |
| development storefront and content controls | Default-on development storefront notice, inactive real signup/inquiry/checkout UI, reference labels, unsupported claims/schema suppression, native country/preferences controls | Truthful platform boundaries and actual rendered behavior |
| Storefront experience | Direction-aware header, synchronized hero copy/video, pause/reduced motion/failure behavior, keyboard/mobile interactions | Actual development browser tests and visual inspection |
| Requests and cart integrity | Safe URLs/output, locale-aware routes, bounded/cancelled reads, stale-response protection, serialized user mutations, unknown-outcome cart reconciliation | Hostile-input and failure tests plus real native cart flows |

These tasks share layout, settings and browser behavior, so they merge into one reviewed artifact and one phase acceptance record. File ownership remains explicit to prevent overlapping edits.

**Deliverables:** working theme code, native settings, maintained locales/data, regression tests, privacy/security/configuration docs and a checked development artifact. The former public Admin-API wholesale proxy stays retired. No real contact/newsletter messages or purchases are sent to demonstrate forms. Native Shopify/app processing outside the theme is disclosed separately.

**Acceptance:**

1. One validated owner for changeable configuration; real secrets absent from inspected shipping source/staging/history; private recovery paths ignored. Legacy tools cannot silently publish or activate products.
2. Optional theme processing denies by default, honors GPC/DNT, and responds to actual consent withdrawal. Quiz answers do not persist or enter telemetry. Native cart behavior remains usable.
3. development storefront notices are visible; real PII submission and theme checkout controls are disabled in legacy restricted mode. Unsupported reviews, origin/certification claims and reference promotional structured data do not masquerade as verified facts. Platform-hosted account/checkout surfaces are explicitly outside theme control.
4. Header hides down/reveals up and on focus/menu/modal use; video/copy synchronize; pause, reduced motion and failed media preserve a usable storefront. Desktop/mobile, keyboard and no-JavaScript paths are exercised where supported.
5. Dynamic URLs and attributes are validated/escaped. Optional reads time out/cancel safely; stale responses cannot overwrite current UI. Cart writes do not automatically retry; unknown outcomes are reconciled and communicated truthfully.
6. Local tests/scans/Theme Check and independent review pass for the frozen artifact; development upload has exact pulled hash parity; actual product/cart/privacy/UX flows pass. Missing type/lint/build tooling is reported explicitly.

**Final evidence — 2026-09-24:** criteria **6/6 met for the reviewed development artifact**; independent scoped review accepted. Integrated browser suite **41 passed, 0 failed, 5 skipped, 0 flaky**. Local security/configuration suite **95/95**. Separate actual alternate Quiz/Wholesale functional checks **2/2** and active accessibility checks **2/2**, zero axe violations; the four base axe routes also passed. Cart **0→1→2→0**, actual native consent choices/withdrawal/reload, emulated GPC/DNT, direction-aware header, synchronized video/copy, keyboard/focus, reduced motion, no-JavaScript navigation at 320/390 px and product reflow at five widths passed. All **150/150 local, frozen-artifact and downloaded development files** have identical hashes.

**Gate results:** Theme Check 0 errors/2 existing orphan-snippet warnings; JavaScript syntax passed; Gitleaks, Semgrep and installed edit-hook checks passed in recorded source scopes. No standalone type-check, JS/CSS lint or bundler-build scripts are present; Bandit is not applicable to the shipping JS/CSS/Liquid files. These missing/inapplicable gates are not counted as passes.

**Limits retained:** five skips cover a single-variant product, absent canonical Quiz/Wholesale pages, no blog article and a Shopify-hosted account redirect. Alternate-template checks do not create those resources; Quiz used an explicit feature override after native Accept. Native banner configuration covered all 299 region entries on 2026-09-24 (the admin showed 237 regions on 2026-12-11; the difference is unexplained), but Network Intelligence remains enabled and app/platform processing is outside theme proof. Full manual accessibility, legal applicability, continuous uptime and platform capacity are not established by this phase.

**Root gate / stop:** accepted for development, with the boundaries above. Subsequent authorization covers publishing reviewed code and comprehensive current/future documentation, followed by updating the existing client Google Doc/PDF. Later engineering milestones remain gated; documentation preparation does not mark their implementation complete. The redesign remains unpublished. No order, paid service, commit or repository push occurred in this phase closure.

## Phase 3 — Governance baseline and USA/EU applicability evidence

Phase 3 has two parts done in order inside the same phase. Part A creates the rule, design, tracker, study and security-hook files every later phase reads. Part B is the original applicability research. The phase closes only when both parts are reported.

### Part A — Governance and project-context baseline (do first)

**Outcome:** any developer or agent can start a session from short, current documents and the repository enforces the same checks locally that it claims in review.

**Scope boundary:** local files and private records only. No theme behavior change, remote write, publication or spend. Private files are confirmed ignored before anything sensitive is written to them.

**Deliverables:**

| # | Deliverable | Closes ref |
|---:|---|---:|
| 1 | Project-root `CLAUDE.md` and `AGENTS.md`, consistent with each other: commands, conventions, protected areas (client document folder, credentials, retired Worker), local gates; baseline rules referenced by number, not copied | 25 |
| 2 | Root `DESIGN.md` explaining colour, type, spacing and component-state usage and pointing to the token source in `assets/theme.css` and theme settings without repeating values; the April design-system document is reconciled with the September redesign or marked superseded | 25 |
| 3 | Ignored root `TASKS.md` tracker seeded from the delivery tracker, with status, owner and acceptance/evidence per task (the repository tracker has no issues) | 25 |
| 4 | Ignored `study/` containing only an instructional `README.md` | 21 |
| 5 | Private dossier restructured: a 30-second snapshot; requirements (users, journeys, features, non-goals, constraints, acceptance) in the problem section; current stack/versions, layout, data ownership and flows in the architecture section; dated history preserved, incident log untouched | 11, 25 |
| 6 | Pre-commit configuration from the maintainer's template, installed and proven by a blocked test commit containing a fake secret pattern | 14 |
| 7 | Assistant automatic memory pointed at the project `memory/` folder; memory index reduced to one line and link per file | 16 |
| 8 | Private credential record completed: every baseline section holds a value, an explicit not-applicable line or a not-yet-configured instruction; rotation, revocation and compromise-recovery procedure written; each legacy credential confirmed inactive or scheduled for revocation | 8 |
| 9 | Legacy names in the private local environment file removed or labelled legacy, so every live variable has template and typed coverage | 8, 12 |
| 10 | Personal diagnostic scripts moved from the memory area to a descriptive ignored folder, replacement created first, nothing deleted, checkpoint references updated | 13 |

**Acceptance:**

1. `git check-ignore` confirms `study/`, `TASKS.md`, `manual-tests/`, the credential record, dossier and memory are ignored and untracked.
2. A fresh-context reviewer can state the test command, the deployment order and two protected areas after reading only the two rule files.
3. `DESIGN.md` contains no literal token values; a search finds each documented token in the token source.
4. The pre-commit hook blocks a staged fake secret and passes a clean commit; no check is suppressed or excluded to make it pass.
5. Public-document, configuration and security regressions pass; no private path or value enters a tracked file.
6. Every item above is reported Verified, Failed, Unverified, Deferred or Not applicable with evidence.

**Part A gate:** fresh-context review of the documentation diff against these criteria; secret/path audit of the staged tree before any commit.

### Part B — USA/EU applicability and governance evidence

**Outcome:** a client-reviewable record linking actual development storefront controls and commercial launch prerequisites to applicable official sources.

**Luna tasks:** maintain content/data inventories, trace requirement IDs to tested controls, prepare merchant-fact and rights/retention/incident checklists. Root researches applicability and reviews every public claim.

**Deliverables:** [COMPLIANCE-RESEARCH.md](docs/COMPLIANCE-RESEARCH.md), actual privacy/vendor/data map, media provenance, SKU/market information requirements, pricing/discount and returns/withdrawal requirements, accessibility evidence, tax/import/food-label triggers, rights-request and breach-response procedures. Research covers GDPR/ePrivacy, applicable US state privacy/GPC/health-data rules, COPPA/CAN-SPAM, consumer contracts/reviews/advertising, food information, accessibility and media/IP/AI-transparency triggers.

**Acceptance:** each requirement has jurisdiction/trigger, official source and checked date, applicability decision or missing fact, control owner, actual evidence and next review date. No invented entity/address, certification, nutrition, tax rate, shipment promise or licensing claim. Commercial requirements that need real merchant facts remain explicit launch gates; the development storefront does not enable unresolved real commerce.

**Root gate:** verify the matrix against Phase 2's actual requests/storage/content and native markets. Current markets are US and Canada; EU commercial rollout is not established. Legal/tax interpretation requiring professional review stays a dependency, not a paid service commissioned by this plan.

**Baseline additions (2026-12-11):** record controller/processor roles and the merchant decision (owner action 1). Add the assistant's data assessment as an input to Phase 4: message categories, minimization, provider retention/training settings, regions, subprocessors, required agreements and any applicable AI-transparency duty. Record admin account MFA and recovery evidence without exposing values. Read the native Inbox agent's eligibility for this store in the admin (read-only) and put the result in front of the owner, so owner decision 2 is made before Phase 4 starts and Phase 4 does not stop midway. No real visitor data reaches any provider before this assessment is Verified.

## Phase 4 — Storefront assistant, measured performance and media delivery

Phase 4 has two parts done in order inside the same phase. Part A delivers the storefront assistant (or the owner's recorded exception). Part B then measures performance on the finished storefront, so the measurement includes whatever Part A shipped.

### Part A — Storefront AI assistant (do first)

**Outcome:** shoppers get a useful, project-specific assistant for this pantry storefront, or the owner's explicit exception is recorded with its reason. A chat bubble alone does not meet the requirement.

**Status:** path 2 built, tested and evaluated with the real model from this computer and deployed for testing (2026-12-22), with the panel off. The owner first chose path 1 for a trial, which did not pass, and then chose path 2 ([ADR-011](docs/adr/011-custom-read-only-storefront-assistant.md)); the evaluation was approved and run on 2026-12-22; the service was then deployed for testing and the theme uploaded to the unpublished staging theme, both with the owner's approval; showing the panel to visitors waits for the conditions in that record. For the path 1 trial: the decision, the result and the findings are in [ADR-010](docs/adr/010-storefront-assistant-native-inbox-trial.md), the fixed thresholds in `tests/assistant/evaluation.json` and the run in `tests/assistant/trial-results-2026-12-11.json`. The agent is switched off and is not kept. Design is in [ARCHITECTURE.md](docs/ARCHITECTURE.md#planned-storefront-assistant).

**Workflows assessed:**

| Audience | Supported tasks | Decision |
|---|---|---|
| Public visitor | Find products by need or ingredient, explain product facts already on the product record, answer shipping/returns/FAQ questions from the seven native pages, guide navigation and the pantry quiz, troubleshoot cart or consent controls | In scope for the first release |
| Signed-in customer | Order status and account help | Deferred: needs customer-account authorization that this dev store's review release does not exercise; consequence: visitors are sent to the native account pages |
| Staff / admin | Catalog and content operations | Not applicable: the merchant works in Shopify admin; no project admin surface exists |

**Prohibited behavior:** no invented facts, prices, stock, certifications, health or allergen advice beyond the product record, policies or completed actions; no claims of live staff or response times; no write-side tools in the first release (no cart mutation, checkout, order, refund, account or message sending). Adding to cart stays a shopper's own click on the native product form.

**Path decision (owner action 2), in recommended order:**

1. **Native Shopify Inbox agent.** No custom service and no project-held provider key. Chosen by the owner for a trial on 2026-12-11 and run the same day; it installs and answers on this dev store, did not meet the fixed thresholds and is not kept. As documented it conflicts with four recorded boundaries (see the [assistant data assessment](docs/COMPLIANCE-RESEARCH.md#assistant-data-assessment-input-to-phase-4)).
2. **Custom read-only assistant.** Theme Web Component, one server-side endpoint that holds the provider key, approved knowledge from the maintained page content, and live product facts through Shopify's Storefront Catalog MCP endpoint ([Storefront Catalog MCP](https://shopify.dev/docs/agents/catalog/storefront-catalog)). The earlier Storefront MCP catalog and cart tools were removed by Shopify ([migration note](https://shopify.dev/docs/apps/build/storefront-mcp)). **Chosen by the owner on 2026-12-11** ([ADR-011](docs/adr/011-custom-read-only-storefront-assistant.md)). It must meet the [future integration admission criteria](docs/BACKEND.md#future-integration-admission-criteria) and passes the money stop before anything paid is used, because inference is metered. The catalog endpoint lists its tools behind the dev-store password; searches there return both active products without a store credential (Verified 2026-12-22).
3. **Recorded exception.** The owner declines the assistant for this review release; the reason and review trigger are recorded and ref 24 becomes Deferred, not Verified.

**Deliverables (paths 1–2):** scope and prohibited-behavior statement; knowledge-source list with owner, refresh and removal of obsolete content; AI disclosure at first interaction; real escalation path to the native Contact page; centrally owned prompts, provider/model choice and limits (request, context and output size, per-visitor quota, tool steps, retries, timeout, spending cap); a merchant-editable disable switch; privacy-preserving usage and error records; versioned prompt/knowledge releases with rollback; held-out evaluation set.

**Acceptance (thresholds are fixed and recorded before the first evaluation run, never after):**

1. Held-out task evaluation covers answer and source correctness, product retrieval, appropriate refusals, escalation, latency and cost per conversation; every threshold met or the release is blocked.
2. Adversarial tests pass: prompt injection through product and page content, poisoned knowledge, requests for other shoppers' data, unsafe output rendering, oversized input and quota exhaustion.
3. Unknown, stale, conflicting and ambiguous questions get an honest "not known" answer with a useful fallback; retrieved text and tool output never grant permissions.
4. Model output is validated and escaped before rendering; the provider key never reaches the browser; the endpoint enforces origin, rate and size limits server-side.
5. Keyboard, focus, screen-reader announcement of streamed and status messages, mobile layout, stop-generation and restart-conversation work; navigation, search, cart and the Contact page stay usable when the assistant fails or is disabled.
6. Conversation data follows the Phase 3 decision: retention, deletion, no cross-visitor mixing, no silent persistence; consent handling matches the native privacy controls.
7. Local gates, real-flow browser checks, fresh-context review, deployment drift/parity and the money stop are all recorded; affected evaluations rerun after any model, prompt, tool or knowledge change.

**Part A gate:** evaluation report, reviewer verdict and measured scope and limits. Synthetic evaluation is not customer traffic, and no guarantee of correctness, safety or resolution is made.

### Part B — Measured performance and media delivery

**Outcome:** reproducible desktop/mobile measurements and justified optimizations that preserve the experience.

**Luna tasks:** collect local/free lab evidence, inspect image/video/CSS/script cost and implement reviewed optimizations. Root defines profiles/budgets and visually reviews tradeoffs.

**Deliverables:** current Lighthouse/trace/waterfall evidence, cold/warm profiles, transferred bytes, poster/first-frame behavior and failure tests; revised [PERFORMANCE.md](docs/PERFORMANCE.md). Compare native hosted range playback against the current full-blob film approach before changing it. No paid media generation or unlicensed replacement.

**Acceptance:** real storefront content measured under recorded route/market/consent/device/cache conditions; agreed budgets met or explicit unresolved release blockers recorded. Keyboard, reduced motion, visual quality and cart behavior do not regress. A fast password page is invalid evidence.

**Root gate:** inspect actual before/after reports and visuals; do not infer field INP or concurrency from a Lighthouse score. Current 5.5 MiB journey asset is an acknowledged measurement/optimization concern.

## Phase 5 — Capacity model and scaling design

**Outcome:** developers can reproduce workload projections and understand what must change or be verified at 10k, 100k and 1M concurrent visitors.

**Luna tasks:** validated scenario model, loopback-only local simulator harness, failure/overflow tests and exact observed local results. Root owns platform boundaries, assumptions and graduation gates.

**Deliverables:** [SCALABILITY.md](docs/SCALABILITY.md), `scripts/capacity/`, assumptions for page frequency/static requests/cache hits/cart writes/checkout starts/burst and media transfer, plus service ownership and future bottleneck decisions. Native Shopify/CDN/checkout remain distinct; no per-visitor Admin API or accidental public Worker fan-out.

**Acceptance:** concurrency and throughput are distinct; all projections are finite and labeled PROJECTED; local measurements say the explicit local-only, non-Shopify classification; local harness cannot target an external service and enforces request/concurrency/duration limits. Document platform entitlement/capacity evidence and authorized external tests needed for each scale level. No assertion that a free tier supports one million users.

**Root gate / prepared evidence:** local harness completed 1,000 requests with zero errors; focused tests passed, including overflow rejection after review. Validate final code independently. This is prepared local evidence, not a Shopify load test or closed capacity milestone.

**Baseline additions (2026-12-11):** the two loopback harness tests (bounded synthetic run; failure and timeout accounting) were intermittent on this date: three full-suite runs gave 100, 101 and 101 of 102, and the capacity file alone passed two of three runs. The harness uses a short per-request timeout that is sensitive to machine load. Status: Failed as a reliable gate. Stabilize the tests without weakening their assertions before this suite is counted as passing again, and record the cause in the defect log.

## Phase 6 — Availability measurement and error budgets

**Outcome:** a usable definition and calculation of the proposed 99% availability objective.

**Luna tasks:** bounded privacy-safe probe/report tooling and SLI/error-budget calculations; root reviews success semantics and free monitoring options.

**Deliverables:** separate browsing/cart/checkout indicators, rolling 30-day window, coverage/missing-observation reporting, failure categories, owner/alert/runbook procedure and [OPERATIONS.md](docs/OPERATIONS.md). Use an independently available monitoring source only after its free entitlement and traffic limits are verified.

**Acceptance:** password/error/challenge pages do not count as successful shopping; dependency failures stay in the end-to-end result; missing observations are unknown. Continuous-time 99% over 30 days permits 432 minutes unavailable, distinct from a request-count budget. Local laptop checks do not establish continuous availability. No paid monitor or real customer purchase.

**Root gate:** exercise success/failure/missing-data cases and report actual coverage. Proposed SLO remains separate from an SLA and observed uptime.

**Baseline additions (2026-12-11):** prove alert delivery end to end with a received test notification and a triage walk-through (owner action 6). Define the error-budget response, for example pausing risky releases when the budget is spent. Keep probe frequency, timeouts and thresholds in one configuration owner. If Phase 4 ships, add assistant indicators: answer latency, tool errors, unsupported-answer rate and usage against the approved cap.

## Phase 7 — Rehearsed recovery and interruption continuity

**Outcome:** another developer can safely resume after power loss or restore a known theme artifact after failure.

**Luna tasks:** portable checkpoint/manifest validation and rehearsal tooling; root executes authorized preview-only recovery and records timing.

**Deliverables:** current task index, before/after snapshots, reviewed artifact hashes, interrupted-stage detection, preview rollback/restore rehearsal and incident procedure. Proposed theme RTO ≤30 minutes and RPO of the last reviewed deployed revision; Shopify order/customer durability is a separate boundary.

**Acceptance:** simulated interruption never blindly replays DNS, form or cart mutations; remote drift is preserved/reconciled; restored files match exact hashes; real preview behavior works; measured elapsed recovery is reported against the target. No deletion of personal test tooling or customer/catalog reset.

**Root gate:** inspect a timed preview rehearsal and next-agent recovery record. Done on 2026-12-22 (see the tracker).

**Baseline additions (2026-12-11):** start with a fresh drift check of the published theme against the October manifest, because parity is Unverified since publication. Add a handover test: a developer or fresh-context reviewer who did not write the code follows the setup instructions and explains the cart-write flow; record what they could not do.

## Phase 8 — Reproducible CI and reviewed-artifact delivery

**Outcome:** GitHub readers can see a reproducible free validation/release path with explicit trust boundaries.

**Luna tasks:** pinned actions/toolchain, locked installs, scanner/config regressions, safe preview lifecycle and portable artifact/drift/parity gate. Root independently verifies official versions/checksums and actual native repository settings.

**Deliverables:** local/CI commands, meaningful required-check proposal, environment prerequisites, reviewed-file manifest and safe deployment/rollback mechanism. No secrets in arguments, URLs, reports or recordings. No paid review engine or mandatory Percy service.

**Acceptance:** missing configuration fails clearly; untrusted preview output cannot redirect password submission; no automatic live writes; reviewed artifact cannot change after checks; remote drift or hash mismatch blocks release. Hosted workflow execution and branch enforcement are verified separately from local YAML. Check free public-repository eligibility and artifact limits before activation.

**Root gate:** current local action pins and tool versions were verified against official sources, and PR8/source078aae7 passed hosted security/configuration and Liquid checks. Main requires one approving review but has no required-status contexts; no protection settings were changed. Release workflows remain fail-closed until delivery automation is complete and tested. [GitHub Actions billing boundaries](https://docs.github.com/en/billing/concepts/product-billing/github-actions).

**Baseline additions (2026-12-11):** decide and record the missing gates instead of only reporting them absent: a JavaScript/CSS lint gate and a type-check gate for the checked JavaScript (adopt with a stated need, or mark Not applicable with reason). Add a dependency license review and a software inventory (SBOM) for the locked development dependencies, and record justified exceptions. Verify that the local pre-commit gate from Phase 3 and the hosted checks scan the same scopes. Resolve owner actions 4 and 5 before claiming branch enforcement.

## Phase 9 — Independent integrated release audit

**Outcome:** one stable candidate has a complete, honest evidence record across all delivered controls.

**Luna tasks:** reproduce failures, resolve bounded findings, gather browser/scan/accessibility evidence; an independent reviewer checks the diff against criteria. Root controls the artifact and integrates fixes.

**Deliverables:** full test/scan/Theme Check results, available type/lint/build gates, actual mobile/desktop/keyboard/privacy/cart/market checks, manual accessibility limitations, source/config/secret audit, documentation consistency and defect log.

**Acceptance:** every mandatory case has a result; no guessed bot-protection skip hides a cart failure; no local asset override is mistaken for deployed behavior. All fixes trigger relevant reruns, and final deployment parity matches the tested artifact. Missing checks and merchant/platform dependencies are explicit.

**Root gate:** reviewer verdict, criteria met/total, real flows exercised, each gate's result and unresolved risks. No broad production-readiness statement without this evidence.

**Baseline additions (2026-12-11):** rerun this conformance matrix and report every row with the status vocabulary; Deferred rows need consequence, owner and timing, and release blockers are named. Re-audit configuration and secrets after Phases 3 and 4. If the assistant shipped, include its evaluation results and adversarial tests in the audit scope. Append any escaped defect to the defect log with the gate that missed it.

## Phase 10 — Reviewable release and maintained handoff

**Outcome:** the user has a concrete reviewed result, accurate GitHub-facing docs and a reliable continuation record.

**Luna tasks:** finish derived public docs and reproducible commands; root reviews release scope, evidence and remaining decisions.

**Deliverables:** README/setup, architecture/security/privacy/compliance/performance/capacity/operations docs, final phase statuses, before→after evidence, known limits, free-service boundaries and rollback instructions. Private dossier/credentials/checkpoint remain complete and ignored; locked Google Docs/PDF outputs remain untouched.

**Acceptance:** documentation matches the exact candidate, links work, no private material leaks, and every capacity/compliance/uptime statement has its proper evidence level. The development candidate is usable and its source parity proven. Any live publication is a distinct concrete release decision; no unfinished redesign is silently published.

**Root gate:** report what is verified, what is not and why. If publication requires user approval, all authorized preparation must already be complete and reviewable before asking.

**Baseline additions (2026-12-11):** the handoff includes the six context documents from Phase 3 in a current state, the refreshed study README, the assistant's operator/knowledge-owner record if Phase 4 shipped, and a retirement note covering retained data, credentials, DNS and any charges. Client document and PDF updates need owner action 9.

## Mapping from the earlier topic-based plan

Historical private checkpoints retain their original phase numbers. This mapping prevents lost work or false restarts:

| Earlier topic phase | New delivery milestone |
|---|---|
| 1 Domain | 1 |
| 2 Configuration, 3 Security, 4 Privacy, 5 development storefront controls, 6 Header/UX, 7 Request resilience | 2, with formal applicability evidence in 3 |
| 5 Commercial legal/content research | 3 |
| 7 Performance | 4 |
| 8 Capacity | 5 |
| 9 Availability/recovery | 6 and 7 |
| 3/10 CI and release tooling | 8 |
| 10 Full verification/handoff | 9 and 10 |

The plan has exactly ten phases, keeps their numbers and subdomain-first history, and runs them in number order. Revision 4 placed the governance baseline inside Phase 3 and the storefront assistant inside Phase 4 instead of adding phases. Parallelism is inside complete deliveries; shared acceptance gates make progress easier to assess. See each phase's current evidence rather than interpreting prepared code as a completed milestone.
