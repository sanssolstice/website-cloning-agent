# Functional Reconstruction: local beta release candidate (draft)

This is a **draft**, not a release tag or a claim of arbitrary website
reconstruction. The original default branch remains unchanged.

## What the upgrade provides

- Public HTTP(S) URL capture with bounded navigation discovery, no source
  accounts or protected assets, and measured approximate visual adaptation.
- Evidence-driven independent interactive prototypes: collections and catalog,
  task list and Kanban, locally generated audio/player workflows, analytics
  examples, basic arithmetic, unit conversion, checklist, tabs, table sorting
  and FAQ disclosures. See the [support matrix](support-matrix.md) for the
  narrower supported behavior and actual test provenance.
- Download a standalone HTML file or editable dependency-free project ZIP.
  The export owns its state and does not depend on the source at runtime.
- No model key required. Optional operator-configured provider decisions
  cannot generate arbitrary executable code or drop grounded capabilities.
- Built-in no-key offline sample, actionable errors, previous export retained
  on failed requests, local verification status and observed limitations.
- Experimental explicit opt-in networkless script observation on Linux Docker.

## Verified evidence as of December 29, 2026

The previously verified remote checkpoint is
[`d9af25cd`](https://github.com/sanssolstice/website-cloning-agent/commit/d9af25cd42bcd95d748d01099add807443e5caa7).
[Independent CI run 52511734301](https://github.com/sanssolstice/website-cloning-agent/actions/runs/52511734301)
passed. The run includes standard Windows and Linux clean-install checks and
the live example jobs, including the new direct-URL combobox and slider partial-coverage checks; see [verified examples](verified-examples.md).
This is historical evidence, not a substitute for CI on a subsequent commit.

## Before a maintainer-approved release

- Run the final revision through the complete independent CI matrix, including
  the dependency audit, and record the exact run.
- Ask a willing first-time tester to follow the [first-run guide](first-run.md)
  without coaching. Automated success is not human usability validation.
- [Real local Qwen pilot](local-model-benchmark.md) verifies the transport and some model-assisted plans; strict provider-only benchmark still fails (timeout/invalid plan). Deterministic remains default. Do not imply broader model performance.
- The maintainer selected [MIT](../LICENSE) for the project's original code and
  documentation. Retain third-party notices and respect separate source-content
  rights. Confirm release/merge scope with the maintainer.
- Do not deploy this experimental local app to the public Internet. No
  production authentication, tenant isolation, general source parity,
  arbitrary dynamic API reconstruction, protected-media copying or macOS
  support is claimed.

[Acceptance checklist](beta-release-checklist.md) · [Security policy](../SECURITY.md)

December 30: exact [CI 52639600469](https://github.com/sanssolstice/website-cloning-agent/actions/runs/52639600469) passed for 727d041. Subsequent privacy regression reproduces hidden/unsupported nested source evidence leakage on synthetic input and fixes it. The new accordion-form holdout reports unmapped disclosures, not functional parity. No source private form data, source scripts, or protected assets are needed for this check. See the updated support matrix for separate evidence levels.
