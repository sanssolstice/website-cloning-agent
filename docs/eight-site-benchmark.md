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
