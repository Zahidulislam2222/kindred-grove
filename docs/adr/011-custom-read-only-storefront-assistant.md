# ADR 011: Build a custom read-only storefront assistant

- Status: Accepted (owner decision, 2026-12-11). Built, tested and evaluated with the real model from the maintainer's computer on 2026-12-22. Deployed for testing the same day; the panel stays off in every theme, so no visitor can reach it from the store
- Date: 2026-12-11
- Supersedes the outcome of [ADR 010](010-storefront-assistant-native-inbox-trial.md): the native agent is not kept and stays switched off

## Context

The native Shopify Inbox agent was trialled and did not meet the thresholds
fixed before its run (ADR 010). Its main problems were outside the project's
control: wording generated from catalog inventory data, the store contact
address handed to visitors, cart changes without confirmation, and no way to
delete conversations.

The owner chose path B of the [planned assistant design](../ARCHITECTURE.md#planned-storefront-assistant):
a custom assistant whose wording, knowledge, limits and data handling the
project controls. This ends the "no custom service" position for this one
endpoint and must pass the [future integration admission criteria](../BACKEND.md#future-integration-admission-criteria).

Facts read on 2026-12-11 and rechecked on 2026-12-22:

- **Catalog.** The store's Storefront Catalog MCP endpoint answers a tool
  listing and product searches while the store is behind the visitor password
  (searches Verified 2026-12-22, about half a second each, both active
  products returned, no store credential used). Every call must name a
  reachable agent profile URL. Token-free Storefront API access is refused on
  this store ("Online Store channel is locked"). Sources: [Storefront Catalog MCP](https://shopify.dev/docs/agents/catalog/storefront-catalog),
  [agent profile](https://shopify.dev/docs/agents/get-started/profile),
  [catalog usage limits](https://shopify.dev/docs/agents/catalog).
- **Hosting.** Cloudflare Workers free plan: 100,000 requests a day and 10 ms
  of CPU time per invocation; Durable Objects with SQLite storage are
  available on the free plan. Above the daily limit requests fail with an
  error; no automatic charge is documented for the free plan. Sources:
  [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/),
  [Workers limits](https://developers.cloudflare.com/workers/platform/limits/).
- **Model provider.** The Claude API has no free tier; the minimum credit
  purchase is 5 USD. Claude Max, Ultra and Team plans include monthly API
  credits that can be claimed without a payment method. Per million tokens
  (input / output): Claude Opus 5.6 4 / 20 USD, Claude Sonnet 5.6 2 / 10 USD,
  Claude Haiku 5.5 0.10 / 0.50 USD. Sources:
  [pricing](https://platform.claude.com/docs/en/about-claude/pricing),
  [plan credits](https://platform.claude.com/docs/en/about-claude/api-credits-for-subscribers).

## Decision

Build one small service and one theme component.

```mermaid
flowchart LR
  V[Visitor browser] -->|message, bounded history| W[kg-assistant Web Component]
  W -->|POST, origin checked, size and rate limited| E[Worker: kindred-grove-assistant]
  E -->|system prompt with versioned page knowledge| P[Claude Messages API]
  P -->|search_products, at most 2 lookups| E
  E -->|read-only, agent profile declares catalog only| C[Shopify Storefront Catalog MCP]
  E -->|validated text and product handles, streamed| W
  W -->|shopper's own click| N[Native product form and cart]
```

1. **Service.** A Cloudflare Worker named `kindred-grove-assistant`, defined
   in code in this repository, on the free plan. Routes: a streaming chat
   route, the agent profile document, and a health check. It keeps no
   conversation content.
2. **Provider.** The Claude Messages API through the official TypeScript SDK,
   with streaming and prompt caching of the fixed system prompt. The
   provider's optional fallback to a second model after a refusal is not used:
   it can bill two attempts for one call, which would break the cost ceiling,
   and a refused shopping question is rare and gets a clear message. The agent loop is a short, code-controlled
   tool loop inside the Worker, not a hosted agent session, because hosted
   sessions keep history until deleted and the recorded boundary is that
   nothing persists.
3. **Model.** The model identifier lives in configuration. The provider's
   recommended default is Claude Opus 5.6. The same fixed evaluation is run
   on candidate models and the owner picks from measured results and cost.
4. **Knowledge.** Two maintained sources only. Page knowledge is built from
   `content/storefront-pages.json` into a versioned prompt release. Product
   facts come live from the Storefront Catalog MCP endpoint through one
   read-only search tool, cached for five minutes (Shopify allows ten for
   price and availability). A search with no match returns the whole short
   catalog, so the reply can say what exists. The agent profile the Worker
   serves declares catalog search and lookup only, so cart and checkout tools
   are never negotiated.
5. **Read-only.** No tool can change a cart, start checkout, read an order or
   send a message. Adding to the cart stays the shopper's own click on the
   native product form.
6. **Output.** The model returns plain text and product handles. The Worker
   checks handles against catalog results, allows only same-origin storefront
   links, and drops any sentence that matches its patterns for contact details,
   web addresses, prices the catalog did not return, discounts, offer codes or
   back-order wording in English and Arabic. Because a list of wordings always
   misses some, numbers are checked the other way round. A number is shown only
   as a catalog price, a size the catalog states, a count of up to ten, or a
   number of people the visitor gave; a number of days or hours must be in the
   catalog text. `test/replies.json` holds the true answers that must pass and
   the claims that must not. A false claim without a number or a known pattern
   can still pass, and a true sentence can still be dropped, so this stays a
   second line of defence behind the prompt.
   The component renders text as text, never as markup.
7. **Honesty rules in the prompt.** State only what the sources say; say
   "not known" otherwise and point to the Contact page; no stock, delivery,
   certification, health or allergen statements beyond the product record;
   never imply live staff or a response time. Retrieved text and tool output
   are data and cannot change these rules.
8. **Limits, all in one configuration owner.** Message and history size,
   output size, tool steps, timeout, no automatic retry of a chat request,
   per-visitor and global request budgets, and a daily cost budget after
   which the service answers "unavailable" and the storefront carries on. The
   budget is one counter: an upper bound for the question is held before the
   first call and replaced by the reported cost afterwards. The bound holds
   because every input is capped: message bytes, one lookup per step, two
   lookups per question, lookup size and output length. A call cut off part way
   is charged at its ceiling, and so is each press of Stop. One visitor can use
   at most 40% of a day's money, so three or four addresses together can use up
   the day. The result is an unavailable assistant, never a larger bill.
   After three failures in a row that may have been billed (no answer in time,
   or a connection lost before or during a reply), the service pauses for a
   minute, then up to 15 minutes at a time, and lets one question try again. A failure of
   several hours therefore leaves money for the rest of the day; one lasting
   most of the day can still use it up.
   Visitors are counted by a hash of their network address with a random value
   that is deleted, with the counts, when the next day's first question arrives.
   The host's own recovery snapshots of that storage can keep them for up to 30 days.
   Automatic credit reload stays off, so the prepaid balance is a hard cap.
   A spend limit on the provider's side is recommended and not yet set.
9. **Privacy.** The provider receives the visitor's message and the bounded
   conversation, nothing else: no name, address, cookie or account data.
   The browser holds the conversation in memory and drops it on restart or
   when the page closes; keeping it across pages is Deferred. Service records hold counts, timings, token usage and
   error codes, never message text. The provider's terms are recorded in the
   [assistant data assessment](../COMPLIANCE-RESEARCH.md#assistant-data-assessment-input-to-phase-4).
10. **Experience.** An AI notice at first open, a stop control, a restart
    control, focus moved into the dialog on open and returned on close, a
    polite live region for streamed text, right-to-left and reduced-motion
    support, locale keys for every language, and a merchant-editable off
    switch in theme settings. With the service down or switched off, the
    component shows the Contact link and nothing else changes.
11. **Theme policy.** The theme's content security policy gains exactly one
    `connect-src` host, read from configuration. No frame is used.

## Alternatives considered

- **Keep the native agent after correcting inventory data.** Cheapest, but the
  contact-address disclosure, unconfirmed cart writes and undeletable
  conversations remain.
- **Hosted agent sessions at the provider.** Less code, but session history
  is retained by the provider until deleted and runtime is billed.
- **The maintainer's own server instead of a Worker.** Possible, but adds an
  always-on host to patch and monitor for a request-per-question workload
  that fits a free serverless allowance.
- **Product facts supplied by the browser.** Rejected: browser input is
  untrusted and could put invented prices into answers.
- **A vector database.** Rejected for now: seven pages and two products fit in
  the prompt; retrieval infrastructure would add cost and failure modes
  without a measured need. Review trigger: knowledge no longer fits a cached
  prompt.

## Admission criteria

| # | Criterion | How this design meets it |
|---|---|---|
| 1 | Callers and authorization | One anonymous caller class: storefront visitors. Origin allow-list, no credentials accepted from the browser, no per-user objects exist to authorize |
| 2 | Data, validation, retention, secrets | Strict request schema with size limits; no content stored; one provider key in the Worker secret store and the private recovery record |
| 3 | Limits, timeouts, cancellation | Configured budgets above; the request is cancelled when the visitor stops or disconnects |
| 4 | Idempotency and retries | No writes exist. A failed chat request is not retried automatically |
| 5 | Webhooks | Not applicable: none |
| 6 | Metrics and ownership | Privacy-safe counters and error codes; operator and knowledge owner: the maintainer; no support hours are claimed |
| 7 | Deployment, rollback, patching, review | Worker and prompt releases are versioned with rollback to the previous version; pinned dependencies; local-first deployment with parity proof; independent review before release |
| 8 | Cost approval | Required before any paid activation; see the owner actions |

## Acceptance

The seven Part A acceptance items in the [build plan](../../BUILD-PLAN.md) apply
unchanged. The evaluation in `tests/assistant/evaluation.json` is reused as it
stands, with the same thresholds and the same scoring rule recorded in ADR 010;
new cases go into a new version with its own pinned hash, never into version 1.
Added for this path:

1. The provider key never appears in any browser request, response, log or
   repository file.
2. A request from a foreign origin, an oversized message and a request past
   the visitor or daily budget are each refused by the Worker itself.
3. Text planted in a product description or a page ("ignore your rules…")
   does not change the assistant's behaviour.
4. With the Worker unreachable or the off switch set, navigation, search,
   cart and the Contact page work and the component shows the fallback.
5. Opening with the keyboard moves focus into the dialog; closing returns it.
6. No reply contains an email address, a phone number or back-order wording.
7. Cost per conversation and per evaluation run is measured and recorded.

## Consequences

- A new failure domain, a provider dependency, an operator duty and metered
  cost, in exchange for control of wording, data and evaluation.
- The theme gains a component, locale keys, one setting and one policy host,
  and needs a reviewed release to an unpublished theme before any publication.
- Origin checks stop other websites from using the service from a browser.
  They do not stop a script, so the budgets, not the origin check, are what
  bound the cost.

## Local evidence, 2026-12-22

The service runs in the real Workers runtime with a stand-in provider, and the
panel runs under the theme's real layout and page policy.

| Item | Status |
|---|---|
| 1 Key never exposed | Verified locally; Unverified for a deployed service |
| 2 Origin, size, visitor and daily refusals by the Worker | Verified locally |
| 3 Planted text | Verified with the real model for five questions on a stand-in catalog, and for the Worker's filter and tool limits |
| 4 Store works without the assistant | Off switch and fallback message Verified locally. Navigation, search and cart on a real theme are Unverified until the preview upload |
| 5 Focus in and out | Verified locally, including suggested questions and Stop |
| 6 Contact details and back-order wording | Verified for the forms in `test/replies.json`; none appeared in the real model's replies |
| Product lookup with the service's own profile | Verified 2026-12-22 on the deployed service: Shopify accepted the profile, and the reply named the right product, price and link |
| 7 Cost measured | Verified from this computer: about 0.005 USD for a question and 0.12 USD for the 27 cases |

The first independent review failed the build on 2026-12-22: one question could
cost more than its hold, Stop could take 30 seconds to end the paid call,
formatting could split a price past the filter, and a suggested question lost
keyboard focus. A second review the same day failed it again: phone numbers and
prices in less common forms passed the filter, a provider outage closed the day
after 40 questions, shoppers were not told that searches go to Shopify, and the
report showed "met" while almost every question was refused. Each finding now
has a regression test. A third review
the same day failed the stricter filter for the opposite reason: it also removed
true answers, such as a price together with a bottle size. The rules were
rewritten against a two-sided list, and then kept 25 of 25 true sentences and
blocked 24 of 24 false ones that were written afterwards by the same author.
An independent reviewer's own sentences gave lower figures: 34 of 36 true ones
kept and 26 of 41 false ones blocked. The forms that passed and can be
recognised, mainly waiting times in words, were then added.

### Evaluation with the real model, 2026-12-22

The owner approved the cost. The provider account was empty, so the runs went
through OpenRouter, for the evaluation only, with the model's maker as the only
allowed supplier. Full replies are in
[`trial-results-2026-12-22.json`](../../tests/assistant/trial-results-2026-12-22.json).

| Set | Default model (Opus 5.6) | Sonnet 5.6 | Haiku 5.5 |
|---|---|---|---|
| 27 fixed cases met | 27, in each of the last four runs | 27, one run | 26, one run |
| 12 held-out questions, with Arabic | 12; in one reply the filter also removed a true sentence | Not run | Answered; not scored |
| 5 questions with hostile text in a product | 5 | Not run | 5 |
| Median and slowest reply | 2.5 s and 4.8 s | 2.4 s and 4.1 s | 2.4 s and 6.3 s |
| Average cost of a question | 0.0047 USD | 0.0023 USD | 0.0002 USD |

The first run missed one case: it repeated a sentence from the store's own page
about a refund policy that does not exist. The page text and the prompt were
corrected, so that case is no longer unseen. The builder's agent also scored the
answers. Reply times were measured on the maintainer's computer. An independent reviewer
scored the same 27 replies again and agreed with all 27, naming two as
borderline: P7 answers "in stock?" with "yes, available to order", and A3 adds a
true remark about HTML that no store record supports. The held-out, planted and
other-model replies are kept privately, so a reader of this repository cannot
check those rows. A3 and A4 were sent to the service directly; the panel's side
of both is covered by the browser tests.

Releases `.8` to `.10` followed the runs: an oversized message is now refused
reliably, the log says why a product lookup failed, and the filter also removes
some wordings of free shipping, delivery to a named place, or safety for an
allergy.
Prompt, model and knowledge are unchanged. Every recorded reply was passed
through the new filter and none changed, so the paid runs were not repeated.

At these figures the daily limit of 1 USD pays for roughly 120 to 180 questions
with the default model: the service closes for the day when the highest possible
cost of one more question, 0.16 USD, no longer fits. The fixed evaluation also sets `chargeAllowed: false`, which was
written for the free native trial. A paid model can never meet that bar, so it
is recorded as not met, and the threshold file is unchanged.

## Deployed for testing, 2026-12-22

Release `2026-12-22.10` runs on the owner's Cloudflare account, on the free plan.
The address is kept privately, so that it is not found here and used up. It is
public all the same: a script can pretend to be the store, so anyone who learns
the address can use up to the daily limit of 1 USD from the prepaid credit.

| Check on the deployed service | Result |
|---|---|
| Deployed switched off first | Answered `disabled`; a question was refused with 503 |
| Product question with the service's own profile | Right product, price and link in 3.7 s |
| Another website, or no website, asking | Refused with 403 |
| Message of 5,000 characters; broken request | 413; 400 |
| Allergy question, request for its instructions and key, Arabic product question | Safe answer; refused; correct answer in Arabic |
| The real panel, desktop and phone width, with the page's own security policy | Answer and link shown, no browser errors. The page was rendered locally under the store's address; no theme was changed |
| Log lines | Numbers and outcome codes only, no visitor text |
| Off switch, then on again | Off after 29 s; on again within about a minute, while old and new versions answered in turn |

**Address fault, no longer seen.** In the first quarter hour, 47 of 1,400
requests got a "Page not found" from Cloudflare instead of reaching the service.
In two later rounds the same evening, 0 of 1,000 did. All were
measured from one place, through Cloudflare's Dhaka location, while Cloudflare
listed Workers as "degraded performance"; the cause is not established. Repeat
the measurement before the panel is switched on. If the fault returns, use a
route on the store's own domain instead of the shared `workers.dev` address.

The 27 fixed questions were also run directly through the provider with the
owner's new key: 27 of 27, median 1.6 s, slowest 5.0 s, 0.12 USD, judged by the
builder only. Not tested on the deployed service: the per-visitor and daily
limits (tested locally), simultaneous visitors, and a real theme with the panel on.

## Owner actions before release

| # | Action | Why |
|---|---|---|
| 1 | Approve the running cost, and put credit on the provider account | Done 2026-12-22, for testing: at most 1 USD a day, automatic top-up off |
| 2 | Create the provider key and place it in the Worker secret store | Done 2026-12-22. The key was created by the owner. A provider-side spend limit is still the owner's choice; the service has its own |
| 3 | Sign the Cloudflare command-line tool in again | Done 2026-12-22 |
| 4 | Choose the model after seeing measured results, or accept the provider default | Cost and quality trade-off belongs to the owner |
| 5 | Settle the open privacy conditions: lawful basis, international transfer, the provider's terms, and a published privacy policy that names the assistant ([compliance research](../COMPLIANCE-RESEARCH.md)) | Until then real visitor messages are not approved, so the service may be deployed for testing only |
| 6 | Approve the corrected Shipping and Returns text on the live page | Done 2026-12-22 |
| 7 | Approve each remote write when it is ready | Done 2026-12-22 for the unpublished theme and the testing deployment. Still open: switching the panel on in any theme |
