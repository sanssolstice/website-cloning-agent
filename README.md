# Website Cloning Agent — functional reconstruction (experimental branch)

Turn a permitted public website URL into an **independent interactive demonstration**, not just a screenshot. This is an in-development upgrade: the old visual-assignment MVP remains on the original branch and in Git history.

## Start locally

Requirements: Git, Node.js 24 LTS (the CI-tested version), npm, Playwright Chromium, and an Internet connection for dependency installation and URL capture. No model, API key, cloud account, or Docker is required for the default mode. Verify you have permission to observe the source website and use its content.

**Windows PowerShell or Linux/macOS terminal** (one command at a time):

```sh
git clone --branch upgrade/functional-reconstruction --single-branch https://github.com/sanssolstice/website-cloning-agent.git
cd website-cloning-agent
npm ci --ignore-scripts --no-audit --no-fund
npx playwright install chromium
npm run check:setup
npm run dev
```

On Linux, when prompted about missing system browser libraries, install Playwright's dependencies using `npx playwright install --with-deps chromium` (may require admin privileges). On Windows, if PowerShell blocks `npm.ps1`, use `npm.cmd`/ `npx.cmd` or Command Prompt rather than loosening your execution policy. If port 3000 is occupied, use `npm run dev -- --port 3001` and open the corresponding URL. Stop the local server with Ctrl+C. The dev and production start commands bind to loopback by default. Do not enable public binding. The setup check exercises a small local capture and export without contacting a website or model; it reports browser/dependency blockers, not whether an arbitrary source URL will work.

Visit http://127.0.0.1:3000 (redirects to /reconstruct). First select **Try built-in offline demo** to run the actual reconstruction and verification pipeline on original sample HTML without requesting a website or model. Use the search and checklist, download the result, and reload the same file to see local state persist. Then enter a public URL without query parameters or a fragment, review the evidence and limitations, try the isolated preview, then download the standalone HTML. Open the single-file export locally; it needs no model, server or API key. Alternatively download the editable project ZIP, extract it and run `node server.mjs` from the folder. Open http://127.0.0.1:4173. The ZIP contains generated HTML, CSS, JavaScript and editable data, with no third-party source code, source assets or provider secrets. It runs without npm installation or external services. Browser file-storage behavior varies; the in-app sandbox deliberately disallows persistent storage.

Read [SECURITY.md](SECURITY.md) before operating or reporting a security problem. Do not expose this experimental service directly to the internet. Unexpected Host values and cross-origin reconstruction requests are rejected; these checks do not replace authentication or network isolation. It has a five-second request body deadline, four concurrent body-reader slots and process-local job limits, but is not a hardened multi-tenant service. A capture also shares a 45-second source network budget across the initial HTML, redirects, optional CSS/scripts and linked pages. In-flight HTTP requests are aborted and late DNS results discarded; optional fetch failures retain available evidence. Browser observation, isolated rendering, model planning and verification have separate limits, so this is not a 45-second end-to-end guarantee. A deployment needs authentication, per-user and provider budgets, an egress firewall and resource isolation.

For a first-time tester handoff, see [the no-key quickstart](docs/first-run.md). For reproducible no-key walkthroughs and their independent CI evidence, see [verified examples](docs/verified-examples.md).

## Current support

See the [support and verification matrix](docs/support-matrix.md) for evidence by feature and operating system, and the [draft beta release notes](docs/beta-release-notes.md) for release boundaries.

