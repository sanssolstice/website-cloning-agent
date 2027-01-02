# Functional reconstruction v2: engineering contract
This branch is an in-development upgrade. The main branch remains the previous working MVP.

Goal: from one permitted public URL, build an independent app that approximates visible layout and reproduces core user journeys. A screenshot or successful compilation is insufficient.

Pipeline: bounded public discovery -> normalized evidence (routes, UI, interaction signals, permitted asset inventory) -> capability spec -> model-assisted planning -> independent runtime -> browser acceptance checks -> report, export and repair.

- Record evidence and uncertainty: observed signal, inferred behavior, simulated locally, unavailable, tested/pass/fail. Never claim private code or services were recovered.
- Start with four functional families: music (actual original sample audio, playlists, search, favorites, seek, persistence); shop (catalog, cart, demo checkout without payment); workspace (task CRUD/status); content (search, navigation, bookmarks). Expand based on evals; do not hardcode a particular brand/domain.
- Use separate demo branding and local sample data, no credentials or transactions. Preserve authorized assets only; no copying protected music, private APIs, logins, or third-party scripts. No access-control evasion.
- Model interface: server-only configurable OpenAI-compatible endpoint/key/model, optional Gemini, deterministic fallback with explicit status. Azure student model is exclusively owner's educational demo/test; repository users bring own model and account. No committed tokens or paid resources without authorization.
- Public URL handling must reject private addresses, unsafe ports/schemes, credentials, redirects to private ranges; apply limits/egress isolation and no unsafe source scripts. Do not run arbitrary model-produced code outside reviewed sandbox. Distinguish public source HTML from source authority.
- End-to-end local fixtures and browser checks; assert real UI state transitions, no outgoing source calls, desktop/mobile layout, no false success badge. Validate code, avoid overwriting projects, preserve original workflow. Report limitations honestly.
- Incremental milestones (no fixed deadline): safe input and evidence planner; standalone interactions; URL-to-preview/download; provider integration and fallback; richer evidence/routes and visual checks; documented tests, verified branch and release report.

Current checkpoint: initial four-family independent runtime, static public HTML capture, `/reconstruct` UI and download, unit tests and fixture browser tests. The runtime is template-based, not a pixel-perfect clone. Dynamic discovery, custom model integration and per-job visual/interaction verification are pending.


### Second implementation checkpoint

- Optional server-only Chat Completions planner sends bounded interface labels, validates allowlisted renderer/layout and evidence indices, and falls back visibly on timeout, error, malformed output or unsupported classification. Model may not generate executable code. No live paid model called.
- Static observation now records visible landmarks, geometry, inline layout and accent color. External stylesheet fidelity, route discovery and dynamic interaction observation remain pending.
- Only the functional path is exposed on the upgrade branch: original analyze, generate and modify endpoints return 410 to avoid arbitrary network access, model-generated shell execution and arbitrary file writes. Root redirects to /reconstruct. Process-local request/size/concurrency guards are not production authentication or isolation.

Verification on this checkpoint: eight node tests (including local mock HTTP model, unsupported plan/redirect/oversized provider response and deterministic fallback); Chromium interactions for all four runtime families; independent raw static HTML capture → plan → generated export, no outbound export requests; production app build; production dashboard/API smoke covering root redirect, retired routes, private URL rejection, cross-origin rejection, malformed/oversized request and UI error handling. The separate live smoke against example.com failed with DNS EAI_AGAIN in the execution environment; live source URL success and real-site fidelity are still unverified.

### Per-result verification
Each reconstruction now runs a bounded Chromium check against the standalone export in an isolated context; outbound requests are aborted. It tests the profile's core local interaction (actual audio and playlist, demo cart/order, task CRUD/status, or search and saved reading list), desktop/mobile width, and runtime errors. Empty content evidence fails the local check. Passed status is explicitly local only: not source fidelity, not verification of inferred or unavailable services, not a production-readiness claim. Errors or missing Chromium return incomplete status rather than false success. Regression fixtures exercise all four families and the empty-evidence case.

Independent CI run 51101811680 passed clean install, standard Playwright installation, eight unit/integration tests, production build, all local browser tests and production API checks. It retrieved example.com and returned a preview, but its local verification did not pass; the first smoke assertion did not log the detailed report. Example.com discourages relying on it for testing, so the subsequent smoke tests use the purpose-built toscrape.com sandboxes (fictional bookstore and quote listing), assert expected family and log failed check details. The live-site results remain unverified until CI reports them.

### Bounded multi-page route observation
At most two distinct same-origin informational/catalog paths are selected, prioritizing navigation links. Query/fragment-bearing, encoded, action/account and cross-origin paths or redirects are excluded. Additional pages use DNS-pinned HTML reads with one redirect and script-disabled browser observation; errors are recorded as unavailable. Observed pages become local outline navigation and receive a browser navigation/return check. This is not arbitrary crawling or full multi-page functional parity.

### Responsive visual observation
Capture observes up to six eligible same-origin public CSS files (256 KiB each, MIME checked, redirects revalidated and DOM scripts disabled). The browser blocks all resource requests. It measures bounded font, heading, spacing, radius, navigation position and viewport characteristics. Only numeric/enum tokens are rendered in the independent output; no raw stylesheet, font files or proprietary assets are exported. CSS dependencies and arbitrary external styles are unavailable; source color and geometry are still approximations. Tests include mock stylesheet capture, desktop/mobile computed style assertions and unsafe CSS-path rejection.

