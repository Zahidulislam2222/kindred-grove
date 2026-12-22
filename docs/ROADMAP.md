# Roadmap — Kindred Grove

Last updated: 2026-12-22

The ten phases of the [build plan](../BUILD-PLAN.md) are closed and the storefront is published; visitors enter with the separately shared storefront password. This page describes what comes next. Each stage starts when its owner and facts are known, and closes with evidence, not with a date or a promise.

## Delivered

| Phase | Result, 2026-12-22 |
|---|---|
| 1–2 Domain, storefront and seven pages | Live |
| 3 Rules, privacy and legal research | Recorded with sources and owners |
| 4 Assistant and performance | Assistant service deployed and tested; film and images lighter |
| 5 Capacity model | Traffic model from 10,000 to 1,000,000 visitors |
| 6 Availability tools | Check, report and a proven email alert |
| 7 Recovery | Two timed restores |
| 8 Delivery checks | Hosted checks on every pull request; release records by file hash |
| 9–10 Audit and handover | Independent audit, handover test, release published |

Limits of each phase are in the [build plan tracker](../BUILD-PLAN.md).

## Next stages

| Stage | Outcome | Needs first | Proof before it closes |
|---|---|---|---|
| A. Open the assistant to visitors | Shoppers can ask questions in the store | The merchant's privacy notice, AI-notice decision, provider terms and a daily budget | Panel tested on the real store and phones; limits tested on the deployed service; a repeated evaluation |
| B. Wider quality checks | The store works for more people and devices | Test devices and a screen-reader user | Screen reader, real phones, 200% and 400% zoom, other browsers and Arabic, with issues fixed |
| C. Commercial launch | Real orders | An eligible production store, business identity, products with label evidence, payments, tax, shipping, returns and support | Every row in [project requirements](PROJECT-REQUIREMENTS.md) closed for the chosen markets |
| D. Measured availability | A real 30-day figure against the 99% target | A store open to visitors, an owner for alerts, stored results | Browsing, cart and checkout measured separately, with missing data reported |
| E. 10,000 simultaneous visitors | First proven traffic stage | Real traffic mix and Shopify's guidance for this store | Approved load, burst and soak results with response times and errors |
| F. 100,000 simultaneous visitors | Campaign traffic | Stage E passed; regions and failure cases planned | The same, plus dependency failure and recovery |
| G. 1,000,000+ simultaneous visitors | Global event traffic | Stage F passed; a written capacity plan from Shopify; staffed event team | Controlled ramp, stop and recovery exercise |

The formulas, bottlenecks and stop rules for stages E to G are in [scalability](SCALABILITY.md). Any stage that costs money needs its price approved first.

## Scale decision: retain Shopify-first until evidence says otherwise

Concurrent visitors do not equal requests per second. Model page frequency, requests per page, cache hit assumptions, user actions, geographic mix, campaign bursts and long media transfers separately. Shopify applies different rules to different APIs; Storefront API buyer traffic and checkout creation are distinct documented cases, not a guarantee for native Liquid/Ajax or a specific merchant account. [Shopify API limits](https://shopify.dev/docs/api/usage/limits), [Storefront API limits](https://shopify.dev/docs/api/storefront/latest).

The default future path is to preserve Shopify's native storefront, CDN, cart and hosted checkout while removing measurable theme-level waste. Only consider an app/service when a recurring requirement or measured bottleneck cannot be solved safely with the native platform. Only consider headless when product needs and measurements justify its additional rendering, caching, session, security, API and on-call work; it cannot remove Shopify checkout or provider limits. The scale model and go/no-go stages live in [SCALABILITY.md](SCALABILITY.md).

## Operational ownership and recovery

Before any production operation, name a primary and backup incident owner, merchant escalation route, provider contacts, deployment approver and response hours. Define browsing, cart and checkout-navigation SLIs separately; use good events over eligible events and treat absent observations as unknown. Use the proposed 99%/30-day goal as an error-budget policy only after owners agree to alert thresholds and feature-freeze behavior. [Google SRE Workbook: implementing SLOs](https://sre.google/workbook/implementing-slos/).

Maintain versioned source and reviewed release hashes separately from before-write Shopify snapshots. Pull/compare before writes; stop on unexplained remote-ahead drift; upload only selected reviewed files to an unpublished target; pull back and compare hashes; verify real behavior; publish only under a separate release decision. Theme recovery cannot restore Shopify orders, customers, product inventory, payment configuration or vendor data. Rehearse restoration before claiming the proposed ≤30-minute theme rollback target. Details and checklists are in [OPERATIONS.md](OPERATIONS.md).

## Superseded material

Earlier versions of this page listed plan upgrades, fixed traffic thresholds for a headless rebuild and vendor integrations that were never verified. They are withdrawn.
