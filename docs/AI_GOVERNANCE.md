# AI-assisted engineering governance

Updated 2026-12-22. This page covers AI used to build the project. The assistant that answers shoppers is covered in [the last section](#the-shopper-assistant). This describes the current project workflow. Earlier assistant names, tool-access limitations, blanket review assertions and automatic-deployment claims are historical and are not evidence of the present environment.

## Responsibilities

The project maintainer owns scope, integration, verification and publication. Independent review occurs in a fresh context against the exact criteria and diff. Parallel implementation is used only when explicitly authorized and with separate file ownership; review is not permission to deploy or bypass required human approval.

The root agent reads the current rules, project state and evidence; writes acceptance criteria before significant implementation; researches platform behavior from official sources; and reviews integration and real flows. A reviewer who did not author a change checks it against the criteria. Independent AI review is not human approval or a legal/security certification.

## Authorization and access

Follow the user's current authorization and global rules. Available CLIs, connected browser sessions and platform APIs may be used within that scope after verifying the actual connection and target. Never infer unavailable access from a historical tool list, or infer deployment permission from possessing a credential.

One metered service is approved: the assistant's test operation, at most 1 USD a day from prepaid credit. No other paid resource, subscription, real order or external message is part of this build. Every further spending decision must stop with the user's explicit cost-warning procedure. Routine reversible implementation and authorized read-only discovery do not need repeated confirmation.

Commit, push, merge, publication and client documents each need the owner's approval for that release. The owner approved all of them for the release of 2026-12-22. Hosted release workflows fail closed before writes while reusable remote drift/parity automation is incomplete. Environment and branch protections must be observed through native platform state before claiming they enforce anything.

## Engineering gates

- Write concrete criteria or a failing reproduction first.
- Use one configuration owner per value and contextual input/output defenses; never put real secrets in source or tests.
- Preserve security scan hooks. Fix findings rather than suppressing checks.
- Run relevant automated gates and exercise the real flow; record failures, missing gates and skips separately.
- Obtain independent review, freeze the reviewed artifact, check remote drift, deploy only within authorization and prove pulled parity.
- Record escaped defects and improve the gate that missed them. Update the project checkpoint before and after notable work so power loss does not erase task state.

Human review remains a release/merge responsibility. Do not assert that a human approved a diff merely because an agent reviewed it. Do not invent a model-specific commit trailer; record only the tooling actually used when attribution is requested.

## Data and recovery

Credentials remain in approved local/platform secret storage and the ignored recovery record. The private dossier contains the durable project narrative without secrets; ignored project memory contains working checkpoints. Public docs are scrubbed outputs, not copies of private infrastructure or customer records.

No real customer data is needed for the development storefront's tests. Use synthetic fixtures and isolated carts; avoid recording password entry or complete cookie/request payloads. Do not claim that provider retention/training settings are known without checking the active account and product. Client Google Docs and `my-project-view/` artifacts are edited only on an explicit request. They are not committed with public source.

## Evidence and cost honesty

The workflow can allocate routine work to a cheaper model, but both agents consume usage and coordination adds overhead. This project has no verified account-usage meter or measured model-cost saving. Do not report invented quota percentages, time saved, manual-build comparisons or universal reliability claims.

Historical prompt examples live in [AI-WORKFLOW.md](AI-WORKFLOW.md). New public summaries should report concrete changes, actual checks, corrections and unresolved limits. Current delivery status is in [BUILD-PLAN.md](../BUILD-PLAN.md); [TESTING.md](TESTING.md) explains local versus hosted evidence.

## The shopper assistant

| Question | Rule |
|---|---|
| What may it do? | Answer from maintained page text and Shopify's read-only catalog. It cannot buy, change or cancel anything |
| Does the shopper know it is AI? | Yes. The panel says so before the first question |
| How is it judged? | A fixed set of 27 questions with pass marks set before the first run, plus unseen questions and hostile text. Repeated after every change to the model, prompt or page content |
| What if it does not know? | It says so and points to the Contact page. No live staff are promised |
| Who is responsible? | The store owner watches cost and errors; whoever edits the page content owns what it knows |
| When may visitors use it? | After the privacy notice, provider terms and AI-notice duties are settled by the merchant |

Results and known gaps: [ADR 011](adr/011-custom-read-only-storefront-assistant.md).
