# Eight-site reconstruction benchmark

Requested targets: YouTube, Spotify, Trello, Notion, Amazon India, Uber,
Discord and Instagram. These are holdouts, not hard-coded template selectors.
The target is independent reconstruction of authorized visible interfaces and
locally usable workflows. Public HTML cannot establish parity with private
backends, licensed media, live catalogs, accounts, payments or real services.

## Baseline, 2026-12-30 (11:59–12:01 IST)

Baseline branch was `4529d14d897b3c19dd65de3af2726280ee51c193`.
The direct pinned-IPv4 root-only runner attempted all eight domains in
the cloud execution environment. All eight returned DNS EAI_AGAIN before a
source HTTP request; no live reconstruction, visual audit or functional
comparison could run. The normal environment's public robots.txt transport
returned HTTP 200 for each policy separately. Amazon India explicitly blocks
ChatGPT-User/OAI-SearchBot; Instagram blocks unspecified agents. These sites
are not eligible for automatic observation under those policies. The other
six policies did not prohibit the root for the benchmark agent/user-fetch
agents as parsed on that date, but permission and successful capture were
not established. A subsequent public homepage fetch was not authorized
by the environment's safety review; no result is used and no workaround
is attempted.

| Site | Direct capture | Separate robots policy | Core workflow coverage at this historical baseline (offline fixtures only) | Missing before source parity |
| --- | --- | --- | --- | --- |
| [YouTube](https://www.youtube.com/) | DNS unavailable | root not disallowed | Native video player with original silent demonstration clips, seek, speed, captions, queue, search, saved clips | actual public layout, source navigation and video-specific metadata/behavior |
| [Spotify](https://open.spotify.com/) | DNS unavailable | root not disallowed | Local non-musical test audio, playback controls, playlist creation/editing and persistence; independent local audio-file import and queue | source menu, full library navigation, licensed catalog unavailable |
| [Trello](https://trello.com/) | DNS unavailable | root not disallowed | Local Kanban, task status, drag/drop, persistence | observed board view, list management and richer card details |
| [Notion](https://www.notion.com/) | DNS unavailable | root not disallowed | independent local nested pages, paragraph/heading/checklist blocks, rename/reorder/delete, reload persistence | actual source page hierarchy, editor semantics, collaboration and cloud sync |
| [Amazon India](https://www.amazon.in/) | DNS unavailable | disallowed for user-fetch agents | Catalog search, local cart and synthetic order | authorized public product page layout, variants, richer order details |
| [Uber](https://www.uber.com/) | DNS unavailable | root not disallowed | no ride workflow | local address fields, simulated fare and trip status, maps with authorized data |
| [Discord](https://discord.com/) | DNS unavailable | root not disallowed | no messaging workflow | local servers, channels, messages, state |
| [Instagram](https://www.instagram.com/) | DNS unavailable | disallowed for unspecified agents | generic content navigation only | local feed, uploads of original user content, comments, likes, bookmarks |

**Actual source parity: 0/8 verified**, not 0/8 demonstrated failures of
the app itself. Marketing pages and login walls are not evidence of the
logged-in app. Synthetic fixture successes must not be represented as
live-site passes.

## Reproducible runner

Run only from a network where direct public DNS is available and only if
you are authorized to observe these public pages:

```sh
npm ci
npx playwright install chromium
node scripts/benchmark-public-apps.mjs --permission-confirmed
```

This explicit, non-CI baseline requests robots.txt then at most the root
HTML once per site, using verified public IPv4 DNS pinning. It honors
user-fetch agent restrictions, fails closed on unknown policy, does not
follow redirects, does not load source scripts, CSS, images or media, does
not send anything to a model, and does not crawl secondary routes. It uses
the real inert observer, standalone renderer and browser verification.
It reports status, visible evidence counts, local interaction check names,
and measured typography/color/collection comparisons, not raw source HTML,
catalog media or credentials. Root-only HTML without CSS is a deliberately
conservative baseline, not a pixel fidelity measurement. It does not
exercise the app's full source-fetch pipeline with styles/secondary routes.
No output is proof of private source functionality.

Use an independently authored public-app fixture or an explicitly
authorized source snapshot when access is unavailable. Do not change
identity or network to bypass a site's restrictions. Keep offline fixture,
actual public evidence and external-private service coverage separate.

### Document workspace checkpoint (December 30)

The previous video/benchmark commit passed independent [CI 52695814579](https://github.com/sanssolstice/website-cloning-agent/actions/runs/52695814579). An original document-editor fixture supplies a visible editable main region and explicit page/block controls; editor contents are excluded, and an independent workspace starts empty. Nested pages and editable typed blocks are local only. Preview edits are temporary; standalone/loopback exports persist per browser origin. No Notion homepage or workspace was recovered; source parity remains 0/8.

## Independent analogous applications (2026-12-30)

User requested independent alternatives when originals deny access. The first
actual holdout is [TaskFlow](https://github.com/mooceanstudio/taskflow-kanban),
MIT-licensed source [commit 1fc15cb](https://github.com/mooceanstudio/taskflow-kanban/commit/1fc15cb0ba263c207ce70e95ba14919ba6dd8fe3),
a separately authored Trello-like Kanban app with light/dark themes, multiple
boards and richer cards. We reviewed its dependency-free source and ran it in
a clean browser, serving only pinned known files through local browser routes
and blocking all other requests. We rendered its actual DOM, supplied a
permissioned inert snapshot with its reviewed stylesheet only for observation,
then generated an independent application. This is not a live website URL
test, and the original app's code is not included in the generated app.

| Measurement / interaction | Source | Before change | After change |
| --- | --- | --- | --- |
| Desktop lane left positions (1440px) | 20, 336, 652 | No lanes | 20, 336, 652 |
| Desktop lane width | 300px | No lanes | 300px |
| Mobile lane left positions (390px) | 20, 368, 715 | No lanes | 20, 368, 716 |
| Mobile lane width | 332px | No lanes | 332px |
| Mobile horizontal board scroll | Yes; document width 390px | Generic stacked tasks | Yes; document width 390px |
| Background | #f4f5f7 | Matched | Matched |
| Heading size desktop/mobile | 19.2/16.8px | 27/24px | 20/17px |
| Desktop/mobile first lane top | 131/220px | No lanes | 219/362px (still different) |
| Empty lane height | 132px | No lanes | 181px (still different) |
| Create card with description, priority, label | Pass | Not supported | Pass |
| Move card between lanes, reload, search by label | Pass | Not supported as a board | Pass |

Initial output reported local checks passed despite no Kanban lanes.
The root cause was recognition of “Add task” but not “Add card.” We repaired
general structural recognition, bounded lane geometry, card metadata, and
search, with no TaskFlow domain or brand rules in the agent. The independent
browser harness tests source and generated app separately, including actual
reload state, and asserts horizontal geometry within 2px at both viewports.

Still missing: multi-board and column CRUD, in-column drag ordering, undo/redo,
JSON import/export, exact vertical spacing, dark-mode parity, and richer
source toolbar details. Actual eight named original-site parity stays 0/8.
Only one independently sourced alternative has been tested so far.

Reproduce after reviewing and checking out the exact pinned MIT source:
```sh
git clone https://github.com/mooceanstudio/taskflow-kanban.git /tmp/taskflow
git -C /tmp/taskflow checkout 1fc15cb0ba263c207ce70e95ba14919ba6dd8fe3
npm ci
npx playwright install chromium
node scripts/benchmark-taskflow-holdout.mjs /tmp/taskflow
```
The harness validates all eight source-file SHA256 hashes before isolated
browser execution. It does not clone/download the source itself and never
makes external source requests. License and source links remain attributed;
no external source file is committed to this project.

[Automation Exercise](https://automationexercise.com/) explicitly offers a QA
practice storefront. A separate root-only direct capture attempted on the
same date failed with DNS EAI_AGAIN before HTTP. No alternate identity or
network workaround was attempted and no source comparison ran.

## Second independent alternative: Plyr (2026-12-30 17:01 IST)

Video/YouTube-like family. [Plyr](https://github.com/sampotts/plyr), MIT,
published package `plyr@3.7.8` (npm integrity
`sha512-yG/EHDobwbB/uP+4Bm6eUpJ93f8xxHjjk2dYcD1Oqpe1EcuQl5tzzw9Oq+uVAzd2lkM11qZfydSiyIpiB8pgdA==`).
The initially shortlisted JPROJECT-1 documentation repository at
`e54dd07b1b9cabe635efe96d7a3a1ae6c95ef987` had no player implementation at
the indicated filenames, so it was not counted as a runnable benchmark.
Plyr's independently authored player implementation is exercised using its
documented HTML5 initialization, not its full live website. The neutral
wrapper contains original silent synthetic video and original captions;
no source video, music, protected assets, external icon/CDN requests, or
third-party account was used. The reviewed build's local JS/CSS/SVG icon
files and MIT license are pinned by SHA256 in the harness; none are copied
into the reconstruction export or committed here.

Initial baseline `4bb329e` observed actual custom Play, Mute, Enable captions,
Settings and Enter fullscreen controls, but native controls had been
removed by the independently running player. It inferred a generic content
collection and produced **no video at all**, even though local checks
reported passing. The repair detects an actual visible video plus a visible
labeled seek slider and playback controls, without site-specific classes
or domains. It captures numeric geometry rather than source CSS and uses
a focused player instead of a generic collection when evidence indicates a
centered standalone player. Media's intrinsic height is unknown during inert
observation; a 16:9 original sample is used, not imported source media.

| Browser viewport | Independent source video (x, y, width, height) | Generated real player |
| --- | --- | --- |
| 1440x900 | 240, 71, 960, 540 | 240, 71, 960, 540 |
| 390x844 | 16, 71, 358, 201 | 16, 71, 358, 201 |

The generated player rectangle matched within 2px for all four dimensions;
background #111827 and 16/32px body/heading matched. These are measured
rectangle and typography comparisons, not pixel parity: source overlays,
icons and settings menu styling differ, and accent text is intentionally
changed for readable contrast. Height agreement comes from the two original
16:9 sample media instances, not an observed source intrinsic ratio.

Actual independently executed source and generated UI both passed play/pause,
seek slider, mute/unmute, volume slider, 1.5x speed, original local captions,
and fullscreen enter/exit in Chromium. Generated loop on/off and generic
queue, search and saving also passed; source loop and source playlists were
not independently verified. No external requests or uncaught errors were
observed. Source native-video quality selection, adaptive streams, PiP,
timeline hover thumbnails, keyboard shortcuts beyond basic controls, and
full YouTube watch/feed/channel functionality remain unverified or absent.
No model call was made for this benchmark.

Reproduce from a separately reviewed package (extract only the listed files;
package has no audio/video media files):
```sh
npm pack plyr@3.7.8 --ignore-scripts
mkdir -p /tmp/plyr-holdout
tar -xzf plyr-3.7.8.tgz -C /tmp/plyr-holdout package/LICENSE.md package/dist/plyr.js package/dist/plyr.css package/dist/plyr.svg
npm ci
npx playwright install chromium
node scripts/benchmark-plyr-holdout.mjs /tmp/plyr-holdout/package
```
Two independent locally rendered alternatives now have functional source vs
output comparisons (TaskFlow board and Plyr player); real live-URL parity of
the eight requested sites remains **0/8 verified**. Next independent targets:
music player, block editor, chat, rides, social, storefront. Prioritize a
licensed chat or local player and generalize evidence from its real UI.

### Independent chat candidate: CHATZ
MIT [CHATZ](https://github.com/TheRobotWorx/CHAT) at pinned commit
`2dae501057045078b146ffda532024769c96d502`: browser-local chat, channels
and messages, dark two-panel desktop design. Source code was reviewed,
licensed, and served only in an isolated browser using hash-pinned
Bootstrap 5.3.0 and Font Awesome Free 6.4.0 files (the remote placeholder
image is denied). No external service or actual account is used. The
benchmark uses its local register function with deliberately fake values
only to enable its actual channel creation UI, never replicating source
authentication. Source UI creation, message send, channel isolation,
reload persistence, and search count passed. Initial blank chat is observed
as inert rendered HTML; no private messages, contact labels, source
credentials or source scripts are retained by the generated export.
Disabling the structural chat evidence in a controlled ablation produces
an unrelated generic collection even when local checks pass, not a chat.
The generic recognition now requires a clearly labeled message composer,
adjacent action, visible channel navigation and create-channel affordance.
Capability is local-only and does not call a model. The generated workspace
retains bounded synthetic channel/message data, with local filtering and
no external requests. Source direct messages, identity/profile,
attachments, member presence, remote delivery and exact icons are not
reconstructed. Search in the source reports a match count; the output
filters local messages instead. Both are tested against the same message.

Reproduce using the exact reviewed source files and dependency files
listed (with SHA256) in `scripts/benchmark-chatz-holdout.mjs`. Extract
only those files from bootstrap@5.3.0 and @fortawesome/fontawesome-free@6.4.0
npm packages; supply directories as arguments. No model or real website
network calls are made. This is an independent licensed local source,
not Discord or a live Discord URL test.

Measured desktop chat pane: x=260px, width=1180px at 1440px viewport;
source and clone match. At 390px both have x=0, width=390px, side navigation
initially hidden. Both main #36393f and side #2c2f33 opaque colors match.
The output has a different sidebar implementation, forms, iconography and
message spacing; not pixel parity. All 11 generated standalone browser
checks passed. Three independent licensed locally rendered alternatives
now compared: TaskFlow, Plyr, CHATZ. Original eight live-URL parity remains
0/8 verified. Next target: independently authored block editor or music
player, with original/non-protected sample assets only.

### Independent block editor candidate: official Editor.js example (31 Dec)
Apache-2.0 [Editor.js](https://github.com/codex-team/editor.js) official
`example/example.html` at commit
`abb6086e810a697a302d40b3a074be26b00b2355`, with the separately pinned
Apache-2.0 core 2.31.7 and MIT plugin packages (including Header 2.8.9,
Checklist 1.6.0 and List 1.10.0, the last chosen for the example's legacy
global name and list data shape). Actual independent source runs locally in
Chromium; only its reviewed HTML, CSS, JSON preview script and the explicit
UMD files in `scripts/editorjs-holdout-packages.json` are served via an
allowlisted synthetic origin. Original CDN script URLs are rewritten to
local pinned files, remote font removed, example image and all external
requests blocked. No source code or assets are included in generated
exports. No content/account credential or real model request.

Source UI passed heading creation via actual plus toolbox, typed checklist
item and checkbox, moving checklist above the heading in the actual block
settings, UI JSON serialization, read-only toggle and reload resets original
demo. Observed rendered snapshot with toolbox open: 12 independent visible
editable regions and visible Text, Heading, Checklist affordances. Capture
does not retain original document text. Controlled ablation disabling
structural block evidence returned an unrelated generic collection with
`local-checks-passed`, proving why generic checks were insufficient.
The new generic block editor classification requires multiple independent
editable regions plus visible grouped block-tool labels and editor intent;
hidden/clipped menus, single fields and sensitive/auth titles are not
enough. It does not infer nested pages unless the separate page-creation
signals exist. The generated independent text/heading/checklist editor
supports slash insertion, local editing/reorder/delete, checkbox
completion, read-only, JSON output and local reload persistence (persistence
is an extra local capability; the original demonstration resets on reload).
No source document content is imported into the model or export. It uses
plaintext editing and its own JSON schema, NOT exact source schema, rich
text, nested list/block indentation, table/media/tools, or exact icon and
vertical spacing replication. Those are not claimed as reproduced.
Source and generated content column at 1440px is x395, width650; at 390px
x20, width350. Both first column tops y81 in the tested snapshots; source
has substantially more content and different toolbar/vertical layout.
Observed page background and text colors both match white/black. Executed
source versus reconstructed column geometry is comparable; the inert
snapshot's font metric is not a claim of exact source typography.
All 11 generated local verification checks passed, no uncaught browser
errors or unauthorized outbound requests. The eight named original
live-URL sites remain 0/8 verified; four independently authored, licensed
locally rendered alternatives are now tested (TaskFlow, Plyr, CHATZ,
Editor.js). This is an editor alternative, not a live Notion test.

Reproduction: obtain the exact source commit independently; supply the
reviewed source directory and a folder containing exactly the files
listed in `scripts/editorjs-holdout-packages.json`. Its package versions,
tarball SHA512 values, per-file SHA256 and license files are pinned.
Use `npm pack @editorjs/PACKAGE@VERSION --ignore-scripts` in a temp
directory for each manifest entry; verify tarball SHA512 (base64) and
extract only listed regular files into `reviewed/PACKAGE/package/...`.
No package install script or source build executes. The benchmark validates
source/file hashes before rendering. Run:

```sh
RECON_CHROMIUM_PATH=/path/to/chromium CHROMIUM_PATH=/path/to/chromium \
  node scripts/benchmark-editorjs-holdout.mjs /tmp/editorjs-source /tmp/editorjs-deps/reviewed
```

Next independent alternatives: licensed local music player (original
non-protected samples only), simulated ride workflow, public catalog,
social feed. Actual arbitrary live URL and model quality still open.

31 Dec 01:01 checkpoint follow-through: setup, lint, production build,
71/71 unit checks, 22/22 deterministic planner cases, all 39 local browser
check groups, full production API/dashboard/export regressions (including
the new standalone editor), npm audit zero known vulnerabilities (runtime
and dev) passed. Independent CI for the new commit follows the push;
the prior CHATZ commit's exact CI rerun was green.

### Independent local music player: Offline Music Player (31 Dec)

MIT [Offline Music Player](https://github.com/offline-music-player/offline-music-player.github.io),
exact source commit `8b4ec3ff286bc4655e7e6629e4f1edd13da39cc4`.
Only its single-file HTML and MIT LICENSE were obtained; both hashes are
pinned in `scripts/benchmark-local-audio-holdout.mjs`. Source runs in an
isolated Chromium context, with an exact synthetic origin, no external
requests, no source music or artwork. The two local WAV files generated
by `test-audio.mjs` are stationary sine-wave test signals (no musical
composition). The independently authored source passed two-file import,
actual playback/pause, midpoint seek (6 seconds), 25% volume, next/previous,
repeat, remove and reload clearing files. Baseline before adaptation:
generic music mode reported `local-checks-passed` yet lacked any file-picker.
Ablating the new structural audio evidence reproduced that misleading
success.

The general classifier requires a native audio element, a multi-file
audio-only chooser, visible browse control, visible range input and
audio-player intent. It redacts source catalog/filename labels and avoids
provider calls for this workflow. The reconstruction has an independent,
ephemeral playlist of user-selected files, playback, seek, volume, skip,
repeat, shuffle, local search, remove and confirmation-protected clear.
No remote media, filenames, or file bytes enter capture, model requests,
export source, localStorage or external network. It rejects invalid or
oversized file selections; upload only stays in the current browser.
It does not reproduce original theming, artwork, mini-player, visualizer,
exact icons, licensed catalog, streaming or source storage. This is not
Spotify. The output fixes the source's observed 5px overflow rather than
copying it. Actual source vs generated player geometry: desktop x340,
w760, y88; mobile x10, w370, y130, matching opaque card color #1a1a1a.
Body color and font-size match; heading size differs by 4px. All 16 local
verification checks passed and the separate source-vs-output interaction
checks passed. Source and generated browser contexts had no uncaught
errors or unauthorized outbound network. No real API calls were made.

Reproduce with the exact source files (rename `offline-music-player.html`
to `standalone.html` in the benchmark input directory):

```sh
RECON_CHROMIUM_PATH=/path/to/chromium CHROMIUM_PATH=/path/to/chromium \
  node scripts/benchmark-local-audio-holdout.mjs /tmp/music-source
```

Five independently authored alternatives tested locally; original eight
live sites still 0/8 verified. Next: independently authored simulated ride,
commerce catalog and social feed; then improve broader source fidelity
and operator-managed model integration.

### Independent simulated ride application: QuickRide (31 Dec)

MIT [QuickRide](https://github.com/asif-khan-2k19/QuickRide), pinned source
commit `5b334534080c9d1635066840e82f8e378cffd507`. This is **not Uber**.
The benchmark uses the reviewed actual passenger screen and its four
component files (Button, LocationSuggestions, SelectVehicle, RideDetails).
The preparation script checks SHA256 of all 13 selected source/license/
lock/config files. It replaces only external dependency boundaries with
local synthetic stubs: no source authentication, sidebar, socket server,
maps/geolocation, actual booking, messaging, source vehicle images or
external font/spinner. No original map/artwork is used. Build is isolated
from the agent's dependencies; no source server or backend is run. The
reviewed original fare function is evaluated with a fixed mock distance
6 km and 20 min: Car ₹200, Auto ₹130, Bike ₹98. Its values are not used as
the reconstruction's fare rules.

In a genuine browser with an exact synthetic origin and an allowlisted
built fixture, the source successfully selects two suggestions, quotes
the fixed test distance/time, picks a car, confirms, shows looking for
drivers, cancels and resets. No network left the fixture and no runtime
errors occurred. Before adaptation, the actual previous agent returned
generic content/collection with `local-checks-passed`, yet no trip flow.
The new classifier requires two distinct exposed pickup/drop-off fields
and an explicit visible trip heading in a common containing panel;
credentials, hidden fields or a generic address form do not qualify.
Recognized surfaces redact source location input values, hidden route
labels, suggestions, source links/maps, metadata and records before
planning. The model is not called for this workflow.

The independent renderer offers predefined fictional places, local search
and selection, same-place validation, independent transparent sample
fares, three vehicle choices, confirm, simulated matching/start/finish,
cancellation and locally persisted fixed IDs/stages. Invalid or tampered
state resets safely, free-text typed addresses are not persisted. The
map is a schematic, not navigation. No geolocation, source map, actual
riders/drivers, OTP, payment, dispatch, source fare rule or remote
persistence is implemented. All 17 local checks and independent
source-vs-generated core actions passed. Source geometry at 1440 and
390 viewport: x0/y0, full viewport width, height248px. Generated x0/y0,
same width, height247px; white panel, 16px body, 24px heading, black/white
primary action colors agree. That is panel-level measured agreement,
not screenshot/pixel equivalence, and source assets/whole map workspace
are intentionally absent. Output additional simulation transitions were
not observed in the source browser and are not source parity claims.

Reproduce using exact reviewed source on a disposable directory:

```sh
node scripts/prepare-quickride-holdout.mjs /tmp/quickride-source /tmp/quickride-test
(cd /tmp/quickride-test && npm ci --ignore-scripts && node node_modules/vite/bin/vite.js build)
RECON_CHROMIUM_PATH=/path/to/chromium CHROMIUM_PATH=/path/to/chromium \
  node scripts/benchmark-quickride-holdout.mjs /tmp/quickride-test/dist
```

The fixture's older upstream tooling is external and test-only. It is not
part of the shipped dependency set. Do not deploy it. Original baseline
was tested against the previous agent; `--baseline` on the current agent
ablates the new ride structure to reproduce the generic collection choice.
Six independently authored alternatives now compared locally; **0/8
original live sites verified**. Next: independent licensed commerce catalog
and social feed; then richer source-first fidelity and model/BYOK workflow.

31 Dec 09:01 checkpoint regression evidence: 73/73 unit checks, 24/24
deterministic planner cases, setup/lint/build, 41 browser check groups,
18 production API groups, exact prepared-source rebuild and holdout,
npm audit zero known vulnerabilities in the agent passed. An initial
concurrent full browser run failed the existing offline task-list immediate
reload check (checkbox missing after reload); isolated full rerun passed
unchanged, and 20 further fresh file-origin task create/check/reload/
clear/reload trials passed. Cause of that isolated failure was not
established. Independent CI for this commit remains required.

### Independent commerce catalog: ShopSphere (31 Dec)

[ShopSphere](https://github.com/Regalson001/shopsphere-ecommerce-storefront)
is a separately authored dependency-free ecommerce demo with an explicit
MIT license grant in its README (no separate LICENSE file at the reviewed
commit), pinned `73b91075aa914c19c90e6d0a5cda7582c927da89`. This is not
Amazon and is not a live URL equivalence test. The benchmark checks SHA256
of all six reviewed files (README, HTML, CSS, product data and two scripts).
It serves those reviewed source files in an isolated Chromium origin, maps
the repository's static file paths locally, removes external font links
and replaces all Unsplash image URLs with an original neutral local SVG.
No source image is fetched or redistributed. The source code is not
included in the reconstruction output or repository.

The source browser confirmed search, category filter (four electronics),
maximum price, minimum rating (nine of twelve at 4.5+), price sorting,
empty state/reset, drawer, quantity, exact source subtotal, reload,
demo checkout notice and remove. Neither real orders nor external
network requests occurred. The **previous exact agent** (`891a526`)
returned `local-checks-passed` with 12 labels but all categories blank,
no price/rating filtering, no real price sort, and an inferred paginated
generic catalog. This demonstrates why passing a generic workflow is not
source behavior parity.

Added structure-based recognition of repeated explicit add-to-cart
cards, a visible public Filters region with price and rating controls,
an explicitly labeled sorting control, and matching category radio labels
and visible per-card category text. Reads no form values, native select
option contents, source prices, rating values, private records, inventory
or source actions; category match is unique or refused. A dedicated
catalog only activates when it can preserve all supported workflow
modules; otherwise the composable general renderer remains. It locally
uses all observed labels with synthetic price/rating values, category
chips and radio filters, range and rating filters, price/name/rating
sorting, empty/reset, accessible native cart dialog, exact integer-cent
totals, bounded quantities, stable label/category identity across
reordering, and reload persistence. Checkout is explicitly a demo notice
and never submits a real order. Corrupt/unknown cart records fail closed.
The model is not called for this structurally identified workflow.

The original order of hero, category strip, catalog, then later editorial
panel is now preserved. Actual browser source-vs-output geometry (pixels
at 1440 and 390 viewport, source with neutral media):

| Measurement | Desktop source → output | Mobile source → output |
| --- | --- | --- |
| Hero x/y/width/height | 0/114/1440/510 → 0/114/1440/510 | 0/103/390/656 → 0/103/390/656 |
| Filter x/y/width/height | 130/1108/230/598 → 130/1108/230/598 | 16/1218/359/586 → 16/1219/359/586 |
| First card x/y/width/height | 395/1207/290/379 → 395/1207/290/383 | 16/1980/173/330 → 16/1981/174/330 |
| Grid width and columns | 915px / 3 → 915px / 3 | 359px / 2 → 359px / 2 |
| Grid height | 1582 → 1599 | 2015 → 2040 |

Measured panel/card geometry agrees within 0–1px for position and width,
hero and filter heights match, desktop first card is 4px taller. The source
button and output card button share the observed #3157d5 color and the card
background is white. The whole page is **not pixel-identical**: actual
photos, announcement bar wording, gradient, exact fonts, card typography
and whole grid height differ. No variants, delivery or source inventory/
checkout backend observed or reconstructed. All 27 local verification
checks and the independent source/output core workflows passed. Source and
clone have different, deliberately synthetic prices/ratings; identical
source totals are not asserted.

Reproduce with a local checkout of the pinned source:
```sh
RECON_CHROMIUM_PATH=/path/to/chromium CHROMIUM_PATH=/path/to/chromium \
  node scripts/benchmark-shopsphere-holdout.mjs /path/to/shopsphere
```
Use `--baseline` on the new agent to ablate the new catalog structure
and grouped labels; the original previous exact commit was separately
tested before adaptation. Seven independently authored alternative sources
have now been compared locally; **0/8 original live sites verified**. Next:
an independent social-feed holdout and secure BYOK/setup improvements.

The next social-feed candidate has an actual [MIT license](https://github.com/ItsRealAJ/OpenSocial/blob/8f15d09554be96a9f779c72ea394243233c7c852/LICENSE)
and documented no-key in-memory demo mode:
[Open Social](https://github.com/ItsRealAJ/OpenSocial/tree/8f15d09554be96a9f779c72ea394243233c7c852).
Its README describes an X-style feed and vertical reels, likes, bookmarks,
follows and text composition. It is a candidate, not a passed test or a
replica of Instagram. Review the exact code and isolate the demo; do not
configure Supabase, invoke seed scripts, use real accounts, import external
media or fetch protected audio/video. Prefer the photo/feed and local
engagement surface with synthetic media and identities, then compare actual
source runtime before extending the agent.

31 Dec 13:01 checkpoint verification: previous exact ride commit passed
[independent Linux, Windows and isolated renderer CI](https://github.com/sanssolstice/website-cloning-agent/actions/runs/52895256318).
New catalog change: final 74/74 unit, 24/24 deterministic planner cases,
setup, lint, production build, 43 browser PASS groups, 19 production API
PASS groups, 27/27 holdout checks, source/output direct workflow comparison,
plus actual standalone file and extracted editable source using its
loopback-only server at mobile width (cart and reload, zero external
requests). Production dependency audit: zero known vulnerabilities. All
local checks passed serially after preserving the original non-catalog
extension schema. Independent CI of the new commit is still required.
The holdout supports `--offline-export` for the extra file/server checks
and `--comparison=/path/to/explicit-output.png` for a labeled actual
browser screenshot of source and generated landing/catalog. This snapshot
comparison does not count as a live URL test of Amazon.

## 31 Dec — independent social feed (Instagram-style feature family)

[Open Social](https://github.com/ItsRealAJ/OpenSocial/tree/8f15d09554be96a9f779c72ea394243233c7c852),
MIT, exact commit `8f15d09554be96a9f779c72ea394243233c7c852`.
It is an independent X-style vertical feed, not Instagram. The demo
adapter really ranks locally seeded fictional posts and updates its
in-memory engagement rows. No source credentials, Supabase configuration,
seed command, real identities, remote publishing, source photos, source
video/audio or external media were used. We removed Google-font loading,
disabled remote image hosts, replaced source image/video URLs with
original neutral SVG and silent synthetic video, and blocked every
non-loopback browser request. Source font and media measurements therefore
refer to this deliberately modified, licensed demo, not its remote assets.

The pinned source's original npm lock failed clean installation on npm
11.21.3 (missing `@emnapi/runtime@1.11.3` and
`@emnapi/core@1.11.3`). An isolated `npm install --ignore-scripts`
repaired its lock without changing package.json or source app logic.
Repaired lock SHA256:
`d291e219ea743d81ba0bd57fa4f7e7cba67d57f03bc7726f00aa51297df28f5c`.
This prerequisite is disclosed rather than treating the upstream package
as a pristine reproducible installation. Node 24.24.0 was used.

The actual source Chromium demo rendered 25 posts; the previous agent
commit `a5aeb2a` recognized only generic collection navigation and no
social workflow from a rendered snapshot. Source UI checks used real
local requests and responses: like, bookmark, repost, reload with
persisted engagement in the same source process, reply, compose, and
view the composed post on the local profile. All seven passed with zero
external browser requests. No server restart persistence is claimed.

Generalized capture now requires at least two independent article regions
with explicit like, bookmark/save and reply/comment controls, plus visible
Feed/Home, Compose/New Post and Profile navigation; optional repost is
recognized separately. Only fixed functional labels, bounded counts and
numeric box/color measurements survive capture, never source author names,
post text, profile links, engagement counts, source media or scores.
Recognized feed plans stay deterministic and local even with a model
configured. Credential-bearing surfaces cannot activate this renderer.

The output is an independently authored offline social feed with original
sample authors/posts, local like, bookmark, repost toggles, saved filter,
local reply/compose/profile, validated bounded browser storage, inert
user text and no outbound network. Source's recommendation ranking,
actual follows, share, mute, report, media playback, uploads, account and
backend behavior are NOT reconstructed. The output has a distinct explicit
local-only label instead of source branding. State persists across local
reload but is not synchronized or delivered remotely.

| Measurement | Source desktop 1440×900 | Generated | Source mobile 390×844 | Generated |
| --- | --- | --- | --- | --- |
| First post x/y/w/h | 240/0/1200/900 | matches within 2px | 0/0/390/844 | matches within 2px |
| Post background | #000000 | #000000 | #000000 | #000000 |
| Post text color | #e7e9ea | #e7e9ea | #e7e9ea | #e7e9ea |

The comparison measures card geometry and page palette only; the
original rail uses icons, original ranking score chips and different text
placement. It is not a pixel-identical copy. The matched-shaped snap
layout is applied only to consistent full-viewport cards with measured
desktop side rail and mobile bottom nav; arbitrary cards are not credited
as geometrically matched. All 17 local browser checks passed, plus the
actual downloaded standalone HTML mobile compose/reload with no outbound
requests.

Reproduction (run on an isolated local computer without source credentials):
```sh
git clone https://github.com/ItsRealAJ/OpenSocial.git /tmp/opensocial
git -C /tmp/opensocial checkout --detach 8f15d09554be96a9f779c72ea394243233c7c852
node scripts/prepare-opensocial-holdout.mjs /tmp/opensocial
cd /tmp/opensocial
npm install --ignore-scripts --no-audit --no-fund
env -u NEXT_PUBLIC_SUPABASE_URL -u NEXT_PUBLIC_SUPABASE_ANON_KEY \
  -u SUPABASE_SERVICE_ROLE_KEY NEXT_TELEMETRY_DISABLED=1 \
  npm run dev -- --hostname 127.0.0.1 --port 3743
```
In another terminal in this agent repository:
```sh
CHROMIUM_PATH=/path/to/chromium RECON_CHROMIUM_PATH=/path/to/chromium \
  node scripts/benchmark-opensocial-holdout.mjs http://127.0.0.1:3743
```
Eight independently authored alternative sources have now been checked
locally. **0/8 original live URLs verified.** Actual original site access,
advanced features, source ranking, visual fidelity beyond measured boxes,
generalization and real-model quality remain separate release gates.
ShopSphere exact commit CI [52926309844](https://github.com/sanssolstice/website-cloning-agent/actions/runs/52926309844)
completed successfully.

Final regression evidence: 75/75 unit tests, 24/24 deterministic planning
fixtures, setup, lint, production build, 43 browser PASS groups, 21
production API PASS groups, 17/17 social checks and the real standalone
and editable loopback export checks passed. The first integrated API
run passed the new social endpoint but timed out at the existing
document dashboard test after exceeding the intended per-process
request budget. The social test now runs in a fresh production server
process after the existing suite; the original document assertions are
unchanged. An additional real request test verifies the 20-job rolling
limit and HTTP 429 with Retry-After on the next request. No product
admission limit or validation tolerance was relaxed. Production dependency
audit found zero known vulnerabilities. Independent CI for this exact
revision remains pending until GitHub reports its own run.

## December 31, 21:01 IST checkpoint — independent CI and BYOK

The exact social-feed revision `cc52a7b993ce69225c5605bcbed7a524889d6ca3`
completed all three [independent CI jobs](https://github.com/sanssolstice/website-cloning-agent/actions/runs/52958903704):
Linux regression, isolated renderer and Windows portability. No change to
original direct-site access: eight independent local alternatives tested,
**0/8 exact original live URLs verified**.

Bring-your-own-model setup is now exposed through local commands
`npm run model:configure`, `npm run model:check`, and explicit
`npm run model:test -- --allow-provider`. The setup uses a hidden
terminal prompt and exclusively creates a gitignored local file; the
configuration audit uses Next's actual environment loading rules. No
credential value, endpoint path or model name is printed. The doctor does
not contact a provider. The one-call test sends only a synthetic converter
fixture and preserves strict model-assisted versus fallback reporting.
The new tests exercise the actual CLI against an independently hosted local
HTTP contract, not a real model. No paid request or original live-site
request was made in this checkpoint. Real operator model quality and
generalized source behavior beyond the supported local workflows remain
open.

Local verification: clean locked dependency install, 80/80 unit tests
(including five new model-setup cases), 24/24 deterministic planner
fixtures, lint, production build, setup and zero known dependency
advisories. A separate actual Linux terminal rehearsal executed
`npm run model:configure` and `npm run model:check` with a synthetic key,
confirmed no echoed key, mode 0600, correct redacted local status and
preservation of an existing file; hidden-prompt Ctrl+C left no file.
The actual mock endpoint also returned HTTP 429: the CLI exited 2,
recorded a single failed attempt, and made no retry. Full local browser
(43 PASS groups) and production API (21 PASS groups) suites succeeded.
The next independent Windows CI run exercises the non-interactive CLI
contracts; headed Windows terminal interaction and real operator inference
remain unverified.

2027-01-01 extension: [Bootstrap v5.3.8](https://github.com/twbs/bootstrap/tree/25aa8cc0b32f0d1a54be575347e6d84b70b1acd7) independent MIT documentation component holdout. This tests cross-family independent accordion controls, not a ninth service or an original-eight direct capture. Old zero-topic plan reproduced; explicit public labels recovered, independent multiple-open/close keyboard behavior passed 1440 and 390 px; only local generated placeholder panel bodies, no original content/initial state. Source control geometry 1438×52 and 388×52, generated 1406×52 and 368×52. See `scripts/benchmark-bootstrap-disclosure.mjs`. Previous BYOK commit 7f5db4f exact [CI](https://github.com/sanssolstice/website-cloning-agent/actions/runs/52992925431) independently passed Linux regression, Windows portability and isolated renderer. Original eight remain 0/8 verified.

## January 1, 18:00 IST checkpoint — independently authored vertical tabs

Exact preceding revision `5766d3da57163016d099e99447967f3fd1fdc4b2`
passed all three [independent CI jobs](https://github.com/sanssolstice/website-cloning-agent/actions/runs/53113768543).
New independent MIT Bootstrap v5.3.8 vertical pills documentation example,
pinned `25aa8cc0b32f0d1a54be575347e6d84b70b1acd7`; script verifies source commit,
license, exact tracked example/CSS/JS hashes. The source example includes an
explicit disabled tab, which caused the old pipeline to return zero tabs.
The unchanged upstream example and generated output are separately opened in
offline Chromium. Both pass click, keyboard Down skips disabled, Home selects
first, Up wraps to last, disabled remains unavailable, and side-by-side
vertical layout. Source and generated first control measured 106×40 px at
1440 and 390 px; this measures one box, not full pixel parity. Only public
labels, orientation, disabled indices and bounded list width survive; source
panel bodies, IDs, source JS and initial state do not. Source is a licensed
documentation component holdout, not another production app or one of the
original eight. Reproduce:
```sh
git clone --depth 1 --branch v5.3.8 https://github.com/twbs/bootstrap.git /tmp/bootstrap-source
RECON_CHROMIUM_PATH=/path/to/chromium node scripts/benchmark-bootstrap-tabs.mjs /tmp/bootstrap-source
```
Eight licensed independently authored application alternatives have been
locally compared, **0/8 original live URLs verified**. No paid inference,
source accounts, private data or original service access implied.

## January 2, 02:00 IST checkpoint — independently authored native range

The exact preceding revision `725455d7d04b9691fad4da68f5f74d2a8b10f020`
passed all three [independent CI jobs](https://github.com/sanssolstice/website-cloning-agent/actions/runs/53139653113).
The pinned MIT Bootstrap v5.3.8 range Steps documentation example
(`25aa8cc0b32f0d1a54be575347e6d84b70b1acd7`) was independently rendered
using its unchanged tracked markup and CSS, with no outbound traffic.
The previous planner treated the slider as unsupported and produced a
generic collection instead. The revised planner retains a bounded public
associated label and native min/max/step and control width, not source
selection, identifiers, source style rules or handler semantics. Both source
and generated controls pass half-step keyboard increments/decrements,
Home/End, upper clamp and pointer midpoint interaction in 1440 px desktop and
390 px mobile viewports. Control width/height are 1440×24 and 390×24 respectively
in **both**; this is single-control geometry, not full-page pixel parity.
Generated output starts at its own step-aligned midpoint. A custom ARIA
rating slider, mixed/form-linked or sensitive ranges remain unsupported.
No provider call, source integration or original live website access.

Reproduce using the same pinned upstream checkout:

```sh
git clone --depth 1 --branch v5.3.8 https://github.com/twbs/bootstrap.git /tmp/bootstrap-source
RECON_CHROMIUM_PATH=/path/to/chromium node scripts/benchmark-bootstrap-range.mjs /tmp/bootstrap-source
```

The benchmark checks the upstream commit, MIT license and exact tracked
markup/CSS blob hashes and separately tests the original control and the
independent generated export in offline Chromium. Eight independently
licensed application alternatives remain locally compared; **0/8 original
live URLs verified**. The January 1 22:00 attempt was interrupted and not
committed; this checkpoint reruns the restored patch from the exact
previous head, rather than treating prior partial passes as full evidence.

### January 2, 06:00 IST verification

Fresh locked install, setup, 83/83 unit tests, 25/25 deterministic planner
cases, lint, production build and 24 production API pass groups completed;
the dependency audit reported zero known vulnerabilities. The pinned range
holdout passed both viewports again. After two interrupted cloud runs, the
unchanged 811-line browser suite was exercised as four contiguous original
source segments (1–277, 278–516, 517–649, 650–811), adding only the shared
imports to the latter three. All four processes exited successfully with
20, 13, 6 and 8 pass groups respectively (47 total), preserving all
assertions and cleanup. The original monolithic suite remains unchanged
for independent CI. No live provider was used; the eight named commercial
services remain unverified.


## January 2, 10:00 IST checkpoint — independently authored native select

The preceding revision `576bae7b2790c118e6e15b4407837434320da397` passed all
three [CI jobs](https://github.com/sanssolstice/website-cloning-agent/actions/runs/53224701590).
Pinned MIT Bootstrap v5.3.8 Default select documentation example
(`25aa8cc0b32f0d1a54be575347e6d84b70b1acd7`) was rendered in offline
Chromium from the exact tracked markup and CSS. Prior planner emitted a
generic collection and reported 1 unsupported selection menu. New planner
retains public accessible label, four-choice structure and bounded dimensions;
source option text/values/state are deliberately not copied. The source and
generated control both support indexed selection, ArrowDown, Home and End.
At desktop/mobile the observed control geometry is 1440×38 and 390×38 px
respectively for both; this is a native component comparison, not pixel parity.
Custom combobox, source option data, form submissions, remote actions and
original eight commercial services (0/8) remain unverified.

Reproduce using the pinned checkout:

```sh
git clone --depth 1 --branch v5.3.8 https://github.com/twbs/bootstrap.git /tmp/bootstrap-source
RECON_CHROMIUM_PATH=/path/to/chromium node scripts/benchmark-bootstrap-select.mjs /tmp/bootstrap-source
```

Fresh final verification: 84/84 unit tests, 26/26 deterministic planner cases,
setup, lint, production build, 25 production API groups and zero known
dependency vulnerabilities. The first API run exposed an unstyled browser
select (153×19 px) rejected by an overly strict 24 px height floor; the
capture/spec bounds were corrected to allow standard native controls, rather
than changing the original test input. The second full API run passed,
including the unchanged 20-job rolling admission limit. The final 831-line
browser suite ran in five contiguous original-source segments (1–277,
278–365, 366–536, 537–669, 670–831), adding only shared imports to later
segments; all exited successfully with 20+5+9+6+8 = 48 pass groups. No
assertions omitted or weakened; independent CI still runs the original suite.
The new select is deterministic, with no provider or real-source request.
