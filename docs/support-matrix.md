# Support and verification matrix

Scope: local developer beta candidate, not a general-purpose production clone.
A **live URL check** means an independent CI job captured a permissioned public
example and tested the exported interaction. A **fixture check** uses original
synthetic HTML/evidence. Neither means the original site's behavior was replayed.
All exports use independent controlled code; stored state belongs to the export.

| Capability | Independent behavior | Evidence before this revision | Not reconstructed |
| --- | --- | --- | --- |
| Social feed | Local like, bookmark, optional repost, reply, compose, saved/profile views, validated reload storage; responsive snap feed when supported by geometry | [Pinned Open Social demo](eight-site-benchmark.md), source and output browser comparison, standalone file | Source ranking, follows, actual media, posts/accounts, remote delivery |
| Music | Original synthetic audio, player/seek, playlist CRUD, queue, repeat/shuffle, favorites | Browser fixtures (Linux/Windows) | Actual songs, artist catalog, recommendations, accounts |
| Ride planner | Bounded fictional place selection, three independent sample fares, simulated booking lifecycle and reload | [Pinned QuickRide passenger screen](eight-site-benchmark.md), actual browser source comparison and production snapshot tests | Real maps, geolocation, source fare rules, live driver and OTP, dispatch, payments |
| Commerce | Catalog search, category filter, details, quantity, cart, demo order; structured filter mode with matching public category labels, synthetic price/rating filters and sorts, measured responsive grid, local cart drawer and reload | [Books to Scrape, Linux/Windows](verified-examples.md); [ShopSphere local source comparison](eight-site-benchmark.md) | Real prices/ratings, photos, variant/inventory, payment, orders |
| Tasks | Empty local task list, create/complete/delete, filters and bulk actions | [TodoMVC, Linux](verified-examples.md) | Existing tasks, user accounts, original app state |
| Documents | Nested pages, paragraph/heading/checklist editing, block reorder/delete and local reload | Original browser and production snapshot fixtures | Source page content, database blocks, rich text, collaboration, cloud sync |
| Standalone block editor | Plaintext heading/text/checklist toolbar, slash insertion, reorder/delete, independent JSON, read-only, local reload | [Pinned official Editor.js example, independently rendered](eight-site-benchmark.md), production snapshot tests | Original documents, rich text, nested list indentation, exact JSON format, other tool types, actual Notion and collaboration |
| Kanban | Empty board, create/edit/delete, drag/drop and status controls | [Public Kanban demo, Linux](verified-examples.md) | Source cards, team sync, remote data |
| Analytics | Sample metric totals, date filters, chart, metric search | Browser fixtures (Linux/Windows) | Source metrics, arbitrary chart/formula behavior |
| Content and linked pages | Search, group filter, local record outlines, pagination and saved labels | [Quotes sandbox and linked tag page, Linux](verified-examples.md) | Quotation/article bodies, unobserved pages, original link actions |
| ARIA tabs | Local click/keyboard activation; explicitly titled standalone vertical examples preserve disabled controls and bounded numeric width | [W3C tabs and licensed Bootstrap vertical pills](verified-examples.md) | Original panel content, hidden source state, arbitrary handler semantics |
| Native standalone range | Independent native slider with visible public label, bounded min/max/step, keyboard/pointer and local midpoint | [Licensed Bootstrap range Steps holdout](eight-site-benchmark.md) | Source current value, form submission, custom sliders or source handler semantics |
| Native standalone select | Native single-choice menu with observed count, disabled positions and control dimensions; synthetic local choices, keyboard | [Licensed Bootstrap select holdout](eight-site-benchmark.md) | Original option text/values/state, multi-select, lists/radios, custom combobox, form and remote actions |
| Sortable native table | Visible column labels, synthetic rows, sortable header buttons and local search | [W3C sortable table example, Linux](verified-examples.md) | Original cells, private records, complex table structures |
| Arithmetic calculator | Complete visible keypad, operator precedence, keyboard, divide-by-zero handling | [Public basic calculator, Linux](verified-examples.md) | Arbitrary custom, scientific and financial formulas |
| Unit converters | Temperature, distance and mass, both directions | Browser fixtures (Linux/Windows) | Exchange rates, source service APIs and other units |
| Checklist | Explicit visible public labels, completion and reset | Browser fixtures (Linux/Windows) | Source completion state and consent/account forms |
| FAQ and local ordering | Expandable demo help or observed safe disclosure labels; independent keyboard toggles; local title sort | [W3C FAQ direct URL, Linux](verified-examples.md), browser fixtures | Original FAQ answers, hidden state, backend sorting semantics |
| Visual tokens | Measured typography, palette, layout counts; mobile/desktop checks | [Bookstore and Kanban live checks](verified-examples.md), synthetic fixtures | Pixel parity, complex animations, external fonts and images |
| Dynamic JavaScript | Explicit opt-in networkless Linux Docker worker, bounded prepared scripts | [JavaScript Quotes sandbox, Linux](verified-examples.md) | Arbitrary module graph, live API data, source interaction replay |
| Provider planning | Optional server-configured OpenAI-compatible endpoint; constrained renderer/module decisions; local fallback | Mock HTTP provider tests and synthetic planner benchmark | Live model quality, provider-specific compatibility or unlimited cost |
| Portable export | Standalone HTML; editable HTML/CSS/JS ZIP with dependency-free loopback server | [Windows/Linux export checks](verified-examples.md) | Production hosting, authentication and shared persistence |