| Family | Independent local interactions | Not provided |
| --- | --- | --- |
| Social feed | Repeated post controls and feed/compose/profile navigation trigger a local synthetic feed; likes, bookmarks, replies, reposts when observed, composition, saved/local profile and reload | Source accounts/posts/media, ranking, real social delivery or sync |
| Simulated ride planner | Fictional pickup/drop-off suggestions, local vehicle quotes, simulated confirmation/matching/start/finish/cancel, local reload | Real maps, fare rules, geolocation, drivers, OTP, dispatch, actual bookings/payments |
| Music | Non-musical test audio, playback/seek, track search, playlist management, playlist-aware next/previous, shuffle/repeat, favorites; standalone local audio-file import and ephemeral queue when observed | Source songs/catalog/license, accounts, private APIs |
| Commerce | Observed product labels where explicit per-card evidence exists, otherwise sample catalog; search, filters, details, cart, quantity, simulated demo order; explicitly observed catalog filter surfaces gain independent category/price/rating filters, sorts, measured responsive grid, local cart drawer and reload | Source prices/ratings, product assets, variants, real checkout, payment, inventory |
| Workspace | Task create/edit/delete, status changes, search, saved items | Source team accounts, remote persistence |
| Analytics | Synthetic metric totals, date range calculations, search, local chart | Actual account metrics, live analytics APIs |
| Content | Captured heading navigation/search, bookmarks | Unobserved article pages, arbitrary source code |

The planner uses visible public HTML labels, inline styling and basic DOM geometry. It can observe up to two eligible same-origin informational/catalog links and creates offline heading-based route outlines or searchable secondary-page label collections when semantic records were visible. Secondary-page saved labels persist separately in the same generated file; no original detail bodies, source submissions or checkout are imported. Input URLs and redirects containing a query string or fragment are rejected to reduce accidental transmission of signed links, tokens and other sensitive data. This also excludes legitimate query-based destinations; use a query-free public page. Never submit private or signed path-based URLs. Query-bearing links, action/account paths, external links and unsafe route redirects are excluded. Before static browser observation, source HTML is parsed in-process to remove automatic refresh, base changes and speculative resource hints. The observation browser is offline with restrictive CSP, disabled script execution and request interception; only separately bounded DNS-pinned stylesheet retrieval and explicitly opted-in raster retrieval remain. Source JavaScript, arbitrary external resources, authenticated routes, private APIs and unlicensed assets are not loaded in static capture. Up to six bounded same-origin CSS files may be observed for the main page: no copied stylesheet or CSS dependencies are exported, only validated typography, spacing, radius, navigation and responsive tokens. The export uses controlled renderers with neutral demo branding and local/sample data. Fidelity is approximate, not pixel-perfect; dynamic sites and unknown feature families may have very little usable evidence. Bounded public JSON-LD type counts help plan local features for possible client-rendered shells (no raw hydration stores, source JS or private values). The app labels limited source coverage separately from local browser checks, and may compose expandable local demo-help and collection sorting from observed FAQ, sort or list evidence. A source signal is not proof that an interaction works or is exactly reproduced. For content collections, up to 40 distinct visible semantic card/list headings are detected with their enclosing section headings. Multiple sections enable local filtering; larger collections enable pagination, and local detail views show heading-only outlines rather than claiming to reproduce unavailable source records. Saved collection items are tied to their observed heading and section so a refreshed capture does not retain stale source entries. These additions operate offline and do not crawl or submit item actions. A complete visible ARIA tablist can produce accessible local tab switching with public labels only; original panel body/state/actions are not imported. On explicitly titled FAQ pages, visible native details or uniquely linked ARIA disclosure buttons can produce up to eight independently expandable topic labels, with local placeholder answers and keyboard activation. Original answers, hidden state, form controls and source actions are not imported. On explicitly titled standalone accordion/disclosure pages, a complete native named details group or consistently declared Bootstrap collapse group can instead render one open topic at a time; incomplete, mixed or unsafe groups remain unmapped. Only a Boolean grouping mode and public trigger labels are retained, never source group IDs or panel contents. Dedicated FAQ pages stay in the content family instead of inheriting unrelated navigation keywords. The result also reports counts of visible credentials, file uploads, forms, embedded services, canvas, editors and unhandled tab groups whose source behavior was not reconstructed. An explicitly titled standalone native range input may be independently rendered with observed public min/max/step constraints, keyboard and pointer controls, and a fresh local midpoint; private/form-linked/custom widgets and original values or actions are not imported. An explicitly titled standalone single native selection menu may retain bounded option count, disabled positions and control dimensions, with independent sample choices and native keyboard interaction. Source option text, values, selected state, form/custom semantics and integrations remain unavailable. A local check passing is not source feature parity.