### Metadata-assisted partial capture and composable help
Public JSON-LD is parsed without executing source scripts or reading hydration state. At most eight small blocks and 200 known-schema container nodes are processed; only allowlisted schema type counts leave capture. Possible client-rendered shells are labeled independently of the local verification result, and empty headings with known metadata use explicitly synthetic local examples. FAQ signals compose an expandable help component across renderer families; answers describe demo behavior, not copied source answers. A dedicated public JavaScript sandbox checks partial coverage messaging rather than falsely asserting source parity. This is not full dynamic JavaScript reconstruction.
Collection sorting is a second composable capability: visible sort controls or ItemList schema enable local title ordering, independently of the base renderer. Browser checks assert actual sorted collection order.

### Analytics renderer and offline export verification
Analytics/dashboard signals enable an additional renderer with synthetic metric totals, two date ranges, search, visual bars and saved metrics. The calculations and chart/search interaction are verified in-browser, with no source account or actual metric claims. The model allowlist includes analytics. Production live smoke tests download the actual export, open it in a fresh offline browser context, save a record, reload and verify persistence; local fixtures also verify a user-created workspace task across a file reload. Local storage keys distinguish renderer families.

Music playback now respects the displayed collection when a track is chosen (including playlists), with next/previous and shuffle/repeat. Local playlist names can be changed and playlists deleted. Regressions test queue behavior, repeat, rename and reload persistence.

### Evidence-driven document workspace

A document editor is recognized only when a visible editable region in main,
an explicit document/page/block editor label and explicit page and block
creation controls are present. No domain/brand lookup is used. The source
editable content is not included in generic text capture. The dedicated local
workspace has 40 pages, nesting up to four child levels, and up to 60 blocks
per page (2,000 characters per block). It supports creation, explicit title
and text saves, paragraph/heading/checklist blocks, completion, block reorder
and deletion of leaf pages. It never sends document labels to a model.
No source page content is copied, and no collaboration or rich editor
semantics are implied. The restricted dashboard iframe is temporary; use
the standalone document or loopback editable export for browser-local
persistence. Storage invalidity or a detected intervening edit fails closed;
this is not a concurrent multi-user editor, durable backup, or sync system.

### Standalone block editor
A separate editable-block surface is recognized when multiple visible
independent contenteditable regions, editor intent, and a visible grouped
Text/Heading/Checklist toolbox are observed. It does not require or invent
a page tree. Hidden and clipped menu options do not count. Captured editor
data is limited to fixed capability labels and bounded centered column
geometry, not content or arbitrary tool selectors. The output uses native
plaintext editing, slash or button insertion, checklist completion, block
reorder/delete, read-only mode and a separately formatted local JSON view;
changes persist only in the standalone browser/export. The sandboxed
dashboard is temporary, corrupted or stale storage fails without overwrite.
Not imported: original document texts, exact source schema, other tools,
rich text, nested list indentation, collaborative editing. See the
[official Editor.js source comparison](eight-site-benchmark.md).

### Explicit standalone vertical tabs

A bounded, complete ARIA tab group retains public labels only. Explicitly
titled standalone tab examples now preserve a declared vertical orientation,
a measured numeric list width (60–320 px), and explicit disabled indices when
all tab/panel identifiers are uniquely linked. Disabled controls are never
activated or included in the keyboard roving selection; at least two enabled
tabs are required. Vertical Up/Down, horizontal Left/Right, Home/End and
clicking operate on independent local placeholder panels. The focused vertical
example uses a stacked list alongside one visible panel, not an unrelated
collection layout. The capture excludes standalone tab panel descendants,
including currently visible content, from generic evidence. Invalid
orientation, hidden/malformed/duplicate/sensitive groups or standalone panel
forms remain unmapped. No source initial selected state, panel body, handler,
identifier, remote action or source JavaScript is imported. Other tab groups,
arbitrary state transitions and pixel-perfect parity remain unverified.

### Explicit standalone native range inputs

A focused, explicitly titled standalone range/slider example with one visible
native input and an associated visible public label can preserve bounded
structural min/max/step metadata and a measured control width. Missing bounds
use native defaults, with at most three decimal places and 2–1000 aligned
steps inside −1000 to 1000. This excludes credential/form-linked controls,
disabled/inert/hidden inputs, custom roles, unsupported selection/other widget
families, sensitive or value-bearing labels, and malformed or ambiguous
bounds. The independent generated slider starts at the step-aligned local
midpoint instead of the source's selected value. Native keyboard and pointer
interaction updates an independent output. No source value, identifier,
custom handler, JavaScript, remote action, or model request is imported.
The [Bootstrap range control holdout](eight-site-benchmark.md) is an
independent licensed component test, not pixel parity or source state
semantics. Unsupported controls remain counted separately.


### Explicit standalone native selection controls

An explicitly titled select/dropdown example with one visible native,
unbound single-choice select, a safe associated public label or explicit
ARIA label and 2–20 direct options can preserve the option count, disabled
positions and bounded control dimensions. The independent control uses
synthetic Choice 1, Choice 2, etc., starting at its first enabled choice.
Keyboard navigation, disabled-option skipping and local output work offline.
No original option labels, values, initial selection, source IDs, option
groups, source handlers or integrations are imported. Hidden, form-linked,
multiple, sized-list, custom-role or ambiguous widgets remain unsupported.
The source options and handlers are explicitly reported as unobserved, even
when local native selection passes. See the independent Bootstrap select
holdout in the benchmark matrix.