Latest confirmed historical baseline for these capabilities: [CI run 52511734301](https://github.com/sanssolstice/website-cloning-agent/actions/runs/52511734301), commit `d9af25cd42bcd95d748d01099add807443e5caa7`. Subsequent commits need their own independent CI result. Standard install, unit, browser, API and build regressions run on Windows and Linux; only bookstore is a direct live gate on Windows. The optional isolated renderer is Linux Docker only. macOS has not been independently verified.

Latest already-confirmed independent regression for the prior CHATZ checkpoint: [CI 52782178604](https://github.com/sanssolstice/website-cloning-agent/actions/runs/52782178604), commit `4fc3e72` (all three jobs on exact rerun). Six licensed independent locally rendered alternatives have measured comparisons; none is a live original eight-site pass. Latest prior exact CI [52864179039](https://github.com/sanssolstice/website-cloning-agent/actions/runs/52864179039) passed for `6b1f9e8` (Linux, Windows, isolated renderer).

## Failure behavior

- Enter a permissioned public HTTP(S) URL with no query or fragment; private or special-use addresses, unsafe redirects and unsupported responses fail explicitly. Do not use private or signed path-based URLs.
- Static capture has limited coverage on client-rendered shells. A permissioned rendered HTML snapshot can help without executing source scripts or sending its data to a provider. The isolated worker is experimental and separately opt-in.
- Source network has one shared 45-second deadline; optional failures can retain partial evidence. Browser/model/verification have separate limits. A failed or incomplete local check remains visible; it does not establish source parity.
- The dashboard retains the last completed export after a failed request; transport failures and invalid response envelopes are shown without raw diagnostics. A new completed response resets the preview. Verification has a 25-second work budget and up to a 2-second active-browser cleanup budget; a late launch is closed without starting expired checks. These limits do not guarantee that a crashed underlying browser process can always be terminated.
- Visible selection menus, radios, listboxes and numeric/range controls (plus explicit non-hidden focusable custom roles without rendered geometry) are counted as unsupported source behaviors except the narrow independently rendered standalone native range and native select cases above. Native select option text, current values and hidden controls are not collected as generic evidence. A local filter or slider is not proof of original source handler behavior.
- A valid model response does not prove real-world accuracy. The no-key baseline is tested independently; no paid provider is required or automatically called.
- The app is loopback-only and lacks production authentication, tenant isolation and hardened deployment controls. Do not expose it publicly.

Start with [verified examples](verified-examples.md), read [release gates](beta-release-checklist.md), and use [troubleshooting](../README.md) when a source fails. Report unsupported or partially supported features as such, not as a successful full clone.

### December 30 privacy and coverage checkpoint

The exact previous checkpoint [727d041](https://github.com/sanssolstice/website-cloning-agent/commit/727d04178c5b6d5da919a630ed9e33f91afd0f33) independently passed [CI 52639600469](https://github.com/sanssolstice/website-cloning-agent/actions/runs/52639600469), all three jobs (Linux regression, isolated renderer, Windows portability). The real local model pilot still failed its strict provider-only criterion; see the separate benchmark.

A new original adversarial HTML test identified 15 sentinel strings in the old static evidence, from nested unsupported widgets, collapsed content and semantically hidden markup. The static observer now excludes those descendants from generic headings, controls, labels, links, images and records, and sanitizes nested text traversal. The updated fixture contains zero of the sentinels in evidence or exports. This is a specific regression, not an exhaustive sensitive-data detector. Only use permitted public sources.

Unmapped disclosure and accordion controls count as unsupported. The [W3C accordion form example](https://www.w3.org/WAI/ARIA/apg/patterns/accordion/examples/accordion/) was tested using downloaded public HTML (four page-level unmapped disclosure targets); exported local checks and offline mobile limitation reporting pass. The cloud shell's direct DNS lookup failed, so this is not a direct-URL result; the independent CI workflow now includes the direct URL test. Original accordion form behavior, inputs and validation are not reconstructed.

## Public holdout baseline
See [eight-site benchmark](eight-site-benchmark.md) for separate source-access,
local fixture, and unverified feature coverage. Visible native video controls
can now produce an offline silent original sample player (play, pause, seek,
speed, captions, next, search and saved clips); original streaming media and
source accounts are never imported.

A custom visible video element with independently visible seek and playback
controls is also supported without a native controls attribute. A centered
standalone player with measured geometry receives a focused local layout,
timeline, mute, volume, loop and fullscreen controls (fullscreen subject to
browser support). See the pinned Plyr component comparison in
[eight-site benchmark](eight-site-benchmark.md), including exact measured
player rectangles and actual source/output functional checks. This is
licensed independent component evidence, not live YouTube parity.

- Local channel chat (observed composer + create-channel navigation):
  independent channel creation, local message send/search, channel
  isolation and bounded reload persistence. No source users/messages,
  direct messages, credentials, attachments, presence or network delivery.
  CHATZ is the independent licensed comparison target, not Discord.

2027-01-01: explicitly titled standalone accordion/disclosure examples may now yield a dedicated local label-only disclosure workflow (no unrelated collection). Actual independent Bootstrap Always open source comparison verified click/keyboard and multiple open panels on mobile and desktop; no imported body or original initial state. Complete homogeneous standalone named native groups and consistent Bootstrap collapse groups can preserve exclusivity; unsafe, nested form, incomplete/mixed groups remain unmapped. Other original grouping semantics are not guaranteed. See [verification details](verified-examples.md).