## Optional model (bring your own endpoint)

By default no model call occurs. The deterministic planner is free to run (apart from your own machine).

### Guided local configuration (Windows terminal, WSL or Linux)

Run from the repository root after `npm ci`:

```sh
npm run model:configure
npm run model:check
```

The wizard asks for an OpenAI-compatible **base URL**, exact model ID,
per-process UTC-day attempt limit (default five), and finally a hidden
API key. For an already running Ollama server, the default base URL is
`http://127.0.0.1:11434/v1`; choose an installed model and leave the key
empty if the local server requires none. For a hosted provider, use the
provider's documented HTTPS base URL and your own authorized key. No
provider is selected or installed automatically. The wizard accepts
literal common model IDs and keys, creates only a **new** gitignored
`.env.local`, and refuses to overwrite an existing file. Keys are not
printed or passed as command-line arguments; on Linux the file is created
mode 0600. On Windows keep your project in a private account folder.
Never share this file, screenshots of it or keys in chat. If the project
already has environment files or your credential format is unusual,
edit the existing configuration privately instead.

`model:check` uses Next's development environment loader (including
terminal overrides), prints only redacted configuration status and
numeric bounds, and makes **zero requests**. A configured result is
syntax validation, not proof the provider is reachable or accepts the key.
To explicitly authorize **one** synthetic inference call:

```sh
npm run model:test -- --allow-provider
```

Hosted inference may consume credits. This command uses the private local
configuration to evaluate one originally authored converter fixture, not
a third-party website. It prints actual model assistance, fallback and
provider-reported usage. Exit 0 means the fixture's strict expectations
passed; exit 2 means the provider comparison was refused or incomplete.
It does not retry, buy credits, train a model, assess arbitrary websites or
certify inference quality. Restart the app after changing configuration.

### Manual configuration

To enable the same OpenAI-compatible Chat Completions server manually,
add server-only environment variables to `.env.local` (never commit it):

```dotenv
RECON_MODEL_ENABLED=1
RECON_MODEL_BASE_URL=http://127.0.0.1:11434/v1
RECON_MODEL_NAME=your-installed-model
# RECON_MODEL_API_KEY=your-provider-key
# Optional: RECON_MODEL_TOKEN_FIELD=max_completion_tokens
# Optional: RECON_MODEL_TEMPERATURE=omit
# RECON_MODEL_MAX_OUTPUT_TOKENS=400
# RECON_MODEL_TIMEOUT_MS=60000
# RECON_MODEL_MAX_CALLS_PER_DAY=25
```

Use the base URL including its API version/path, excluding `/chat/completions`. The local example assumes your configured inference server implements this API and can run the chosen model. Remote endpoints must use HTTPS. No keys are needed for a local server that doesn't require authorization. Each user configures their authorized endpoint/key; no shared Azure credits or embedded provider credentials. The app sends bounded public interface labels (not screenshots, URLs, raw HTML, credentials or cookies) to the configured provider. Public pages may still contain personal data; only use sites and providers you have permission to process. Model output can choose a known renderer, layout, evidence indices, and the order of locally available workflows. The supplied workflow IDs are generated from observed features; the model cannot create, omit, or duplicate modules. This changes actual interface order, not just an explanation; invalid plans use the deterministic order. Invalid response, unavailable endpoint, timeout or improper configuration falls back to the deterministic planner, with explicit status. No generated code is executed. Model requests default to 20 seconds for remote endpoints and 60 seconds for loopback (for slower local models); set RECON_MODEL_TIMEOUT_MS from 5000 to 90000 if needed. A timeout is not a model-quality assessment. Provider inference can cost money; set budgets at the provider before enabling. The local process allows at most 25 model attempts per UTC day by default (configurable 1–500) and never automatically retries. It is not a billing hard cap or shared multi-process quota. Output requests default to 400 tokens (128–2048 allowed); select the token field and omission of temperature according to the chosen provider. Optional RECON_MODEL_RESPONSE_FORMAT=json_object requests structured JSON from compatible servers; default omits it for portability, and the same independent evidence validation always applies. Obvious URL, email and credential-like labels are excluded, but this is not complete personal-data redaction. The UI reports bounded fallback reasons and provider-reported usage when returned.

