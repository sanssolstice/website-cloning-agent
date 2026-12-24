# Experimental renderer isolation

`playwright-seccomp.json` is the upstream Playwright Docker seccomp profile from
[Playwright v1.63.0](https://github.com/microsoft/playwright/blob/v1.63.0/utils/docker/seccomp_profile.json),
distributed under the accompanying Apache 2.0 license. It is used with a
non-root browser and Chromium sandbox enabled. The image is intentionally
networkless at runtime and has no host mounts or secrets.

This is a testable building block, not a hardened multi-tenant isolation
service. Do not expose the renderer or Docker daemon to untrusted callers.
