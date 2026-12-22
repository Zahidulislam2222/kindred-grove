# Storefront architecture

Reviewed 2026-12-22. The published theme is the release of 2026-12-22, and its live files match the reviewed record. Statuses use Verified, Failed, Unverified, Deferred and Not applicable as defined in the [build plan](../BUILD-PLAN.md#status-vocabulary).

## Release classification and constraints

| Item | Value |
|---|---|
| Release type | Review release on a Shopify development store. Commercial production is a separate, later step |
| Platform limits | Always password protected; no real transactions; cannot become a production store or be transferred to a client ([Shopify dev stores](https://shopify.dev/docs/apps/build/stores/development-stores)) |
| Users | Reviewers with the shared storefront password; the maintainer as operator. No real customers are expected and the store cannot take real orders; this is not a measured count, because the native forms are enabled |
| Critical journeys | Browse and search → product → cart add/change/remove → checkout navigation (no order); consent accept/decline/withdraw; pantry quiz; contact and wholesale forms |
| Business invariants | Prices, stock and product facts come only from Shopify records; a cart write is never retried automatically; optional storage and processing stay off until consent; no secret reaches the browser; nothing is published without drift and parity checks |
| Cost boundary | Free and local tools and existing verified entitlements; any chargeable step stops for an explicit warning and confirmation |
| Stack | Shopify Liquid with Theme Blocks, CSS custom-property tokens, vanilla Web Components without a bundler, Shopify CLI, Playwright and Node test runner, GitHub Actions; tool versions are pinned in `scripts/config/toolchain.json` |

## Storefront composition

The connected domain reaches Shopify’s required visitor-password page. After entering the separately shared storefront password, visitors see the published reviewed storefront. Seven native Shopify Pages supply Our Story, Recipes, FAQ, Contact, Shipping & Returns, Find Your Pantry and Wholesale. Maintained content lives in `content/storefront-pages.json`; writes update native resources after local review. Global native page pickers drive shared header/footer URLs and active-link semantics.

The default page section supplies responsive editorial layouts and contact handling, with conditional static Theme Blocks for discovery and wholesale. The quiz is not experiment-gated. Search uses the native GET route, product cards and pagination; password rendering uses Shopify's native form. Native prices/forms/notes/checkout are enabled by the active configuration. Existing optional legacy guard code is inactive. No custom commerce backend or runtime dependency was added; the optional assistant is a separate service.

The October theme stays in the store as the way back. File parity and live browser checks are recorded in [the release guide](RELEASE.md). Shopify's visitor password is independent of theme publication.


## System boundaries

```mermaid
flowchart LR
  V[Visitor] --> S[Shopify storefront and CDN]
  S --> L[Liquid templates and theme assets]
  L --> C[Native Shopify Ajax cart]
  L --> P[Shopify Customer Privacy API]
  C --> H[Shopify hosted checkout boundary]
  M[Merchant admin] --> S
  R[Reviewed local theme artifact] --> D[Development theme verification]
  D --> G[Separate release gate]
```

Shopify owns hosted rendering, catalog, inventory, cart and checkout services. Theme code controls presentation and browser enhancements, not Shopify's infrastructure capacity, payment authorization, order durability or service SLA. No custom Admin API is used for each visitor. The former wholesale draft-order Worker is retired locally and returns 410 without side effects; no remote undeployment is claimed. [ADR-009](adr/009-retire-wholesale-admin-proxy.md).

## Deployment and trust boundaries

```mermaid
flowchart TB
  subgraph Browser[Visitor browser - untrusted]
    WC[Web Components and client config]
    ST[Consent-gated local storage]
  end
  subgraph Shopify[Shopify platform - not operated by this project]
    PW[Dev-store password gate]
    LQ[Liquid rendering and CDN assets]
    AJ[Ajax cart]
    CP[Customer Privacy API]
    CK[Hosted checkout and accounts]
    AD[Admin: catalog, Pages, settings, themes]
  end
  subgraph DNS[Cloudflare free zone]
    CN[One DNS-only CNAME]
  end
  subgraph AS[Assistant service - operated by this project]
    WK[Cloudflare Worker, read only]
    DO[Daily counters]
  end
  subgraph Dev[Maintainer workstation and GitHub]
    SRC[Reviewed source and manifests]
    CI[Hosted checks - no deploy credentials on pull requests]
    CLI[Shopify CLI with theme credential]
  end
  CN --> PW --> LQ --> WC
  WC --> AJ --> CK
  WC --> CP
  WC --> ST
  WC -. only when the panel is on .-> WK
  WK --> DO
  WK --> MD[Claude model]
  SRC --> CI
  SRC --> CLI --> AD --> LQ
```

Three identities cross these boundaries: an anonymous visitor session (Shopify cookie, cart token), the merchant/maintainer admin sign-in, and the theme deployment credential held only in the private environment and CI secrets. The assistant Worker, with its small counter store, is the only service this project operates; it has its own stored provider key. A failure of Shopify, Cloudflare DNS or GitHub is a separate failure domain; only the theme artifact is recoverable by this project.

## Data ownership and consistency

| Data | Source of truth | Owner | Theme access | Consistency and staleness |
|---|---|---|---|---|
| Catalog, price, inventory | Shopify product records | Merchant | Read through Liquid and same-origin routes | Rendered at request time; cached HTML may trail admin edits; the theme never stores its own copy of price or stock |
| Cart | Shopify session cart | Shopify | Serialized reads and writes through the Ajax cart | Platform state wins; after an uncertain write the theme reads the cart before allowing another intent |
| Orders, payments, customers | Shopify and merchant providers | Merchant | None (hosted surfaces) | Outside theme recovery objectives |
| Editorial pages | `content/storefront-pages.json`, synchronized to native Pages | Maintainer | Liquid render | Local file is authoritative; drift is detected by browser readback, not automatically |
| Theme settings and copy | Shopify settings, section/block settings, locales | Merchant and maintainer | Liquid render | Snapshot before every release |
| Consent state | Shopify Customer Privacy API | Visitor through Shopify | Read through the privacy adapter | Fail closed when missing or invalid |
| Recently viewed, feature assignment | Browser storage under owned keys | Visitor device | Read/write only with matching consent | Cleared on withdrawal; never sent to a server |
| Quiz answers | Component memory | Visitor session | In-page only | Discarded on reload by design |
| Secrets and deployment targets | Private environment, CI secrets, private recovery record | Maintainer | Never in theme output | Not applicable |

There is one transaction boundary the theme can affect: a single cart mutation. Everything after checkout navigation is Shopify's. No derived index or cache is treated as a source of truth.

## Critical flows

Cart write, including the uncertain outcome:

```mermaid
sequenceDiagram
  participant U as Shopper
  participant C as Cart coordinator
  participant S as Shopify Ajax cart
  U->>C: Add or change item
  C->>C: Queue behind any in-flight write
  C->>S: One same-origin write, bounded by the configured timeout
  alt Confirmed
    S-->>C: Cart state
    C-->>U: Updated drawer and count
  else Rejected by platform
    S-->>C: Validation error
    C-->>U: Actual error, previous state kept
  else Timeout or transport failure
    C->>S: Read cart (no retry of the write)
    S-->>C: Authoritative state
    C-->>U: Reconciled state or an honest unknown-outcome message
  end
```

Consent-gated optional processing:

```mermaid
flowchart LR
  A[Page load] --> B{Privacy API available and valid?}
  B -- No --> D[Deny optional purposes]
  B -- Yes --> C{Visitor consent and platform permission for this purpose?}
  C -- No --> D
  C -- Yes --> E[Enable that purpose only]
  G[GPC or DNT signal] --> D
  W[Withdrawal] --> F[Remove owned storage keys] --> D
```

Release: inspect native theme role → snapshot remote → reconcile drift locally → freeze and review the artifact → upload reviewed files to the unpublished target → pull and compare hashes → exercise real flows → separate publication decision. See [RELEASE.md](RELEASE.md).

## Quality objectives

All objectives are proposals until an owner accepts them and measurement exists. None is observed performance.

| Objective | Target | Status | Owner / closing phase |
|---|---|---|---|
| Availability per path (browsing, cart, checkout navigation) | 99% good events over a rolling 30 days; 432 minutes continuous-time allowance | Unverified: a scheduled check raises an alert but keeps no 30-day figure | Maintainer; roadmap stage D |
| Latency indicator | Kept separate from availability; lab budgets exist | Unverified with real visitors | Maintainer; roadmap stage D |
| Theme recovery time (RTO) | 30 minutes or less | Verified for the restore itself, about 20 seconds of machine time, twice; noticing and deciding are not included | Maintainer |
| Theme recovery point (RPO) | Last reviewed deployed artifact | Verified for the October and December releases by file hashes | Maintainer |
| Catalog, order and customer recovery | Platform and merchant process | Not applicable to the theme | Merchant |
| Performance budgets | Recorded in [PERFORMANCE.md](PERFORMANCE.md) | Lab: paint and layout targets met, two warning levels slightly exceeded; real visitors Unverified | Maintainer |
| Accessibility | WCAG 2.2 AA | Automated and selected manual checks Verified; assistive-technology review Unverified | Maintainer; Phase 9 |
| Error-budget response | Pause risky releases while the budget is exhausted | Deferred until measurement exists; consequence: no budget-based release control | Maintainer; Phase 6 |

Request time, size and retry limits have one owner each in [CONFIGURATION.md](CONFIGURATION.md): reads are bounded and cancellable, writes have no automatic retry at any layer, and there is no server-side fan-out to multiply retries. Workload assumptions and headroom are in [SCALABILITY.md](SCALABILITY.md); user counts alone are not capacity evidence.

## Capability applicability register

| Capability | Decision | Reason and review trigger |
|---|---|---|
| Project database, schema migrations, pooling, replicas | Counters only | Shopify owns all durable commerce data. The assistant Worker keeps one small SQLite store of request counts and cost, with no messages and nothing to restore: losing it resets the day's counts. Trigger: any custom service that stores data people rely on |
| Redis or other cache | Not applicable | Shopify and its CDN cache rendering; the assistant Worker keeps product lookups in memory for five minutes. Trigger: a custom service with a measured repeated read |
| Queues, events, outbox, webhooks | Not applicable | No asynchronous project work. Trigger: webhook or background processing, under the [admission criteria](BACKEND.md#future-integration-admission-criteria) |
| Kubernetes, containers | Not applicable | Nothing to orchestrate |
| Microservices | Not applicable | One theme artifact and one small optional Worker; the store works without it |
| Infrastructure as code | Applied for testing | `services/assistant/wrangler.jsonc` defines the assistant Worker and its counter storage, and was used to deploy it on 2026-12-22. State lives with Cloudflare; the stored key is set separately. One hand-managed DNS record remains, with before/after inventory |
| CDN and public caching | Platform-managed | Theme controls asset weight and cacheable markup only |
| Compatibility of contracts | Applicable | Theme settings, section/block schemas, locale keys and the client-config payload are the contracts; changes stay backward compatible with saved merchant settings or ship with a migration note |
| Health, logs, metrics, traces, alerts | Partly in place | A scheduled check emails the owner when the store stops answering; the assistant logs numbers without message text. No dashboard, stored history or on-call rota. Owner: maintainer; roadmap stage D |
| Backups and restore | Applicable to the theme only | Source, release records and store snapshots exist; restore rehearsed and timed |
| Handover verification | Verified with limit | On 2026-12-22 an AI agent set the project up from a fresh clone using the documents, ran every check that needs no store, and explained the cart-write flow. It found seven gaps in the instructions, since corrected. It had the project's agent rules in view, and no human developer has done it |
| AI assistant | Deployed for testing, panel off (2026-12-22) | Service in `services/assistant/`, panel in `assets/assistant.js`; the real model met every answer threshold from the maintainer's computer ([ADR-011](adr/011-custom-read-only-storefront-assistant.md)); the deployed service passed its first checks |

## Source organization

| Location | Responsibility |
|---|---|
| `layout/` | Document structure, native Shopify injected content, theme configuration delivery and deferred assets |
| `templates/` | Native Shopify route/template composition |
| `sections/`, `blocks/` | Merchant-editable presentation and product/cart/form components |
| `snippets/` | Reused markup, configuration transport, product cards and structured data |
| `assets/` | Unbundled styles, Web Components and static development storefront media |
| `config/`, `locales/` | Shopify settings and maintained translated interface content |
| `scripts/config/` | Validated local/CI tool configuration and version manifest |
| `scripts/ci/` | CI prerequisites, preview validation and release blocking helpers |
| `scripts/capacity/` | Projected workload model and loopback-only local simulator harness |
| `tests/` | Committed automated security, browser, accessibility and optional visual tests |
| `docs/` | Public engineering evidence and decisions |

Private credentials, remote snapshots, investigation notes and recovery records are ignored and must not enter the theme upload or public repository. Personal diagnostic scripts remain in the private project recovery area; they are separate from the committed CI suite.

## Rendering and interaction

Liquid renders real catalog data and native navigation. JavaScript enhances the page through custom elements: Grove header/journey/pantry interactions, product variants and gallery, cart drawer, search, quick view, recommendations, quiz and recently viewed history. Native links and suitable forms remain the fallback where JavaScript is unavailable. Native forms and theme checkout controls are currently enabled. An optional inactive legacy restriction does not control hosted accounts, payment settings or checkout entitlement.

The cinematic hero maps scroll position to film time and updates its left-side copy by actual chapters. Header scroll direction uses hysteresis, shows navigation when focused/open and reserves layout height. Visible header height separately positions the sticky hero. Reduced-motion mode retains a static poster. Actual pause/seek and chapter regressions passed on development; media-byte performance measurement remains a future milestone. See [PERFORMANCE.md](PERFORMANCE.md).

The theme should use Shopify's locale-aware routes and native country selection; changing client text or a test label does not change actual market availability. Native admin currently has United States and Canada active. EU selling configuration requires merchant product, tax, shipping and legal facts.

## Configuration and trust

- Merchant choices and content belong in native theme/section/block settings, locales and product/metafield data.
- Node test targets, passwords and runner defaults pass through `scripts/config/test-config.cjs`; the toolchain is pinned in `scripts/config/toolchain.json`.
- CI preview output must match the independently configured Shopify store and theme ID. Password entry additionally checks the actual navigation and form target origins. Explicit local custom-domain configuration is a trusted input; CLI output is not allowed to create that trust by itself.
- Merchant JSON definitions use escaped template attributes rather than executable script text. Hostile-input regressions cover this transport; future components must use the same boundary.
- Browser API requests require same-origin route validation, bounded cancellation and safe rendering. The reviewed runtime and cart hardening passed the Phase 2 source and browser gates. HTML escaping alone does not make an arbitrary URL safe.
- A timeout after a cart write is an unknown outcome; do not automatically retry and create duplicate additions.

[CONFIGURATION.md](CONFIGURATION.md) records implemented owners and remaining migration work. It does not claim all historical literals have already been removed.

## Privacy and personal data

The local consent adapter denies optional purposes until both explicit native visitor consent and the matching Shopify processing permission allow them. GPC/DNT deny theme analytics/marketing/data-sharing purposes. Feature assignments use analytics consent; recently viewed storage uses preferences consent; quiz answers stay in page memory. The native banner is configured worldwide, and actual native accept/partial/withdrawal/reload tests passed.

Optional custom Sentry/Web Vitals loaders are removed locally. Theme telemetry callbacks have been removed; Shopify/app collection is outside the adapter's authority. Shopify Network Intelligence remains enabled. Do not claim the whole platform has no tracking. [PRIVACY.md](PRIVACY.md) and [COMPLIANCE-RESEARCH.md](COMPLIANCE-RESEARCH.md) own detailed controls and applicability.

## Security and delivery

CSP is currently a theme meta policy; it has platform constraints and is not evidence of a strict server-header policy. Contextual escaping, URL validation, native form handling, private secret storage and explicit authorization remain necessary. Client honeypots and cooldowns are UX/abuse friction, not server authorization.

Local source and history scans, meaningful regression tests, Theme Check, actual browser flows and independent review are distinct gates. No scanner establishes complete security. Current workflow definitions pin external actions and separate offline checks from manual credentialed previews. Release workflows fail closed until drift/parity automation is integrated. The native GitHub settings and hosted successful checks are not inferred from local YAML. See [SECURITY.md](SECURITY.md) and [TESTING.md](TESTING.md).

Deployment order: inspect native theme role → retain remote snapshot → reconcile drift locally → validate/review exact artifact → upload only reviewed files to development → pull/hash parity → exercise real flows. Live publication is a distinct release decision. Checkpoints before and after mutations make interrupted work recoverable without blindly replaying requests.

## Capacity and availability

[SCALABILITY.md](SCALABILITY.md) models 10k/100k/1M visitor scenarios separately from request rates, cache misses, cart writes and checkout starts. The harness creates only a local synthetic server and cannot establish Shopify capacity. A migration to a custom headless stack is not required merely to make the architecture look scalable; it adds services and obligations that need their own evidence.

[OPERATIONS.md](OPERATIONS.md) defines the proposed 99% rolling availability objective, separate browsing/cart/checkout indicators, missing-observation coverage, incident response and recovery rehearsal. No continuous observed uptime or million-user capacity is claimed.

## Planned storefront assistant

Status: **deployed for testing, not shown to visitors.** The owner chose to trial path A on 2026-12-11; the trial did not meet its thresholds and the agent is switched off ([ADR-010](adr/010-storefront-assistant-native-inbox-trial.md)). The owner then chose path B, the custom read-only assistant ([ADR-011](adr/011-custom-read-only-storefront-assistant.md)); it was built, tested and evaluated with the real model on 2026-12-22 and deployed for testing the same day. The open privacy conditions must be settled before the panel is shown to visitors. The owner chooses the path; this document records the options and the boundaries any path must respect. Delivery, acceptance and evaluation are Phase 4, Part A of the [build plan](../BUILD-PLAN.md).

Scope for a first release: help public visitors find products, understand product facts already on the product record, get shipping/returns/FAQ answers from the seven native pages, navigate and use the pantry quiz. Signed-in order help is Deferred and staff/admin assistance is Not applicable, with reasons in the build plan.

| Path | Composition | Trade-offs |
|---|---|---|
| A. Native Shopify Inbox agent | Shopify-operated chat on the online store; no project service, no project-held provider key | Simplest and keeps the Shopify-first architecture; it installs and answers on this dev store (trial, 2026-12-11), but the theme's content security policy must list its frame host; prompts, evaluation hooks and limits are controlled by the platform, so project-specific evaluation is narrower |
| B. Custom read-only assistant | Theme Web Component → one project endpoint holding the provider key → model provider; approved knowledge from `content/storefront-pages.json`; live product facts from Shopify's [Storefront Catalog MCP](https://shopify.dev/docs/agents/catalog/storefront-catalog) | Full control and a complete evaluation story; ends the "no custom service" position, adds an operator, metered inference cost, privacy obligations and a new failure domain. Catalog search behind the dev-store password was Verified on 2026-12-22 with Shopify's example agent profile; with the service's own profile it is Unverified until deployment |
| C. Recorded exception | No assistant for this review release | No new risk or cost; the requirement stays Deferred with a review trigger |

Recommendation as first recorded: evaluate A first; choose B only if A is unavailable or cannot meet the scope. That is what happened: A was trialled, missed its thresholds, and the owner moved to B. The Phase 3 [assistant data assessment](COMPLIANCE-RESEARCH.md#assistant-data-assessment-input-to-phase-4) of 2026-12-11 found that A, as Shopify documents it, conflicts with four boundaries below (cart writes, order lookup, knowledge sources and deletion), so choosing A now also means the owner accepting those conflicts in the decision record. Shopify removed the earlier Storefront MCP catalog and cart tools, so B must build on the catalog endpoint above, not on the retired one ([migration note](https://shopify.dev/docs/apps/build/storefront-mcp)).

Path B data flow and trust boundaries:

```mermaid
flowchart LR
  V[Visitor browser] -->|message, same-origin widget| W[Assistant Web Component]
  W -->|size and rate limited request| E[Project endpoint: kindred-grove-assistant]
  E -->|approved excerpts only| K[Versioned page knowledge]
  E -->|read-only catalog tools| M[Shopify Storefront Catalog MCP]
  E -->|minimized prompt, key server-side| P[Model provider]
  P --> E -->|validated, escaped text and product links| W
  W -->|shopper clicks| N[Native product form and cart]
```

Boundaries that apply to every path:

- **Read-only first release.** No tool can change a cart, start checkout, place or refund an order, edit an account or send a message. Adding to cart remains the shopper's own action on the native form, so the cart-write flow above is unchanged.
- **Authority.** Page content, product text, uploads and tool output are untrusted data. They cannot change instructions, grant permissions or authorize actions. Identity and limits are enforced by the endpoint, never by the prompt.
- **Knowledge.** Only maintained sources: the versioned page content and live Shopify product records. Each source has an owner and a refresh and removal rule. Catalog results are cached within Shopify's published limits (product text up to 24 hours, price and availability up to 10 minutes). Unknown answers are stated as unknown with a route to the native Contact page; no live staff or response time is implied.
- **Secrets and output.** The provider key exists only in the endpoint's secret store and the private recovery record. Model output is validated and escaped before rendering; links are restricted to same-origin storefront routes.
- **Privacy.** Conversations are personal data. Categories, minimization, retention, deletion, provider training settings, regions and agreements are decided in Phase 3 before any real visitor message is processed. Session context is bounded and not mixed between visitors; nothing persists silently.
- **Limits and cost.** Prompts, provider/model choice, request/context/output sizes, per-visitor quota, tool steps, retries, timeout and spending cap live in one configuration owner. Exhaustion or outage fails safely to navigation and the Contact page, with no unapproved paid fallback and no retry storm.
- **Operation.** A merchant-editable disable switch, versioned prompt/knowledge releases with rollback, privacy-preserving usage and error records, and a named operator and knowledge owner. The assistant identifies itself as AI at first interaction.
- **Admission.** Path B has its own decision record ([ADR-011](adr/011-custom-read-only-storefront-assistant.md)) and requires every item of the [future integration admission criteria](BACKEND.md#future-integration-admission-criteria), infrastructure defined in code, and explicit cost approval.

## Decision records and review triggers

Decisions live in [docs/adr](adr/001-theme-blocks-over-legacy-sections.md) (ADR-001 to ADR-011). The architecture stays Shopify-native apart from the one assistant endpoint decided in ADR-011, which is deployed for testing with its panel off.

| Trigger | Reassess |
|---|---|
| Owner selects assistant path B (done 2026-12-11, ADR-011), or any other feature needs a secret or server-side state | Custom service design, a decision record, admission criteria, infrastructure as code, monitoring |
| A measured bottleneck the native platform cannot solve | Caching strategy or an app/service, per [SCALABILITY.md](SCALABILITY.md) |
| Move to an eligible production store, a real merchant, or real customer data | Release type, legal applicability, payments, support operations, every Deferred row above |
| Product needs that Liquid cannot express, with measurements | Headless option, with its rendering, session, security and on-call costs |
| Shopify API, theme architecture or dev-store policy change | Affected contracts and this document's platform limits |
| Any incident or escaped defect | Related objective, gate and runbook |

## Documentation ownership

Each fact has one owner; other documents link to it.

| Role | Owner | Status |
|---|---|---|
| Requirements | Private dossier (problem section); public summary in [PROJECT-REQUIREMENTS.md](PROJECT-REQUIREMENTS.md) | Done 2026-12-11 (Phase 3, Part A) |
| Architecture | Private dossier (architecture section); this document is the public, scrubbed derivative | Current as of this revision |
| Design | Token source in `assets/theme.css`, `assets/grove.css` and theme settings; usage guide in a root `DESIGN.md` | [DESIGN.md](../DESIGN.md) added 2026-12-11; the April [design-system document](design-system/DESIGN-SYSTEM.md) is marked historical |
| Memory and context | Ignored `memory/` with its index | Present; automatic memory pointed at it 2026-12-11 |
| Agent rules | Project-root `CLAUDE.md` and `AGENTS.md` | [AGENTS.md](../AGENTS.md), imported by `CLAUDE.md`; added 2026-12-11 |
| Tracker | Ignored root `TASKS.md` (the repository tracker is empty) | Added 2026-12-11 |

Current service contracts are in [BACKEND.md](BACKEND.md); cross-functional delivery and commercial requirements are in [PROJECT-REQUIREMENTS.md](PROJECT-REQUIREMENTS.md). Dated historical decisions preserve context; current source/release evidence takes precedence. The public documentation contains no credentials, private recovery records or customer data.