Compare profile classification, primary workflow ordering and capability preservation against 24 synthetic fixtures without spending credits: `node scripts/evaluate-reconstruction-model.mjs`. To test your configured model, explicitly set `RECON_MODEL_BENCHMARK_ALLOW=1` and run `node --env-file=.env.local scripts/evaluate-reconstruction-model.mjs --provider` (at most five inference attempts on mixed workflows; may consume credits). For a single provider call, append `--case=converter-guide` to that invocation. This is useful for an already-installed local model (for example, Ollama with `RECON_MODEL_NAME=qwen2.5-coder:3b`), where cold startup can take longer than a remote API. Ensure the endpoint is running on the same computer and the model is already installed; no new model download is required. The baseline, provider results including fallback, and actual model-assisted results are reported separately. This small synthetic test is not a real-world or visual-quality benchmark. See the [real CPU model pilot](docs/local-model-benchmark.md): Qwen 1.5B, explicit fallback and latency measurements; deterministic remains the default.

### One-call local model check (optional)

If you already have Ollama and a suitable model on your computer, you can
test the real adapter without buying API credits. Start Ollama normally and
confirm `ollama list` shows the model. The following Windows PowerShell
example targets only the local endpoint; it does not download a model or
modify any files:

```powershell
$env:RECON_MODEL_ENABLED = "1"
$env:RECON_MODEL_BENCHMARK_ALLOW = "1"
$env:RECON_MODEL_BASE_URL = "http://127.0.0.1:11434/v1"
$env:RECON_MODEL_NAME = "qwen2.5-coder:3b"
$env:RECON_MODEL_API_KEY = ""
$env:RECON_MODEL_TIMEOUT_MS = "60000"
node scripts/evaluate-reconstruction-model.mjs --provider --case=converter-guide
```

Run this from the repository with Node 24 after installation. In the final
JSON line, `attempted: 1` is a request, while `modelAssisted: 1` means a valid
model plan was accepted. Check the selected case's `actualOrder` and
`elapsedMs` as well as its fallback reason. A timeout, connection failure
or invalid response does not count as a successful model comparison. Close
that terminal afterwards to discard the session-specific configuration.
No result from a real model has been established by the mock CI alone.
The baseline benchmark now covers 24 synthetic fixtures: profile, primary
workflow, required capabilities and exact module membership. The default
provider comparison remains five calls; use `--case=sortable-table`,
`--case=native-calculator`, `--case=observed-store`, `--case=empty-todo`,
`--case=tabbed-reference` or `--case=linked-library` for one additional case.
The explicit Kanban case is intentionally local-only. The command exits 2
when any requested provider case falls back or misses an expected result;
`assistedCapabilitiesCorrect` counts only accepted model plans, not fallback.
A model plan that would remove an observed structured task, catalog or
collection capability is rejected rather than reducing functionality.

## Tests

```sh
npm run lint
npm run test:reconstruction
npm run test:reconstruction:browser
npm run build
npm run test:reconstruction:api
```

For a nonstandard Chromium install, set `RECON_CHROMIUM_PATH` for capture and `CHROMIUM_PATH` for browser tests. Unit/integration tests cover provider fallback, retired endpoints and URL protections; browser fixtures exercise local application state and playback, not arbitrary real sites. Set `RECON_SMOKE_URL=https://books.toscrape.com/` when running the API test to attempt a separate live public URL smoke test (network availability required). Each API result includes bounded automated local browser checks, with explicit passed, failed, or incomplete status. These cover a core interaction, desktop/mobile width, runtime errors and outbound requests; they are not evidence of exact source-site feature parity or persistent storage in the sandbox.

