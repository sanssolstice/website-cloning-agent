# Experimental renderer isolation

`playwright-seccomp.json` is the upstream Playwright Docker seccomp profile from
[Playwright v1.63.0](https://github.com/microsoft/playwright/blob/v1.63.0/utils/docker/seccomp_profile.json),
distributed under the accompanying Apache 2.0 license. **Modified:** one chroot syscall rule is unconditional at the seccomp layer so Chromium can create its own restricted filesystem sandbox inside its user namespace. Linux still requires CAP_SYS_CHROOT in the caller’s user namespace, and the outer container drops all capabilities. No capabilities are added. See [Chromium sandbox credentials implementation](https://chromium.googlesource.com/chromium/src/sandbox/+/refs/heads/main/linux/services/credentials.cc) and [Linux chroot(2)](https://man7.org/linux/man-pages/man2/chroot.2.html). It is used with a
non-root browser and Chromium sandbox enabled. The image is intentionally
networkless at runtime and has no host mounts or secrets.

This is a testable building block, not a hardened multi-tenant isolation
service. Do not expose the renderer or Docker daemon to untrusted callers.
