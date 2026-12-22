# Source publication and theme release

## Current release — 2026-12-22

| Step | Result |
|---|---|
| Source | Commit `8f3562e`, tag `release-2026-12-22` (the merge gave it a different hash on `main`); later commits change documents and the line-ending rule only |
| Before publishing | Live theme matched the October record (154 of 154 files) and the candidate matched the reviewed record (158 of 158) |
| Published | 2026-12-22, by the owner's decision, from the unpublished theme that had been tested |
| After publishing | Downloaded again: 158 of 158 files identical to [the release record](releases/2026-12-22.json) |
| Checked live in a browser | Add to cart, change quantity, gift note, clear the cart, 14 linked addresses without an error |
| Way back | The October theme stays in the store, unpublished; [commands](OPERATIONS.md#release-and-rollback-commands) |

Not checked after publishing: phones, other browsers, form submission and checkout. The store keeps Shopify's visitor password ([access](STOREFRONT-ACCESS.md)); selling to the public needs an eligible production store and a separate migration.

## October release — 2026-10-08

The first full storefront was published after the same steps: 154 of 154 files matched, 55 browser checks passed with three documented skips, and the source and configuration tests passed 98 of 98. Its commit is `3d61bf8`, tag `release-2026-10-08`.

## Current repository boundary

This release replaced automatic dev/staging/production workflow writes with manual fail-closed verification. Credentialed browser workflows are manual; offline source/security checks can run on public-repository standard GitHub-hosted runners. The latter runner class is free under [GitHub Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions); larger runners, optional paid services and retained external artifacts require separate cost review.

`main` asks for one approving review, a linear history and resolved conversations. It has no required checks, and the rule does not bind the administrator. On 2026-12-22 the owner used that administrator right once, for [pull request #8](https://github.com/Zahidulislam2222/kindred-grove/pull/8), after an independent AI review and passing checks, because no second maintainer exists yet. The protection itself was not changed. Normal changes go through a branch and a pull request; do not force-push or weaken the protection.

The older workflow on `main` could write the live theme on every push. This release replaced it: no workflow publishes the theme on a merge, and the manual release workflows stop before any write.

## Public source checklist

1. Read native repository/branch/workflow settings and compare the remote base with local history. Fetch/reconcile changes without overwriting local work.
2. Inspect the intended file list. Exclude credentials, environment values, private dossier/memory, client documents/PDFs, browser artifacts and local connection settings. Ignore rules do not untrack an already tracked file.
3. Inspect the full proposed source and history with secret scanning; check configuration ownership, media provenance, truthful development storefront claims and documentation links. Resolve findings without disabling hooks.
4. Run applicable security/configuration tests, syntax, Theme Check, static analysis and independent review. Reuse unchanged artifact evidence explicitly; rerun behavior when code changes warrant it.
5. Stage a reviewed allowlist, inspect staged diff and scan staged content. Commit with a concrete summary, then push without force. Confirm local commit equals the remote branch commit and no private path entered the tree.
6. Open the pull request with tests, current behavior, remaining gates and the separation from live publication. Observe actual hosted checks; do not call missing or skipped gates green.

## Development and live theme delivery

Before a theme write, use native Shopify inventory to confirm the actual store, theme ID and role. Preserve a complete downloaded baseline and compare the affected files to local. If remote changed independently, reconcile locally first. Do not deploy from an actively edited worktree.

Freeze only reviewed files into an immutable artifact with path/SHA-256 manifest. Capture local gates and independent review. Immediately before upload, confirm role and baseline again. Upload the approved paths without deleting unrelated files; never include credentials or private tools.

Check both process exit status and Shopify's structured upload errors. This project observed an exit-zero response containing rejected files; success cannot be inferred from the exit code alone. Download the delivered files and require exact hashes, then exercise the real development content, market, cart, consent and navigation paths.

**The commands for every step, including rollback, are in [OPERATIONS.md](OPERATIONS.md#release-and-rollback-commands).** Published release records are in [`docs/releases`](releases/2026-12-22.json). Uploads stay manual and need the owner's approval, so the checked-in deploy workflows fail closed before theme writes.

Live publication needs a separate explicit decision for a concrete tested theme. GitHub merge does not authorize theme publication. Confirm payment/development storefront settings, product/legal/content readiness, monitoring, incident owner and rollback artifact first.

## Interrupted work and rollback

Record intended action, target, baseline, reviewed hashes and stage before a mutation. If power or transport fails after a write starts, read the actual remote state and reconcile the result; never blindly replay DNS, cart, order or deploy operations. Keep the previous working artifact and evidence.

A theme rollback restores reviewed theme files; it does not roll back orders, customer records, payments or external vendor changes. Test a rollback in an unpublished preview, compare exact hashes and exercise real behavior before any authorized live action. [Operations](OPERATIONS.md) defines future recovery targets and rehearsal criteria.

## Optional and legacy components

The checkout extension is unsupported reference source with an API mismatch; it is excluded from accepted root build/browser claims and must not be deployed from this workflow. The retired Worker has no active commerce role. Percy, paid AI review, external load tests and additional monitoring services are not required for this free publication.
