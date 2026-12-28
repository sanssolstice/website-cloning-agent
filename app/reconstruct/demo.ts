// Original, application-owned HTML for the first-run experience. It goes
// through the existing snapshot capture, planner, and verifier, not a static
// canned result. No source host is contacted and no provider is consulted.
export const localDemo = {
  url: "https://demo.invalid/reading",
  snapshot: `<!doctype html><html lang="en"><head><meta charset="utf-8">
<title>Local demo reading room</title>
<style>
body{background:#eef2ef;color:#263b30;font-family:Arial,sans-serif;font-size:16px}
nav{background:#2e4a3a;color:#fff;padding:16px}main{padding:24px}
section.cards{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}
article{background:#fff;color:#263b30;border-radius:12px;padding:15px}
@media(max-width:650px){section.cards{grid-template-columns:1fr}}
</style></head><body><nav>Sample reading room</nav><main><h1>Reading room</h1>
<section class="cards"><article><h2>Field notes</h2></article><article><h2>Design journal</h2></article><article><h2>Reference guide</h2></article></section>
<fieldset><legend>Reading checklist</legend><label><input type="checkbox">Choose a note</label>
<label><input type="checkbox">Review the guide</label></fieldset></main></body></html>`,
  permissionConfirmed: true,
} as const;