The unsafe original analyze/generate/modify endpoints are retired (HTTP 410) in this branch. Their retired implementation and provider-specific SDK dependencies were removed from this upgrade branch; the original main branch and Git history remain available. No claim is made that the current implementation can reconstruct every website or is release-ready. See [engineering contract](docs/functional-reconstruction.md) and [beta release acceptance checklist](docs/beta-release-checklist.md).

The upgrade-branch CI workflow runs clean-install, local regression and public URL smoke tests on designated scraping sandboxes (books and quotes) on standard public Linux runners, with model inference disabled. A separate Windows job now requests the same clean install, unit/browser/build/production API regressions and a live bookstore export test. Check actual job results before treating Windows as validated; macOS has not been tested. The isolated JavaScript worker requires Linux Docker and is not part of the Windows baseline.

Standalone-file verification opens exported HTML in an offline Chromium context and checks real state changes and reload persistence. File storage depends on the browser; the local storage namespace distinguishes renderer families to prevent stale cross-family state.

### Optional rendered snapshot (for authorized JavaScript-heavy pages)

The default URL-only mode does not run source JavaScript. If the visible interface is populated by JavaScript, you can use your **own or permissioned public page** in a normal browser, open developer tools, select the rendered `html` element in the Elements inspector, use Copy outerHTML, and save that text in a UTF-8 `.html` file (max 512 KiB). Review the markup first and remove sensitive data, secrets and account details. Do not use authenticated or private pages. Open the local reconstruction dashboard, enter the public URL, expand the optional snapshot section, select the file, confirm permission, and reconstruct.

Snapshot mode does not fetch the provided URL, external styles, assets or routes. It observes the snapshot with source scripting disabled and uses only the deterministic planner even if you configured a model. The raw markup is not exported. The coverage is labelled user-provided, not an independently verified live capture. The snapshot captures visible DOM structure, not source interactions, in-memory application state, protected content or the backend. Use URL-only mode when the initial HTML is sufficient.

A visible complete basic calculator keypad (all digits, four operators and equals, with calculator title/heading) can produce a standalone local calculator with keyboard support, standard arithmetic precedence, decimal input and error handling. It does not evaluate source code or infer arbitrary financial/scientific formulas. When a calculator is the only evidenced workflow, the irrelevant collection UI is omitted.

The planner also composes a local unit-conversion module when visible interface labels explicitly indicate a conversion and both supported unit names (Celsius/Fahrenheit, kilometres/miles, kilograms/pounds). These calculations use standard physical unit definitions, work offline in both directions and are browser-tested; they do not infer arbitrary source formulas, current exchange rates or external services.

### Experimental isolated-rendering research

A separate renderer worker has passed its owned inline-script GitHub CI fixture.
It runs in a disposable Linux Docker container with no network, no host mounts,
read-only filesystem, capped CPU/memory/processes, non-root user, upstream
Playwright seccomp profile and Chromium sandbox explicitly enabled. The host
never runs source JavaScript directly. The worker has no live network. With separate consent, the host may fetch up to three explicitly linked, same-origin JavaScript files (256 KiB each, no queries, redirects, sensitive routes or cross-origin files) via the same public DNS-pinned retrieval. The browser receives only those prepared resources through local interception. No API responses or other external assets are fetched by the worker; it emits a bounded inert markup snapshot.
If the container or sandbox cannot start, it fails closed and retains static evidence. This is an opt-in experimental URL mode, **disabled by default**. This is not a claim of isolation suitable for a public multi-tenant service or general JavaScript site reconstruction.

To test locally with Docker installed (requires image download and build):

```sh
docker build -f docker/Dockerfile.renderer -t reconstruction-renderer:local .
node tests/reconstruction-isolated.mjs
```

