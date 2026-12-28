# Security scope (experimental local beta)

This branch is intended for a trusted single operator on a local machine.
Do not publish the reconstruction server on the Internet, share its port via
an untrusted tunnel, or bind it to an externally reachable interface. It is
not an authenticated multi-tenant service.

## Operating boundaries

- Reconstruct only public content you have permission to observe and reuse.
  Never submit passwords, private pages, signed links, production credentials,
  confidential data or private rendered snapshots.
- Capture validates public IPv4 DNS results and HTTP(S) destinations, checks
  redirects, bounds input/response sizes and source network time, and blocks
  source script execution and unrestricted browser requests by default.
  Static capture removes automatic refresh, base tags and speculative
  connection hints before Chromium sees the markup, inserts a restrictive CSP,
  enables offline mode, and intercepts requests. Source transport avoids pooled
  connections so the validated DNS result governs each request. An owned local
  connection probe checks this behavior; it does not prove universal isolation.
  These controls are not an independent hardened network firewall or a
  guarantee against unknown browser/framework vulnerabilities.
- The optional isolated renderer processes untrusted scripts in a restricted,
  networkless Linux Docker container. It is off by default. Do not weaken its
  isolation or run it with host networking, privileges or host mounts.
- The model endpoint is operator-configured and optional. It receives bounded
  public UI labels, not source HTML or cookies; this is not a general-purpose
  PII scrubbing service. Use only an authorized provider, set provider budgets,
  and keep `.env.local` out of Git. No model-generated code is executed.
- Output uses controlled HTML/CSS/JS and CSP. The preview runs in a sandbox;
  downloaded files may use local browser storage. Do not treat a downloaded
  prototype as a production backend or connect it to sensitive systems.
- The app has no production authentication, tenant isolation, durable quotas,
  independent egress enforcement, abuse monitoring or production incident
  response process. Do not expose it to untrusted users without these controls
  and a separate security review.

## Checking dependencies

Use Node 24 and the committed lockfile. `npm ci --ignore-scripts` installs the
locked dependencies; `npm audit --omit=dev --audit-level=high` checks current
registry advisories for runtime dependencies. Run full `npm audit` for the
development environment as well. CI rejects known high/critical advisories in
the full locked dependency graph. A clean advisory report is not proof of security.

## Reporting a vulnerability

Use the repository's private vulnerability reporting option if enabled.
Otherwise, ask the maintainer for a private reporting channel before sending
sensitive details. Do not publish credentials, private URL tokens, captured
private data or weaponized reproduction details in a public issue. Include a
sanitized description, affected commit, OS/Node version and minimal safe
reproduction using an owned local fixture. Never test on systems you do not own
or lack permission to test.

## December 28, 2026 dependency review

The locked Next.js 16.3.6 dependency graph had five production advisories,
including high and critical findings. Upgrade Next.js and its matching lint
configuration to 16.5.3, and refresh compatible transitive versions (including
source-map-js, cross-spawn, zod, semver and TypeScript ESLint). The full npm
registry audit on the resulting lockfile returned zero known advisories at
review time. Subsequent advisories may change that result. The independent
CI gate runs on each upgrade-branch push; this is not a penetration test.
