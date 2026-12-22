# Performance evidence and budgets

Updated 2026-12-22. Lab comparisons and homepage readings on the real store are below. Lighthouse scores and Core Web Vitals from real visitors have not been measured. The budgets below are configuration targets, not achieved results or enforced remote branch checks.

## Configured targets

`lighthouserc.json` owns the assertions and uses three simulated desktop runs. Its current settings require performance ≥0.90; accessibility, best practices and SEO ≥0.95; LCP ≤2.5 seconds; CLS ≤0.10. Warning budgets include FCP ≤1.8 seconds, TBT ≤200 ms, document ≤50 KiB, scripts ≤200 KiB, styles ≤100 KiB, images ≤500 KiB and ≤50 requests. Inspect the file for the complete current values rather than copying new defaults into scripts.

A desktop simulation does not establish mobile performance. TBT is a lab diagnostic, not a measured field INP. The manual Lighthouse workflow requires its own configuration and verified run; hosted status has not been established.

## Source-observed design

- Liquid renders initial content. Theme components use vanilla JavaScript and deferred loading; no application bundler is required to render the storefront.
- `snippets/image.liquid` emits dimensions, responsive Shopify image URLs, lazy loading by default and optional priority hints. Audit direct image markup separately; this helper does not prove every image is correctly configured.
- The layout preconnects to Shopify's image CDN and emits font-face declarations with swap behavior. Critical CSS and the external style chain need byte and paint measurements before performance claims.
- The direction-aware header reserves physical layout height while its visible-height variable controls the hero stage. Browser geometry tests cover hiding/revealing without adding an empty band; actual video/chapter/reduced-motion checks passed in Phase 2.
- Reduced-motion mode retains the poster and avoids loading the journey video. Failed media must preserve shopping access; these behaviors have dedicated browser cases.
- Optional custom Sentry/Web Vitals loaders have been removed locally. There is no active theme RUM pipeline established by this work. Platform/app scripts remain separate.

## Local lab comparison, 2026-12-22

`scripts/performance/lab.cjs` renders the theme's real layout, header, home section and assets on loopback and measures them in Chrome 159 with fixed network and processor limits (`scripts/performance/profiles.json`). Medians of three cold-cache runs, no consent banner, two products. **This is a local lab, not the Shopify-hosted page and not field data.** The hosted page is behind the store password, and a password page is not valid evidence, so the hosted measurement is still Unverified.

| Measure | Phone before | Phone after | Desktop before | Desktop after | Budget |
|---|---:|---:|---:|---:|---:|
| Largest contentful paint | 4.18 s | **2.44 s** (2.35–2.74) | 0.91 s | 0.69 s | 2.5 s |
| Layout shift | 0.00 | 0.00 | 0.002 | 0.002 | 0.1 |
| Blocking time | 200 ms | 209 ms | 0 ms | 0 ms | 200 ms (warning) |
| Film: first frame | 32.4 s | **4.4 s** | 5.5 s | 0.9 s | — |
| Film: bytes in the test visit | 5.5 MB | 1.0 MB | 5.5 MB | 4.0 MB | — |
| Images | 737 KB | 514 KB | 866 KB | 593 KB | 500 KB (warning) |
| Film: catch-up after a fast scroll | 0.07 s, only after the full download | 1.0 s | 0.02 s | 0.25 s | — |

Phone: 390×844, 4× slower processor, 1.6 Mbit/s, 150 ms delay. Desktop: 1440×900, 10 Mbit/s, 40 ms. "Before" is the previous film loader with the previous images. The desktop "after" column was measured before the film was made to wait for the main image. A phone at 390 px showed a layout shift of 0.087 in a separate slow-script run, because the no-JavaScript menu is shown until the header script starts; that is inside the budget but close to it.

What changed:

1. **The film streams.** It used to be downloaded completely before the first frame. It now plays from the server and falls back to the complete download only when the server does not support seeking, which the local Shopify media proxy may not. `scripts/performance/film-check.cjs` proves streaming, the fallback, a missing file, reduced motion and removal.
2. **The film waits for the main image**, so the two no longer compete for bandwidth.
3. **Five images were exported again** from their originals at WebP quality 78, 29–38% smaller. Similarity to the original (SSIM) is 0.968 to 0.985; side-by-side views showed no visible difference, and the transparent product image keeps its transparency.

The cost of streaming is a slower catch-up when a visitor on a slow connection scrolls quickly through the film. The poster or the last frame stays visible meanwhile.

Optional product UI now uses the reviewed bounded request/cancellation runtime. No automatic cart-write retries are allowed: an interrupted response can leave the server-side outcome unknown.

## Reproducible regression checks

1. Record theme revision/role, route, market, viewport, device/profile, cache state, consent state and tool version. Hide the native preview toolbar only through Shopify's supported preview configuration when appropriate; verify the intended theme still renders.
2. Confirm real content before measuring. Password pages, bot challenges and wrong-market unavailable products are not valid shopping performance observations.
3. Retain reports without credentials or customer data. Compare like-for-like runs; report medians and variation, not a cherry-picked score.
4. Inspect the changed request waterfall, media bytes, long tasks and layout shifts. Fix regressions before considering a budget change. Any budget adjustment requires a reason and separate review.
5. Keep keyboard, reduced-motion and cart behavior passing alongside speed checks. Fast rendering does not excuse broken purchase behavior.

[SCALABILITY.md](SCALABILITY.md) separates concurrency from throughput and documents local workload simulator observations. [OPERATIONS.md](OPERATIONS.md) defines the unmeasured 99% availability target and recovery gates. Neither a Lighthouse score nor a local workload simulator establishes Shopify capacity or uptime.

## Hosted readings, 2026-12-22

Homepage of the real store, desktop Chrome on the maintainer's fast connection, signed-in preview, United States market, five loads of the new theme and four of the live one, taken in turn. Most files were already in the browser's cache; the first load of each theme is listed apart.

| | October theme | December theme | Budget |
|---|---|---|---|
| First load: largest paint | 3.1 s, of which 1.5 s waiting for the server | 2.0 s, of which 0.6 s waiting | 2.5 s |
| Later loads: largest paint, median | 0.76 s (3 loads) | 0.76 s (4 loads) | 2.5 s |
| Layout shift | 0.002 | 0.002 | 0.10 |
| Film | Downloaded whole by script, then kept in the cache | Requested by the player, 5.5 MB counted on each load | none set |

On this connection the two themes are equally quick on later loads. One first load each is too few to call the December theme faster. The film's advantage is on slow connections and is shown only in the local comparison above. The repeated film transfer counts against repeat visitors on metered connections and is an open point for the next media pass. Not measured on the real store: a phone, a slow connection, a visitor without the admin preview bar, or field data.
