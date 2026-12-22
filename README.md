# Kindred Grove

A Shopify pantry storefront with a film-led homepage, native shopping, and a read-only AI shopping assistant service. Built and maintained by **Zahidul Islam**.

[Live storefront](https://kindred-grove.zahidul-islam.com) · [Documentation](docs/README.md) · [Changelog](docs/CHANGELOG.md) · [Roadmap](docs/ROADMAP.md)

[![Security and config checks](https://github.com/Zahidulislam2222/kindred-grove/actions/workflows/ci-security.yml/badge.svg?branch=main)](https://github.com/Zahidulislam2222/kindred-grove/actions/workflows/ci-security.yml)
[![Theme Check](https://github.com/Zahidulislam2222/kindred-grove/actions/workflows/theme-check.yml/badge.svg?branch=main)](https://github.com/Zahidulislam2222/kindred-grove/actions/workflows/theme-check.yml)

Updated: 2026-12-22.

## Current release

The storefront was published on 2026-12-22 and all 158 live files match the reviewed release. All ten phases of the [build plan](BUILD-PLAN.md) are closed, each with its limits written beside it.

| Part | State |
|---|---|
| Storefront theme and seven content pages | Live |
| Cart, search, quiz, privacy choices | Live. The cart was checked in a real browser after publishing; search, quiz and privacy choices were checked on the same files before it |
| AI assistant service | Deployed and tested; its panel is not yet open to visitors |
| Uptime check with email alert | Alert delivery proven; runs every 30 minutes from `main` |
| Release recovery | Restored and proven twice, about 20 seconds of machine time each |

**Access.** The store runs on a Shopify development store, which Shopify always protects with a visitor password and which does not take real orders. The password is shared directly with reviewers; see the [access guide](docs/STOREFRONT-ACCESS.md). Selling to the public needs an eligible production store and the merchant's own business facts, listed in [project requirements](docs/PROJECT-REQUIREMENTS.md).

## Before and after

| Area | October 2026 release | December 2026 release |
|---|---|---|
| Homepage film, first picture on a slow phone | 32.4 s: the whole file was downloaded first | **4.4 s:** the film streams |
| Largest paint on a slow phone | 4.18 s | **2.44 s** (target 2.5 s) |
| A product Shopify refuses | "We could not confirm" | The shopper is told it was not added |
| A gift note typed while the cart is busy | Could be lost | The newest version is saved; it can still be lost if the shopper leaves while it is saving |
| Help for shoppers | Pages and forms | A tested assistant service: 27 of 27 fixed questions met the bar |
| Automated tests | 98 offline tests | **152 offline, 112 browser and 49 service tests** |
| Release recovery | Written procedure | Rehearsed and timed |
| Uptime alert | Not available | Email received 20 seconds after a planned failure |

Speed figures are lab measurements on one computer with a simulated phone and network ([performance](docs/PERFORMANCE.md)). Test counts are from 2026-12-22 ([testing](docs/TESTING.md)).

## What shoppers get

- A homepage film whose text follows its chapters in both scroll directions, with a pause control and a still version for reduced motion.
- Product and collection pages, quick view, search, a cart drawer and a cart page, using Shopify's own prices and stock.
- Our Story, Recipes, FAQ, Contact, Shipping & Returns, Find Your Pantry and Wholesale pages.
- Shopify's native cookie choices. Optional storage stays off until the visitor allows it.
- Keyboard support, layouts down to 320 pixels, and navigation that works without JavaScript. English and Arabic text is included; the store currently shows English.

## Architecture

```mermaid
flowchart LR
    Visitor --> Theme[Liquid storefront and Web Components]
    Theme --> CDN[Shopify CDN]
    Theme --> Cart[Shopify cart]
    Theme --> Privacy[Shopify consent]
    Cart --> Checkout[Shopify hosted checkout]
    Merchant[Merchant settings and catalog] --> Theme
    Theme -. panel, off by default .-> Assistant[Assistant service on Cloudflare]
    Assistant --> Catalog[Shopify read-only catalog]
    Assistant --> Model[Claude model]
```

- **Frontend:** Liquid Theme Blocks, CSS tokens and vanilla Web Components. No bundler and no runtime dependencies.
- **Commerce backend:** Shopify owns the catalog, stock, cart, forms, checkout and hosting.
- **Assistant backend:** one small [Cloudflare Worker](services/assistant/README.md). It can read products and maintained page text. It cannot change a cart, an order or an account, and shopping works without it.

More: [architecture](docs/ARCHITECTURE.md), [backend contracts](docs/BACKEND.md), [decision records](docs/README.md#architecture-decisions).

## Scale and reliability

The engineering targets are **10,000 → 100,000 → 1,000,000+ simultaneous visitors** and **99% availability over 30 days**. These are design targets with a written path to prove each stage. They are not measured results: Shopify runs the storefront servers, so each stage also needs Shopify's own confirmation.

- [Scalability](docs/SCALABILITY.md): traffic model, bottlenecks, stage gates and the conditions for adding services.
- [Operations](docs/OPERATIONS.md): availability indicators, error budget, alerts, incidents, release and rollback commands.
- [Roadmap](docs/ROADMAP.md): what comes next and what each step must prove.

## Security, privacy and law

- [Security](docs/SECURITY.md): trust boundaries, controls, scans and remaining work. Report a problem through the [security policy](SECURITY.md).
- [Privacy](docs/PRIVACY.md): what is stored, why, and for how long.
- [Legal requirements register](docs/COMPLIANCE-RESEARCH.md): United States, Canada and EU duties with official sources, owners and review dates. It is preparation, not legal advice or a certificate.
- [Accessibility](docs/ACCESSIBILITY.md): WCAG 2.2 AA is the target; checks done and still open are listed.

## Setup

You need Git, Node.js, the Shopify CLI and Gitleaks in the versions listed in [`toolchain.json`](scripts/config/toolchain.json). [Contributing](CONTRIBUTING.md#setup) shows how to install them. The commands are for Git Bash or another POSIX shell.

```sh
git clone https://github.com/Zahidulislam2222/kindred-grove.git
cd kindred-grove
npm ci --no-audit --no-fund
npx playwright install chromium   # the assistant tests can use CHROMIUM_PATH instead
cp .env.example .env
```

These checks need no store and no password:

```sh
node --test tests/security/*.test.cjs
npm run lint
shopify theme check --fail-level=error
npm run test:assistant            # the real page and cart scripts in a browser
```

Tests against a real store need its address, theme and visitor password in the ignored `.env` file:

```sh
node --env-file=.env node_modules/@playwright/test/cli.js test tests/e2e tests/a11y --project=chromium
```

`shopify theme dev` uploads every edit, so set the intended store and theme first. For releases, follow [the release guide](docs/RELEASE.md).

## Documentation

| Need | Start here |
|---|---|
| Everything, by topic | [Documentation index](docs/README.md) |
| How it is built | [Architecture](docs/ARCHITECTURE.md), [Backend](docs/BACKEND.md), [Design](DESIGN.md) |
| The assistant | [Decision](docs/adr/011-custom-read-only-storefront-assistant.md), [service guide](services/assistant/README.md) |
| Developer setup and settings | [Contributing](CONTRIBUTING.md), [Configuration](docs/CONFIGURATION.md) |
| Editing the store | [Merchant guide](docs/MERCHANT-GUIDE.md), [Metaobjects](docs/metaobjects/SCHEMAS.md) |
| Security, privacy and law | [Security](docs/SECURITY.md), [Privacy](docs/PRIVACY.md), [Legal register](docs/COMPLIANCE-RESEARCH.md) |
| Growth and uptime | [Scalability](docs/SCALABILITY.md), [Operations](docs/OPERATIONS.md), [Performance](docs/PERFORMANCE.md) |
| Quality and history | [Testing](docs/TESTING.md), [Defect log](DEFECT-LOG.md), [Changelog](docs/CHANGELOG.md), [Release](docs/RELEASE.md) |
| What must be true before selling | [Project requirements](docs/PROJECT-REQUIREMENTS.md) |
| Assisted development | [Workflow](docs/AI-WORKFLOW.md), [Governance](docs/AI_GOVERNANCE.md) |

## Repository layout

| Folder | Holds |
|---|---|
| `layout`, `templates`, `sections`, `blocks`, `snippets` | Liquid pages and components |
| `assets` | Styles, Web Components and media |
| `config`, `locales`, `content` | Settings, translations and maintained page text |
| `services/assistant` | The assistant service, its tests and evaluation |
| `scripts`, `tests`, `.github` | Release, capacity and availability tools, tests and hosted checks |
| `extensions` | An older checkout example that is not in use |

## License and content rights

Code is under the [MIT license](LICENSE) unless a component says otherwise. Product facts, brand identity and media are separate from the code license; check [media provenance](docs/MEDIA-PROVENANCE.md) before reusing images or film.
