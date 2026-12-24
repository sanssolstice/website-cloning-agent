import assert from "node:assert/strict";
import {isolatedRender} from "../lib/reconstruction/isolated-dynamic.mjs";
import {observeHtml,improveShellEvidence} from "../lib/reconstruction/capture.mjs";
import {renderStandalone} from "../lib/reconstruction/runtime.mjs";
import {verifyStandalone} from "../lib/reconstruction/verify.mjs";
// Owned test fixture, not remote untrusted source. Demonstrate that the
// networkless worker actually renders an inline client script.
const fixture='<title>Rendered directory</title><main id="app"></main><script>document.querySelector("#app").innerHTML="<h1>Directory</h1><article><h2>Oak</h2></article><article><h2>Elm</h2></article>";fetch("http://203.0.113.1/private").then(()=>{document.querySelector("main").insertAdjacentHTML("beforeend","<h2>Unexpected network</h2>")}).catch(()=>{});</script><input type=hidden value="not-for-export"><iframe src="https://example.invalid/private"></iframe>';
const staticEvidence=await observeHtml(fixture,"https://fixture.example/");
assert.equal(staticEvidence.headings.length,0);
const rendered=await isolatedRender(fixture,{debugStartup:true});
assert(!rendered.includes("<script")&&!rendered.includes("<iframe")&&!rendered.includes("not-for-export")&&!rendered.includes("Unexpected network"));
const observed=await observeHtml(rendered,"https://fixture.example/");
assert.deepEqual(observed.headings,["Directory","Oak","Elm"]);
const integrated=await improveShellEvidence(staticEvidence,fixture,"https://fixture.example/",{requested:true,enabled:true});
assert.equal(integrated.dynamicObservation,"recovered",JSON.stringify(integrated.warnings));
assert.equal(integrated.captureMode,"isolated-inline-render");
assert.deepEqual(integrated.headings,["Directory","Oak","Elm"]);
assert.equal(integrated.coverage.sourceInteractionsObserved,false);
const report=await verifyStandalone(renderStandalone(integrated));
assert.equal(report.status,"local-checks-passed",JSON.stringify(report));
console.log("PASS: networkless non-root sandbox rendered inline client code into inert markup; local reconstruction verified");
