# Security — Kindred Grove

Reviewed 2026-12-22. This is an evidence register for a Shopify theme and its assistant service, not a security certification. [BUILD-PLAN.md](../BUILD-PLAN.md) records the release gates; [COMPLIANCE-RESEARCH.md](COMPLIANCE-RESEARCH.md) records applicability questions.

## Boundaries and current controls

| Boundary / threat | Control or decision | Evidence / remaining gate |
|---|---|---|
| Public wholesale input causing Admin API writes | Retire the proxy; retain native Shopify contact | Local Worker returns 410 without reading request/env or calling network. Three regression tests passed. Remote removal is not claimed. [ADR 009](adr/009-retire-wholesale-admin-proxy.md) |
| Accidental source secret disclosure | Default Gitleaks detectors; narrow root credential-file exclusions | Full Git-history scan returned zero findings on 2026-12-22; every commit is scanned before it is made; a planted test secret is blocked |
| Private recovery files entering Git | Ignored credential, environment, dossier and memory paths | Ignore/tracking/history checks passed for these paths; local copies remain sensitive |
| Test target/password misconfiguration | Validated Node test boundary; independently bound preview target; reject URL credentials and conflicting password aliases | 152 offline tests on 2026-12-22, including page, form and submitter origin and POST checks. The October browser gate covered the real cart and consent controls. Password-entry recordings are disabled |
| Inline merchant JSON breaking HTML/script context | Replace raw script interpolation with context-safe data transport | Escaped template configuration and hostile-delimiter tests passed source review; actual Quiz rendering, five-question flow, result navigation and reload passed on the alternate template |
| Optional tracking/storage before consent | Native privacy API and fail-closed theme processing; retire automatic telemetry loading | Native banner all 299 region entries configured and persisted on 2026-09-24 (the admin showed 237 regions on 2026-12-11; difference unexplained); actual choices/withdrawal/reload passed, plus two explicit GPC/DNT emulation checks. Platform/app processing is separate |
| API-derived URLs and HTML attributes | Scheme/origin validation, context escaping or safe DOM APIs | Bounded URL/response tests and independent source review passed; no blanket XSS mitigation claim |
| Supply-chain / CI trust | Locked installs, pinned tools/actions, explicit missing-prerequisite failures | Pinned workflow and tool configuration; license and vulnerability gates; all four hosted checks passed on 2026-12-22 and both main packages report no known vulnerability. No check is set as required on `main` yet |
| Theme overwrite or stale deployment | Remote snapshot, local reconciliation, unpublished verification, pull-back hash parity | 158 of 158 live files match the reviewed release of 2026-12-22; the October release is kept in the store and restores in about 20 seconds of machine time |
| Credential/access abuse | Least privilege, protected credentials, review of active integrations | Existing credential scope and platform-role audit remains incomplete; MFA is a merchant/account responsibility |

The earlier historical document described broad risks as “mitigated” without current evidence. Those claims are withdrawn. In particular, a browser honeypot/timer is not server-side rate limiting, encryption does not eliminate credential risk, and a successful HTTP response does not establish a successful business operation.

## Assistant service

The service is a separate Cloudflare Worker with its own trust boundary. It is deployed and tested; its panel is off in the store.

| Threat | Control | Remaining gate |
|---|---|---|
| Text that tries to change the assistant's orders | Shopper messages, page text and catalog results are treated as data; it has no tool that writes; hostile text was part of the evaluation | A determined visitor can still get odd wording; repeat the evaluation after every change |
| False prices, links or contact details | Each sentence is checked before it is shown; prices must come from the catalog; output is written as text, never as HTML | The filter cannot recognise every false statement, for example about delivery; the instructions and page content are the main defence |
| Someone running up the bill | Limits per visitor and per day, a daily money limit held before each question, prepaid credit without automatic top-up | A script can imitate the store's address, so someone using several network addresses could use up one day's budget |
| Leaking the provider key | Stored only in the host's secret store; never in source, settings or logs | A spend limit at the provider is recommended |
| Reading other people's messages | No message text is stored or logged; every conversation stays in the visitor's page | The provider's own retention applies; see [privacy](PRIVACY.md) |
| New web address in the page's security policy | The theme allows the service's address only while the panel is on | Check again when the panel is opened |

## Native form boundary

Wholesale remains a Shopify Liquid contact form with its native validation and platform-owned protections. The optional browser cooldown is disabled by default, in memory only, and a UX aid. Errors render as text; the theme does not fabricate a queued/success response or forward an inquiry to a second service. No real inquiry email was sent during local verification.

