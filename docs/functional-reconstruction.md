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
- Milestones by Dec 31: safe input and evidence planner; standalone interactions; URL-to-preview/download; provider integration and fallback; richer evidence/routes and visual checks; documented tests, verified branch and release report.

Current checkpoint: initial four-family independent runtime, static public HTML capture, `/reconstruct` UI and download, unit tests and fixture browser tests. The runtime is template-based, not a pixel-perfect clone. Dynamic discovery, custom model integration and per-job visual/interaction verification are pending.

