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

| Site | Direct capture | Separate robots policy | Current core workflow coverage (offline fixtures only) | Missing before source parity |
| --- | --- | --- | --- | --- |
| [YouTube](https://www.youtube.com/) | DNS unavailable | root not disallowed | Native video player with original silent demonstration clips, seek, speed, captions, queue, search, saved clips | actual public layout, source navigation and video-specific metadata/behavior |
| [Spotify](https://open.spotify.com/) | DNS unavailable | root not disallowed | Local original audio, playback controls, playlist creation/editing and persistence | source menu, full library navigation, licensed catalog unavailable |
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