Shopify documents [contact forms](https://shopify.dev/docs/storefronts/themes/customer-engagement/add-contact-form) and [storefront CAPTCHA](https://shopify.dev/docs/storefronts/themes/trust-security/captcha). The presence of a Liquid form is not proof that every platform anti-abuse setting was exercised. Do not bypass challenges in tests. Any future backend needs reviewed authentication/authorization, bounded parsing, admission control, idempotency and cost/capacity limits before exposure.

## Output and browser security

Escaping must match the destination: HTML text, attribute, URL, script data and rich content are different contexts. `json` serialization alone is not proof that an HTML script closing delimiter is safe. `strip_html` is not a universal sanitizer. Merchant-authored content can still cross a security boundary when apps, imports or compromised accounts supply it.

Review dynamic URL sinks, not just visible titles. Product/media URLs need accepted schemes and appropriate origins before insertion; escape attribute delimiters where string-built HTML remains. Request cancellation and response validation also protect against stale or malformed results. The release of 2026-12-22 passed its output regressions and an independent review by an AI reviewer; a person has not reviewed it.

The layout has a meta CSP. Its source is authoritative; do not copy a stale directive list into this document. It currently permits inline scripts and broad Shopify hosts for platform compatibility. It is defense in depth, not a complete XSS defense. A theme cannot use a meta tag to configure every response-header control; for example, frame-ancestor protection needs the serving platform. Verify compatibility against the actual custom domain, checkout, media and consent flows before narrowing directives. [MDN CSP guidance](https://developer.mozilla.org/en-US/docs/Web/HTTP/CSP).

## Secrets and scan coverage

Never put Admin API credentials into Liquid, assets, tests, fixtures, logs, command arguments or public documentation. CLI consumers use environment variables; public `.env.example` values are safe example values only. Privileged tokens do not belong in browser configuration. A public integration identifier is not a private API key, but still needs accurate purpose and vendor documentation.

`.gitleaks.toml` inherits default rules and excludes only exact root credential paths. The regression fixture proves shipping scripts, docs, tests and `.env.example` remain scanned, including nested files that resemble private root names. Upstream Gitleaks 8.30.1 still excludes dependency lockfiles and binary files; inherited exclusions are a documented limitation, not a scanned-clean claim for those files. The installed edit hook and independent scans complement code review; neither establishes absence of all vulnerabilities.

Private credential/recovery paths were ignored, untracked and absent from the inspected Git history. A local recovery file remains sensitive to device compromise and backups. Do not paste it into issues, test reports or support requests. If a real credential leak is found, rotate the credential first, then assess history/artifact cleanup and affected access; deleting a file alone does not revoke a token.

## CI and release trust

The repository is public. On 2026-12-22 the hosted Gitleaks workflow is disabled by inactivity (the same scan runs before every commit), and `main` asks for one approval but has no required checks and does not bind the administrator. Checked-in workflows and a branch-protection reference do not prove hosted enforcement. Record any later native change separately.

Never use green skipped jobs as release evidence. Missing credentials are a blocked/failed prerequisite. Do not expose secrets to untrusted pull-request code or use `pull_request_target` to execute it. Pin action references to verified commits and install the locked test harness. Percy or paid AI review is not part of the required free gate.

A release needs the tested revision, intended actual theme role, remote drift check and post-upload parity. The existence of a GitHub Environment name does not prove required reviewers are configured. Never claim a production deployment is approval-protected without querying the actual configuration.

## Privacy, data and observability

Shopify remains a processor/platform dependency. Native privacy policy and opt-out configuration were observed, and the cookie banner was configured for every listed region on 2026-09-24 (237 regions shown on 2026-12-11; the difference is unexplained). Shopify Network Intelligence remains enabled; its disable flow would uninstall Shop, so it was cancelled. This theme cannot claim platform-wide absence of analytics or sharing.

Theme-owned optional tracking must fail closed without the relevant permission. Diagnostic payloads must not include shopper fields, arbitrary exceptions containing form data, URLs with identifiers, cart tokens or raw upstream responses. Browser tests must not persist password entry or live customer data in artifacts. Merchant identity, retention, rights requests, processors and actual regional obligations still require documented business facts.

## Reporting and response

### Threat and future-control register

| Threat / trust boundary | Existing mitigation | Remaining qualification |
|---|---|---|
| Merchant data entering HTML/script/URLs | Contextual escaping, escaped configuration transport, shape/size validation and same-origin route checks | Review every new rendering context; an HTML-escaped unsafe URL is still unsafe |
| Admin credentials exposed to shoppers | Secrets remain environment/private-store inputs; no per-visitor Admin API request | Verify every staged/history tree and recovery file boundary before publication |
| Incorrect or repeated cart side effects | Intent serialization, bounded reads and reconciliation; no blind retry after uncertainty | Test representative variant/stock/error cases; platform cart behavior remains Shopify-owned |
| Optional data processing without permission | Purpose-specific native consent plus platform permission; GPC/DNT denials and owned-state cleanup | Inventory actual app/pixel/platform behavior and rehearse rights/retention operations |
| Untrusted change entering release | Scoped branch, pinned toolchain/actions, source tests/scans and independent review | Make the hosted checks required on `main` and add a second human reviewer |
| Overprivileged merchant access | Platform supports separate access roles; visitor password is distinct from admin login | Merchant verifies MFA, least privilege, recovery access, revocation and account audit |
| Unsafe optional backend | Former public wholesale side-effect Worker retired; the assistant service is read-only | Any new service needs [backend admission criteria](BACKEND.md), authorization, idempotency, durable admission and bounded work |
| Supply-chain or unsupported extension | Lockfile/scans; isolated old extension has no accepted runtime role | Triage alerts, verify registry versions and migrate the unsupported extension only through a separate approved app project |

Use [OWASP ASVS](https://owasp.org/projects/asvs) as a requirements and verification framework when expanding server-side services. Apply authentication, object-level authorization, injection prevention, session isolation, validation, secret management, logging minimization and recovery to actual applicable boundaries. ASVS use is not a certification, and theme-only checks do not validate Shopify's internal infrastructure.

The only metered provider is the assistant's, within the daily limit above. No paid scanner or telemetry is active. Preserve the installed scan hook; fix any finding rather than bypassing it. Public reports identify severity/component/status without customer data, private access details or usable credentials. See the repository's [reporting policy](../SECURITY.md).

Use the repository's private vulnerability reporting channel only if the repository owner has enabled it; otherwise obtain a verified private contact from the maintainer. No security mailbox or response SLA has been verified, so this document does not invent one. Do not post an exploit, customer data or credentials in a public issue.

Record escaped defects in `DEFECT-LOG.md`, preserve a redacted reproduction and add the missing gate. Incident detail and recovery access belong in private project records. See [OPERATIONS.md](OPERATIONS.md).
