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

// Owned fixture: explicit same-origin linked script and only its prefetched body.
const linked='<title>Module directory</title><main id="app"></main><script type="module" src="/assets/app.mjs"></script><script src="https://other.example/never.js"></script>';
const linkedInitial=await observeHtml(linked,"https://fixture.example/directory",null,true);
assert.deepEqual(linkedInitial.scriptCandidates,["https://fixture.example/assets/app.mjs"]);
const body='document.querySelector("#app").innerHTML="<h1>Module directory</h1><article><h2>Alder</h2></article><article><h2>Birch</h2></article>"; fetch("/assets/app.mjs").then(()=>document.querySelector("main").insertAdjacentHTML("beforeend","<h2>Unexpected fetch</h2>")).catch(()=>{}); fetch("https://other.example/api").then(()=>document.querySelector("main").insertAdjacentHTML("beforeend","<h2>Unexpected network</h2>")).catch(()=>{});';
const linkedResult=await improveShellEvidence(linkedInitial,linked,"https://fixture.example/directory",{requested:true,enabled:true,bundlesRequested:true,loadScript:async url=>{assert.equal(url,"https://fixture.example/assets/app.mjs");return body;}});
assert.equal(linkedResult.captureMode,"isolated-script-render",JSON.stringify(linkedResult.warnings));
assert.deepEqual(linkedResult.headings,["Module directory","Alder","Birch"]);
assert.equal(linkedResult.scriptResourcesPrepared,1);assert(!JSON.stringify(linkedResult).includes("Unexpected fetch"));
assert.equal((await verifyStandalone(renderStandalone(linkedResult))).status,"local-checks-passed");
console.log("PASS: owned linked module fixture, exact prefetched script only, live network and fetch blocked");

// Owned classic-script fixture with parser-time document.write, matching a
// common public quotation-card rendering pattern without copying source code.
const classic='<title>Reading collection</title><main id="app"><script src="/assets/util.js"></script><script>window.listLabels(["Author One","Author Two"]).forEach(name=>document.write("<div class=quote><span class=text>Mock quotation body</span><small class=author>"+name+"</small></div>"));</script></main>';
const classicURL="https://fixture.example/collection";
const classicStatic=await observeHtml(classic,classicURL,null,true);
assert.equal(classicStatic.records.length,0);
const classicResult=await improveShellEvidence(classicStatic,classic,classicURL,{requested:true,enabled:true,bundlesRequested:true,loadScript:async url=>{assert.equal(url,"https://fixture.example/assets/util.js");return "window.listLabels = values => values;";}});
assert.equal(classicResult.captureMode,"isolated-script-render",JSON.stringify(classicResult.warnings));
assert.equal(classicResult.scriptResourcesEligible,1);assert.equal(classicResult.scriptResourcesPrepared,1);
assert.deepEqual(classicResult.records,[{label:"Author One",group:"Quoted authors"},{label:"Author Two",group:"Quoted authors"}]);
assert(!JSON.stringify(classicResult).includes("Mock quotation body"));
console.log("PASS: classic linked script and parser-time quote cards, attribution-only evidence");