For local use only, on Linux start the app from the repository root with `RECON_DYNAMIC_ENABLED=1 npm run dev`, then select the experimental inline-rendering consent checkbox. API callers may send `{"url":"https://your-site.example/","isolatedInlineConfirmed":true}`. For separately authorized linked scripts, check the additional checkbox or send `"isolatedScriptsConfirmed":true` alongside inline consent. Unlisted scripts and APIs remain blocked; modern module graphs may remain partial. Only likely client shells are attempted; successful evidence recovery is separately labelled. A missing worker, disabled operator setting, or no added visible signals produces an explicit static fallback. No model calls in this mode. Do not enable the renderer on an Internet-facing or shared deployment.

See [Playwright Docker guidance](https://playwright.dev/docs/docker) and
[Docker network isolation](https://docs.docker.com/engine/network/drivers/none).
Do not disable the browser sandbox, make the container privileged, attach
the host network, or mount the Docker socket to make this test pass.

Each result also reports measured desktop and mobile body/heading font sizes from source evidence versus the generated browser. Missing source evidence is unobserved and actual differences are displayed in pixels (a 2px tolerance is informational). A visual mismatch does not falsely fail a working interaction or imply pixel-perfect parity.

The isolated-renderer CI also exercises a separate live JavaScript-heavy scraping sandbox (`https://quotes.toscrape.com/js/`) through the production API with explicit inline and linked-script permission. It must recover additional semantic labels compared with static capture, produce a verified local preview and retain saved items when reopened offline. Quotation microdata or clearly attributed quote cards contribute attribution labels only, never the quoted bodies. Failed/no-gain observations report eligible and prepared script counts without exposing source code. A passing fixture or a passing local preview alone cannot substitute for this live test.

### Troubleshooting

- **Chromium unavailable:** run the explicit Playwright installation above again; local verification may be marked incomplete without Chromium. A generated preview alone is not proof of a working export.
- **Private address, timeout or source unavailable:** try a permitted public HTTP(S) site, not localhost/private IPs, login pages or paywalled URLs. A redirect or unsupported server can legitimately fail.
- **Little visible evidence:** try the authorized rendered-snapshot mode. A successful export is an independent approximation; it cannot reconstruct missing backend services.
- **Local capacity reached:** wait for the local rate window and retry; it is not an AI quota.
- **Model fallback:** the no-key baseline still works. Check the configured server URL, model name, credentials and provider quota privately; never paste secrets into a source URL or GitHub issue.
- **Offline bookmarks not retained:** try Chromium with normal storage enabled and reopen the same file path. Storage is browser/profile/file-origin dependent and clearing browser data can erase edits.

A clearly identified public checklist with at least two visible, labeled native
checkboxes can compose a local checklist module regardless of the base renderer.
Completion always starts empty, progress is calculated locally, and resetting or
reopening an offline file works without submitting anything to the source.
Only short labels are observed; hidden/disabled fields, values, initial checked
states, account/consent/payment contexts and obvious sensitive labels are excluded.
This is not arbitrary form reconstruction or a way to complete source workflows.

When a visible public task-entry control and workspace labels are both present,
the workspace renderer starts with an empty task list rather than invented
source data. It supports completion toggles, active/completed views, bulk
completion and clearing completed tasks, with offline browser persistence.
Only recognized task-entry labels are detected; text input values and password
fields are not copied. The new live regression targets the open educational
[TodoMVC Closure example](https://todomvc.com/examples/closure/) independently
of the scraping sandboxes. It requires URL-to-export plus actual offline task
creation, completion, filtering, deletion and reload. Read the CI result before
claiming it passed; it is not a reproduction of TodoMVC's code or backend.

### Sortable public data tables

A complete visible native table with two or more explicit sortable header buttons can produce an independent table with observed column labels, synthetic example rows, accessible ascending/descending sorting and local filtering. No source table cells, original values, sort implementation or private records are imported. Unsupported/complex tables (including merged cells) are not mapped by this module.

### Local Kanban board

A clearly identified Kanban/task board with visible To Do (or Backlog), In Progress, and Done (or Completed) headings and task creation evidence can produce an empty local board with three status lanes. Add, edit, delete, move cards by drag-and-drop or by the accessible status selector, and reload the same export to retain local state. No source task data or collaboration backend is imported into the runtime; board planning stays local without invoking the optional model.

### Measured visual palette

The source body/root, visible opaque card surface, navigation surface and first visible solid button can contribute validated RGB color tokens. Generated text colors may differ to improve contrast. The result compares measured opaque RGB source and generated browser values independently from typography and layout; missing values remain unobserved, and gradients, images, original CSS, exact component design and pixel parity are not reproduced.

## License

The project's original code and documentation on this branch are available under the [MIT License](LICENSE). Keep the copyright and permission notice when redistributing copies or substantial portions. Standalone HTML carries that notice in a comment and editable project ZIPs include a LICENSE file. Third-party dependencies, runtime components, fonts and other materials retain their own licenses and notices, including [Playwright's Apache 2.0 license](docker/PLAYWRIGHT-LICENSE) for the isolated renderer. The MIT grant does not extend to third-party websites, their source code, brands, media, assets, content or data, nor does it grant permission to access or reproduce them. Use only material you are authorized to process and redistribute.

### Source-first landing reconstruction (30 December)
The prior generic dashboard-first renderer was a visual regression for marketing/storefront homepages. When public evidence contains a primary navigation and multiple visible heading/CTA groups, the export now reconstructs the source's navigation and page-section hierarchy first, with measured hero dimensions, typography, colors and CTA labels. Functional controls remain independent, below the observed page; visible shopping CTA groups can seed the actual product-family names with explicitly synthetic prices. No unrelated generic product cards are inserted on recognized landing pages. Unreconstructed source destinations and media remain explicit limitations. This mode is independent of model selection and does not copy source scripts, stylesheets, protected media or backend behavior. Layout measurements and local function checks are not pixel parity.

A user-reported Apple test initially produced a generic Market Studio with bag/lamp/notebook; the model call succeeded, but visual fidelity failed. On a separately fetched public homepage HTML and available page CSS, the new capture recovered the actual navigation and iPhone, AirPods Pro 3, iPad and MacBook Neo sections; the independent local cart, detail and mobile checks passed. Source media is not included. This is a scoped corrective step, not complete Apple parity or full reconstruction.

### Permissioned hero images (URL-only capture)

When you **own the images or have permission to reproduce them**, enable the
image checkbox before reconstructing. The option resets when you change the
URL or select a snapshot or dynamic capture. Up to three visible hero image
requests may be made through the same public-IP-pinned capture budget.
Only same-origin PNG/JPEG resources without query strings, fragments, redirects
or sensitive path segments are eligible; each input is capped at 512 KiB,
4 million pixels and 4096 px per side. Images are decoded in a separate
offline browser and re-encoded (maximum 1200 px) before inclusion. This
strips original metadata and prevents active source content. Images that
cannot be recovered remain placeholders; cross-origin redirects of the
initial source disable image capture. Local standalone and editable
exports embed only normalized raster data, never remote image requests.
The option does not reproduce arbitrary galleries, video, audio, copyrighted
music or private content, and does not grant any rights to source images.

### Source-first page geometry

For pages with a visible public navigation group and multiple semantic content
panels, the renderer preserves the observed heading order, measured row and
column positions, panel sizing/padding and caption typography using a bounded
responsive grid, rather than replacing the page with generic cards. It also
supports editorial panels without sales buttons, including genuine sidebars.
An apparent narrow nav that overlaps a main panel (for example a collapsed
flyout in inert capture) is not treated as a desktop sidebar. Supported visible
same-document anchor relationships become independent local panel navigation;
raw source hrefs, scripts and IDs are not imported. If a wordmark heading is
unavailable with images blocked, matched visible CTA accessibility labels can
recover its public title without reading hidden source text.

The geometry is approximate (rounded to 1% columns); complex overlaps,
unobserved media, hidden navigation, skipped panels and responsive behavior
outside the supported layout cannot be reconstructed from this evidence.
The separate mobile layout stacks panels, not necessarily exactly as the source.
The existing local workflows remain independent, not the original backend.
