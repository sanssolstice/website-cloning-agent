# Beta release acceptance checklist

Target: a **local developer beta** for permitted public-site reconstruction.
Not an Internet-facing hosted service, production site copier, or guarantee of
arbitrary website functionality. A model endpoint is optional and operator owned.
No paid inference is necessary for the default installation.

## Evidence before publishing

Record the exact commit, CI run, OS, source permission, test result and remaining
limitations. A new commit is not verified by CI from an older commit.

| Gate | Required evidence |
| --- | --- |
| Clean installation | Windows and Linux fresh checkout with Node 24, locked dependencies and standard Chromium; successful static lint, offline setup check and production build |
| Real URL workflow | Public designated sandbox from URL to verified preview, downloaded HTML and offline interaction; record each tested site, not a blanket claim |
| Unseen composition | Multiple distinct permissioned source structures and profile families, without relying on domain names; record wrong classifications and failures |
| Dynamic sources | Explicit default static limitation and opt-in isolated worker checks, including actual live client-rendered evidence recovery; unsupported API/module flows reported |
| Visual fidelity | Measure source and output typography and first-row semantic collection counts on desktop/mobile; report mismatches, missing evidence and layout bounds instead of pixel-parity claims |
| Functional checks | Actual local state changes, search, CRUD or applicable controls, offline file reload persistence; no outgoing source requests |
| Portability | Transfer the downloaded file to a fresh browser with no network and no source cache, including a path with spaces/non-ASCII text; desktop/mobile width. Download/extract editable project ZIP on Windows/Linux, run its local server, edit data and verify behavior |
| Model | Deterministic and mock-provider fallback/limits tested; [Real local pilot](local-model-benchmark.md) confirms transport and mixed success; strict provider-only evaluation not passed |
| Dependency advisories | Clean locked install and `npm audit --audit-level=high`; no unresolved known high/critical runtime or development findings at the tested date |
| Failure/security | Private/invalid addresses, invalid or oversize payload, unsafe redirect/resource restrictions, loopback Host and origin checks, timeout/error handling; no credentials or protected media in exports |
| First run | Production dashboard built-in sample with no source/model requests, download and offline state; independent human usability remains a separate manual gate |
| Documentation | Working commands, no-key workflow, limits, support matrix, troubleshooting; known failures explained |

## Current support boundaries

- Local, single-user execution on a loopback address only. Windows and Linux
  baseline CI jobs are required; macOS remains unverified.
- Default static capture does not execute untrusted source scripts or access
  protected/private settings, accounts or APIs. Experimental isolated rendering
  is opt-in, Linux Docker only, and limited to prepared resources.
- No server-side source backend recovery, real online transactions, proprietary
  media or guaranteed pixel fidelity. Local demonstration data is not an audit
  of source behavior.
- A failed or incomplete check must remain visible in the output. A passing
  local check does not prove source feature parity.
- Do not publish as generally release-ready until the scope, committed revision
  and independent verification are reviewed. Distinguish unsupported capabilities
  from failed checks and record remaining work.

The maintainer selected the [MIT License](../LICENSE) for the project's original code and documentation. Preserve independent third-party licenses and notices; website content and assets are not covered by this grant. Before tagging or merging a public release, confirm release scope with the maintainer. Record the final commit and independent CI run, and clearly mark real-provider and human usability checks as unverified if not performed.

Review the [CI workflow](../.github/workflows/reconstruction.yml) and actual run
results on GitHub. Release readiness is assessed against these gates, not the
number of tests or the presence of a successful build.
