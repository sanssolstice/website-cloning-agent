import assert from "node:assert/strict";
import { chromium } from "playwright";
import { renderStandalone } from "../lib/reconstruction/runtime.mjs";
import { createServer } from "node:http";
const evidence={
 music:{title:"Music playlists"},commerce:{title:"Shop products"},workspace:{title:"Task boards"},content:{title:"Welcome",headings:["Alpha","Beta"]},video:{title:"Video player",headings:["Video player"],videoPlayerCount:1}
};
const server=createServer((req,res)=>{
 const k=req.url.slice(1);if(!evidence[k])return res.writeHead(404).end();
 res.writeHead(200,{"Content-Type":"text/html"}).end(renderStandalone({url:"https://example.com/"+k,...evidence[k]}).html);
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const origin="http://127.0.0.1:"+server.address().port;
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined});
const page=await browser.newPage();const errors=[];page.on("pageerror",e=>errors.push(e.message));
try {
 await page.goto(origin+"/music");
 await page.getByLabel("New playlist").fill("Focus"); await page.getByRole("button",{name:"Create playlist"}).click();
 await page.getByRole("button",{name:"Add to Focus"}).first().click();
 await page.getByRole("button",{name:"Focus",exact:true}).click();
 assert.equal(await page.locator("article").count(),1);
 await page.getByRole("article").getByRole("button",{name:"Play",exact:true}).click();
 await page.waitForFunction(()=>document.querySelector("audio").currentTime>0,{},{timeout:10000});
 await page.getByRole("button",{name:"Next",exact:true}).click();assert.equal(await page.locator("#playing").textContent(),"Late night");await page.waitForFunction(()=>!document.querySelector("audio").paused);
 await page.getByRole("button",{name:"Repeat",exact:true}).click();assert(await page.locator("audio").evaluate(x=>x.loop));
 await page.getByRole("button",{name:"Pause",exact:true}).click();
 await page.getByLabel("Playlist name").fill("Deep Focus");await page.getByRole("button",{name:"Rename playlist"}).click();
 assert(await page.getByRole("button",{name:"Deep Focus",exact:true}).isVisible());
 assert(await page.locator("audio").evaluate(x=>x.paused));
 await page.reload(); await page.getByRole("button",{name:"Deep Focus",exact:true}).click();assert.equal(await page.locator("article").count(),1);
 await page.goto(origin+"/commerce");await page.getByRole("button",{name:"Add to cart"}).first().click();await page.getByRole("button",{name:"Cart (1)"}).click();assert(await page.getByText("Cart subtotal · $24").isVisible());await page.getByRole("button",{name:"Place demo order"}).click();assert(await page.getByText("Demo order 1 saved locally. No payment made.").isVisible());
 await page.goto(origin+"/workspace");await page.getByLabel("New task").fill("Ship v2");await page.getByRole("button",{name:"Add task"}).click();await page.getByLabel("Task status: Ship v2").selectOption("Done");await page.reload();assert.equal(await page.getByLabel("Task status: Ship v2").inputValue(),"Done");
 await page.goto(origin+"/content");await page.getByLabel("Search").fill("beta");assert.equal(await page.locator("article").count(),1);assert(await page.getByRole("heading",{name:"Beta"}).isVisible());
 await page.goto(origin+"/video");
 await page.getByRole("button",{name:"Save clip: Hue-shift study",exact:true}).click();
 await page.reload();
 await page.getByRole("button",{name:"Saved clips",exact:true}).click();
 assert(await page.getByRole("button",{name:"Watch Hue-shift study",exact:true}).isVisible());
 assert.equal(await page.getByRole("button",{name:"Watch Color motion study",exact:true}).count(),0);
 await page.setViewportSize({width:390,height:844});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.deepEqual(errors,[]);
 console.log("PASS: music playback, playlist persistence, cart and demo order, task persistence, content search, mobile width, no page errors");
}finally{await browser.close();await new Promise(r=>server.close(r));}
// Exercise actual capture -> plan -> export on independent static fixtures, not just prebuilt evidence.
const {observeHtml}=await import("../lib/reconstruction/capture.mjs");
const {planReconstruction,createModelBudget}=await import("../lib/reconstruction/model.mjs");
if(process.env.CHROMIUM_PATH&&!process.env.RECON_CHROMIUM_PATH)process.env.RECON_CHROMIUM_PATH=process.env.CHROMIUM_PATH;
const source='<html><head><title>Independent reading catalog</title></head><body style="color:rgb(25,25,25);background:#eef1f4"><main style="display:grid"><h1>Field notes</h1><section><h2>Bird watching</h2><button style="background:#face01">Save</button></section><section style="display:none"><h2>Hidden task boards</h2></section><script>document.title="INJECTED";</script></main></body></html>';
const captured=await observeHtml(source,"https://reading.example/notes");
assert.equal(captured.title,"Independent reading catalog");
assert.deepEqual(captured.headings,["Field notes","Bird watching"]);
assert.equal(captured.colors.accent,"rgb(250, 206, 1)");
assert(captured.layout.grid);
assert(captured.landmarks.some(x=>x.tag==="main"));
const plan=await planReconstruction(captured,{env:{}});
const standalone=renderStandalone(captured,plan);
assert.equal(standalone.spec.profile,"content");
const capturedBrowser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined});
try{
 const page=await capturedBrowser.newPage({viewport:{width:390,height:844}});
 const outbound=[];page.on("request",r=>outbound.push(r.url()));
 await page.setContent(standalone.html);
 await page.getByLabel("Search").fill("bird");
 assert(await page.getByRole("heading",{name:"Bird watching"}).isVisible());
 assert.equal(await page.locator(".card").count(),1);
 assert.equal(outbound.length,0);
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
}finally{await capturedBrowser.close();}
console.log("PASS: raw HTML capture -> structured evidence -> deterministic plan -> interactive export, with no outbound requests");

const {verifyStandalone}=await import("../lib/reconstruction/verify.mjs");
for(const [kind,input] of Object.entries(evidence)){
 const report=await verifyStandalone(renderStandalone({url:"https://unseen.example/"+kind,...input}));
 assert.equal(report.status,"local-checks-passed",JSON.stringify(report));
}
const missing=await verifyStandalone(renderStandalone({url:"https://unseen.example/empty",title:"Empty"}));
assert.equal(missing.status,"local-checks-failed");
console.log("PASS: per-job independent browser checks for all four base families plus video; empty evidence cannot pass");
// Break the actual generated document, then verify a fresh independent
// result to ensure the failed browser session did not poison later work.
const interrupted=await verifyStandalone({...renderStandalone({url:"https://fixture.invalid/broken",title:"Original fixture"}),html:"<!doctype html><title>Missing application root</title>"});
assert.equal(interrupted.status,"local-checks-incomplete");
assert(interrupted.checks.some(c=>c.name==="Browser verification could not complete"&&!c.passed));
const afterInterrupted=await verifyStandalone(renderStandalone({url:"https://fixture.invalid/recovered",title:"Library",headings:["Alpha","Beta","Gamma"]}));
assert.equal(afterInterrupted.status,"local-checks-passed",JSON.stringify(afterInterrupted));
console.log("PASS: malformed runtime is incomplete, browser closes, next real verification succeeds");
const routeReport=await verifyStandalone(renderStandalone({url:"https://unseen.example/",title:"Reference",headings:["Introduction"],routes:[{status:"observed",label:"About",title:"About this site",headings:["Background"]},{status:"unavailable",label:"Docs",path:"/docs"}]}));
assert.equal(routeReport.status,"local-checks-passed",JSON.stringify(routeReport));
assert(routeReport.checks.some(c=>c.name==="Observed page navigation"&&c.passed));
console.log("PASS: offline observed-route navigation and return");
const secondaryEvidence={url:"https://unseen.example/",title:"Reference",headings:["Introduction"],routes:[{status:"observed",label:"Catalog",title:"Catalog",path:"/catalog",headings:["Products"],records:[{label:"Example A",group:"One"},{label:"Example B",group:"Two"}]}]};
const secondaryResult=renderStandalone(secondaryEvidence);
const secondaryReport=await verifyStandalone(secondaryResult);
assert.equal(secondaryReport.status,"local-checks-passed",JSON.stringify(secondaryReport));
assert(secondaryReport.checks.some(c=>c.name==="Secondary-page saved labels survive navigation"&&c.passed));
console.log("PASS: observed secondary-page search, saving, filtering and navigation persistence");

const redesigned=await observeHtml('<html><head><link rel="stylesheet" href="/assets/design.css"><link rel="stylesheet" href="https://evil.example/hidden.css"></head><body><header>Navigation</header><main><h1>Design reference</h1><article>Content</article></main></body></html>',"https://reference.example/",async url=>{
 assert.equal(url,"https://reference.example/assets/design.css");
 return 'body{font:17px Georgia,serif;background:#f7e8cf;color:#202020}header{height:60px}main{padding:24px}h1{font-size:48px;font-weight:600}article{border-radius:6px}@media(max-width:600px){h1{font-size:28px}}';
});
assert.equal(redesigned.stylesheets.observed,1);
assert.equal(redesigned.visual.bodySize,17);assert.equal(redesigned.visual.headingSize,48);assert.equal(redesigned.mobile.headingSize,28);
const visualExport=renderStandalone(redesigned);
assert.equal(visualExport.spec.visual.font,"serif");assert.equal(visualExport.spec.visual.navMode,"top");assert.equal(visualExport.spec.visual.radius,6);
const visualBrowser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined});
try{
 const p=await visualBrowser.newPage({viewport:{width:1280,height:900}});
 await p.setContent(visualExport.html);
 assert.equal(await p.locator("header h1").evaluate(e=>getComputedStyle(e).fontSize),"48px");
 assert.equal(await p.locator("body").evaluate(e=>getComputedStyle(e).fontSize),"17px");
 await p.setViewportSize({width:390,height:844});
 assert.equal(await p.locator("header h1").evaluate(e=>getComputedStyle(e).fontSize),"28px");
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
}finally{await visualBrowser.close();}
console.log("PASS: bounded external stylesheet observation, responsive source design tokens and offline rendering");
const metadataCapture=await observeHtml('<html><head><title>Public Help</title><script type="application/ld+json">{"@type":"FAQPage","mainEntity":[{"@type":"Question","name":"do not copy me"}]}</script></head><body><div id="root"></div><script>document.querySelector("#root").innerHTML="<h1>Script executed</h1>"</script></body></html>',"https://metadata.example/");
assert.equal(metadataCapture.coverage.mode,"metadata-assisted");assert.equal(metadataCapture.headings.length,0);assert(!JSON.stringify(metadataCapture).includes("do not copy me"));
const metadataExport=renderStandalone(metadataCapture);
assert(metadataExport.spec.extensions.faq);assert(metadataExport.spec.content.metadataOnly);
const metadataReport=await verifyStandalone(metadataExport);
assert.equal(metadataReport.status,"local-checks-passed",JSON.stringify(metadataReport));
assert(metadataReport.checks.some(x=>x.name==="Expandable demo help"&&x.passed));
console.log("PASS: inert JSON-LD shell capture, explicit synthetic content, composable help interaction");
const sortResult=await verifyStandalone(renderStandalone({url:"https://unseen.example/collection",title:"Reference",headings:["Zulu","Alpha","Middle"],controls:["Sort"]}));
assert.equal(sortResult.status,"local-checks-passed",JSON.stringify(sortResult));
assert(sortResult.checks.some(x=>x.name==="Local collection sorting"&&x.passed));
console.log("PASS: evidence-driven local sorting composed across renderer families");
const dashboard=renderStandalone({url:"https://unseen.example/insights",title:"Metrics dashboard",headings:["Monthly metrics","Analytics summary"],controls:["Date range","Search"]});
const dashboardReport=await verifyStandalone(dashboard);
assert.equal(dashboardReport.status,"local-checks-passed",JSON.stringify(dashboardReport));
assert(dashboardReport.checks.some(x=>x.name==="Metric date-range calculation"&&x.passed));
console.log("PASS: synthetic analytics dashboard with calculated date ranges, chart and metric search");

const {mkdtemp,writeFile,rm}=await import("node:fs/promises");
const {tmpdir}=await import("node:os");const {join}=await import("node:path");const {pathToFileURL}=await import("node:url");
const standaloneDir=await mkdtemp(join(tmpdir(),"recon-file-test-"));
const standaloneFile=join(standaloneDir,"workspace.html");
await writeFile(standaloneFile,renderStandalone({url:"https://unseen.example/tasks",title:"Project task board",headings:["Tasks","Workspace"]}).html);
const offlineBrowser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined});
try{
 const ctx=await offlineBrowser.newContext({offline:true});
 const p=await ctx.newPage();await p.goto(pathToFileURL(standaloneFile).href);
 await p.getByLabel("New task").fill("Persist offline task");await p.getByRole("button",{name:"Add task"}).click();
 await p.getByLabel("Task status: Persist offline task").selectOption("Done");await p.reload();
 assert.equal(await p.getByLabel("Task status: Persist offline task").inputValue(),"Done");
}finally{await offlineBrowser.close();await rm(standaloneDir,{recursive:true,force:true});}
console.log("PASS: standalone file works without network and persists user-created task after reload");
const collection=await observeHtml('<title>Field guide</title><main><h1>Field guide</h1>'+["Trees","Flowers"].map((group,i)=>'<section><h2>'+group+'</h2>'+Array.from({length:5},(_,j)=>'<article><h3>Specimen '+(i*5+j)+'</h3><p>Unexported description</p></article>').join("")+'</section>').join("")+'<section style="display:none"><article><h3>Hidden record</h3></article></section></main>',"https://collection.example/");
assert.equal(collection.records.length,10);assert.equal(collection.records[0].group,"Trees");assert(!JSON.stringify(collection.records).includes("Unexported description"));
const collectionResult=renderStandalone(collection);
const collectionReport=await verifyStandalone(collectionResult);
assert.equal(collectionReport.status,"local-checks-passed",JSON.stringify(collectionReport));
assert(collectionReport.checks.some(c=>c.name==="Collection pagination"&&c.passed));
assert(collectionReport.checks.some(c=>c.name==="Observed collection section filter"&&c.passed));
assert(collectionReport.checks.some(c=>c.name==="Local collection details"&&c.passed));
console.log("PASS: source semantic collection discovery, independent section filters, pagination and item details");
// Repeatedly exporting the same URL must not resurrect deleted records or
// accidentally apply a saved marker to a different item at the same index.
let liveExport=collectionResult.html;
const refreshServer=createServer((req,res)=>res.writeHead(200,{"Content-Type":"text/html"}).end(liveExport));
await new Promise(r=>refreshServer.listen(0,"127.0.0.1",r));
const refreshBrowser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined});
try{
 const p=await refreshBrowser.newPage({viewport:{width:390,height:844}});
 await p.goto("http://127.0.0.1:"+refreshServer.address().port);
 await p.locator("article").filter({has:p.getByRole("heading",{name:"Specimen 1",exact:true})}).getByRole("button",{name:"Save",exact:true}).click();
 await p.locator("article").filter({has:p.getByRole("heading",{name:"Specimen 2",exact:true})}).getByRole("button",{name:"Save",exact:true}).click();
 liveExport=renderStandalone({...collection,records:[{label:"New specimen",group:"Trees"},...collection.records.filter(r=>r.label!=="Specimen 1")]}).html;
 await p.reload();await p.getByRole("button",{name:"Saved",exact:true}).click();
 assert.deepEqual(await p.locator("article h3").allTextContents(),["Specimen 2"]);
 await p.getByRole("button",{name:"Browse",exact:true}).click();
 assert(await p.getByRole("heading",{name:"New specimen",exact:true}).isVisible());
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
}finally{await refreshBrowser.close();await new Promise(r=>refreshServer.close(r));}
console.log("PASS: saved collection records survive reordering and deleted source records do not reappear");

// Capture a caller-owned client-rendered test page after its trusted fixture
// script populated the DOM. The reconstruction never executes that script.
const dynamicTestBrowser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined});
try{
 const p=await dynamicTestBrowser.newPage();
 const fixture='<title>Rendered reading guide</title><main id="root"></main><script>document.querySelector("#root").innerHTML="<h1>Reading guide</h1><section><h2>Chapter one</h2><article><h3>Oak</h3></article><article><h3>Elm</h3></article></section>"</script>';
 await p.setContent(fixture);assert(await p.getByRole("heading",{name:"Oak"}).isVisible());
 const {captureRenderedSnapshot}=await import("../lib/reconstruction/capture.mjs");
 const plain=await observeHtml(fixture,"https://snapshot.example/guide");assert.equal(plain.headings.length,0);
 const captured=await captureRenderedSnapshot("https://snapshot.example/guide",await p.content());
 assert.equal(captured.coverage.mode,"provided-rendered-snapshot");assert.equal(captured.coverage.sourceInteractionsObserved,false);assert(captured.records.some(r=>r.label==="Oak"));
 const report=await verifyStandalone(renderStandalone(captured));assert.equal(report.status,"local-checks-passed",JSON.stringify(report));
}finally{await dynamicTestBrowser.close();}
console.log("PASS: caller-provided rendered DOM recovers headings missing from static source, with local-only checks");

const converterCapture=await observeHtml('<title>Unit converter</title><main><h1>Unit converter</h1><h2>Celsius to Fahrenheit</h2><h2>Kilometres to Miles</h2><h2>Kilograms to Pounds</h2><button>Convert</button></main>',"https://tools.example/convert");
const converterResult=renderStandalone(converterCapture);
const converterReport=await verifyStandalone(converterResult);
assert.equal(converterReport.status,"local-checks-passed",JSON.stringify(converterReport));
assert.equal(converterReport.checks.filter(c=>c.name.startsWith("Standard ")&&c.passed).length,3);
assert.equal(converterReport.checks.filter(c=>c.name.startsWith("Reverse ")&&c.passed).length,3);
console.log("PASS: composable temperature, distance and mass converters, reverse calculations and empty-input checks");

const comparisonSource=await observeHtml('<title>Reference typography</title><style>body{font-size:17px}h1{font-size:80px}@media(max-width:600px){h1{font-size:18px}}</style><main><h1>Reference</h1><h2>Section one</h2></main>',"https://type.example/");
const comparisonResult=await verifyStandalone(renderStandalone(comparisonSource));
assert.equal(comparisonResult.status,"local-checks-passed",JSON.stringify(comparisonResult));
assert.equal(comparisonResult.visualAudit.find(x=>x.label==="Desktop heading").source,80);
assert.equal(comparisonResult.visualAudit.find(x=>x.label==="Desktop heading").output,64);
assert.equal(comparisonResult.visualAudit.find(x=>x.label==="Desktop heading").status,"different");
assert.equal(comparisonResult.visualAudit.find(x=>x.label==="Desktop body").status,"within-2px");
assert.equal(comparisonResult.visualAudit.find(x=>x.label==="Mobile heading").source,18);
assert.equal(comparisonResult.visualAudit.find(x=>x.label==="Mobile heading").output,24);
console.log("PASS: measured source-vs-export typography, including an explicit mismatch");
const paletteSource=await observeHtml('<title>Palette reference</title><style>html{background:#f3f5f7}header{background:#263849;color:#fff;height:60px}article{background:#192c3e;color:#192c3e}button{background:#aadbee;color:#123456}</style><header>Nav</header><main><h1>Palette reference</h1><article><h2>Alpha</h2><button>Open item</button></article><article><h2>Beta</h2></article></main>',"https://palette.example/");
const paletteResult=renderStandalone(paletteSource);
const paletteChecks=await verifyStandalone(paletteResult);
assert.equal(paletteChecks.status,"local-checks-passed",JSON.stringify(paletteChecks));
for(const label of ["Page background","Card surface","Navigation surface"])assert.equal(paletteChecks.paletteAudit.find(x=>x.label===label).status,"match",JSON.stringify(paletteChecks.paletteAudit));
assert.equal(paletteChecks.paletteAudit.find(x=>x.label==="Card text").status,"different");
const gradientSource=await observeHtml('<title>Gradient</title><style>body,article,button{background:#123456 linear-gradient(red,blue)}</style><main><h1>Gradient</h1><article><h2>Example</h2><button>Open</button></article></main>',"https://gradient.example/");
assert.equal(gradientSource.colors.background,"");assert.equal(gradientSource.colors.accent,"");assert.equal(gradientSource.colors.surface,"");
console.log("PASS: measured palette tokens from root, navigation and card, accessible contrast adjustment and gradient exclusion");


const microdata=await observeHtml('<title>Quotation directory</title><main><h1>Quotation directory</h1><div itemscope itemtype="http://schema.org/Quotation"><span itemprop="text">Owned mock quoted body must not be copied</span><small itemprop="author">Test Author A</small></div><div itemscope itemtype="https://schema.org/Quotation"><span itemprop="text">Another mock quoted body</span><small itemprop="author">Test Author B</small></div><div itemscope itemtype="https://schema.org/Quotation"><small itemprop="author" hidden>Hidden author</small></div><div class="quote"><span class="text">Third mock quoted body</span><small class="author">Test Author C</small></div><div class="quote"><span class="text">Fourth mock quoted body</span><small class="author" hidden>Hidden class author</small></div><div class="quote"><small class="author">Unsubstantiated class author</small></div></main>',"https://fixture.example/quotes");
assert.deepEqual(microdata.records,[{label:"Test Author A",group:"Quoted authors"},{label:"Test Author B",group:"Quoted authors"},{label:"Test Author C",group:"Quoted authors"}]);
assert(!JSON.stringify(microdata).includes("mock quoted body"));
const microdataResult=renderStandalone(microdata);
assert.equal(microdataResult.spec.profile,"content");
assert(!microdataResult.html.includes("mock quoted body"));
assert.equal((await verifyStandalone(microdataResult)).status,"local-checks-passed");
console.log("PASS: semantic and ordinary quotation-card author labels without quoted bodies or hidden content");

const checklistFixture='<title>Outdoor preparation checklist</title><main><h1>Outdoor preparation checklist</h1><fieldset><legend>Checklist</legend><label><input type="checkbox" checked value="PRIVATE_PRESET">Pack notebook</label><label for="water">Fill water bottle</label><input type="checkbox" id="water"><label><input type="checkbox" disabled>Disabled step</label><label hidden><input type="checkbox">Hidden step</label><label><input type="checkbox">Accept terms</label><label><input type="checkbox">Contact email@example.com</label></fieldset><script>document.body.innerText="INJECTED"</script></main>';
const checklistEvidence=await observeHtml(checklistFixture,"https://guide.example/preparation");
assert.deepEqual(checklistEvidence.checklist,["Pack notebook","Fill water bottle"]);
assert(!JSON.stringify(checklistEvidence).includes("PRIVATE_PRESET"));
const checklistResult=renderStandalone(checklistEvidence);
const checklistReport=await verifyStandalone(checklistResult);
assert.equal(checklistReport.status,"local-checks-passed",JSON.stringify(checklistReport));
assert(checklistReport.checks.find(x=>x.name==="Checklist progress calculation")?.passed);
const unsuitable=await observeHtml('<title>Account checklist</title><h1>Account checklist</h1><label><input type="checkbox">Change details</label><label><input type="checkbox">Confirm</label>',"https://guide.example/account");
assert.deepEqual(unsuitable.checklist,[]);
const generic=await observeHtml('<title>Options</title><h1>Options</h1><label><input type="checkbox">One</label><label><input type="checkbox">Two</label>',"https://guide.example/options");
assert.deepEqual(generic.checklist,[]);
const unrelatedForm=await observeHtml('<title>Checklist</title><h1>Checklist</h1><form action="/checkout"><label><input type="checkbox">One</label><label><input type="checkbox">Two</label><input type="text"></form>',"https://guide.example/form");
assert.deepEqual(unrelatedForm.checklist,[]);
const checklistDir=await mkdtemp(join(tmpdir(),"recon-checklist-"));
const checklistFile=join(checklistDir,"local checklist.html");
await writeFile(checklistFile,checklistResult.html);
const checklistBrowser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined});
try{
 const ctx=await checklistBrowser.newContext({offline:true,viewport:{width:390,height:844}});
 const p=await ctx.newPage();await p.goto(pathToFileURL(checklistFile).href);
 await p.getByRole("checkbox",{name:"Fill water bottle"}).check();
 await p.reload();
 assert(await p.getByRole("checkbox",{name:"Fill water bottle"}).isChecked());
 // Reordered export at the same location must retain only matching labels.
 const revised=renderStandalone({...checklistEvidence,checklist:["Bring water filter","Pack notebook","Fill water bottle"]});
 await writeFile(checklistFile,revised.html);await p.reload();
 assert(await p.getByRole("checkbox",{name:"Fill water bottle"}).isChecked());
 assert(!(await p.getByRole("checkbox",{name:"Bring water filter"}).isChecked()));
 await p.getByRole("button",{name:"Reset checklist"}).click();await p.reload();
 assert.equal(await p.getByLabel("Checklist progress").textContent(),"0 of 3 completed");
}finally{await checklistBrowser.close();await rm(checklistDir,{recursive:true,force:true});}
console.log("PASS: explicit visible checklist evidence, no imported source state, progress, reset, offline persistence and reordering; account and unrelated controls excluded");

const mixed=await observeHtml('<title>Field preparation checklist</title><main><h1>Field preparation checklist</h1><fieldset><legend>Checklist</legend><label><input type="checkbox">Pack notebook</label><label><input type="checkbox">Fill water bottle</label></fieldset><h2>Distance converter</h2><h3>Kilometres to miles</h3><button>Convert</button><h2>FAQ</h2></main>',"https://fixture.example/mixed");
const mixedDefault=renderStandalone(mixed);
assert.deepEqual(mixedDefault.spec.workflowOrder,["checklist","collection","conversion","help"]);
const modelPlan=await planReconstruction(mixed,{env:{RECON_MODEL_ENABLED:"1",RECON_MODEL_BASE_URL:"https://mock.example/v1",RECON_MODEL_NAME:"mock"},budget:createModelBudget(),fetchImpl:async()=>Response.json({choices:[{message:{content:JSON.stringify({profile:"content",layout:"list",evidenceIndices:[0],workflowOrder:["conversion","help","collection","checklist"]})}}]})});
assert.equal(modelPlan.planning.mode,"model-assisted");
const mixedResult=renderStandalone(mixed,modelPlan);
assert.deepEqual(mixedResult.spec.workflowOrder,["conversion","help","collection","checklist"]);
const mixedReport=await verifyStandalone(mixedResult);
assert.equal(mixedReport.status,"local-checks-passed",JSON.stringify(mixedReport));
assert(mixedReport.checks.find(x=>x.name==="Planned workflow order rendered")?.passed);
assert(mixedReport.checks.find(x=>x.name==="Checklist progress calculation")?.passed);
assert(mixedReport.checks.find(x=>x.name==="Standard distance conversion")?.passed);
assert(mixedReport.checks.find(x=>x.name==="Expandable demo help")?.passed);
console.log("PASS: mock model actually changes order of evidence-supported workflows; all composed interactions still work");

const taskEvidence=await observeHtml('<title>Weekly todos</title><main><h1>Todos</h1><input placeholder="New task" value="PRIVATE_VALUE"><input type="password" placeholder="New task" value="PRIVATE_PASSWORD"><ul></ul><script>document.title="Changed"</script></main>',"https://fixture.example/todos");
assert.equal(taskEvidence.taskEntry,true);assert(!JSON.stringify(taskEvidence).includes("PRIVATE_VALUE"));assert(!JSON.stringify(taskEvidence).includes("PRIVATE_PASSWORD"));
const taskResult=renderStandalone(taskEvidence);
assert.equal(taskResult.spec.profile,"workspace");assert.equal(taskResult.spec.extensions.taskList,true);
const taskReport=await verifyStandalone(taskResult);
assert.equal(taskReport.status,"local-checks-passed",JSON.stringify(taskReport));
assert(taskReport.checks.find(x=>x.name==="Active task filter")?.passed);
assert(taskReport.checks.find(x=>x.name==="Clear completed local tasks")?.passed);
const taskDir=await mkdtemp(join(tmpdir(),"recon-task-list-")),taskFile=join(taskDir,"Task list.html");
await writeFile(taskFile,taskResult.html);
const taskBrowser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined});
try{
 const ctx=await taskBrowser.newContext({offline:true,viewport:{width:390,height:844}});
 const p=await ctx.newPage();await p.goto(pathToFileURL(taskFile).href);
 assert.equal(await p.locator("article").count(),0);
 await p.getByLabel("New task").fill("Read chapter");await p.getByRole("button",{name:"Add task"}).click();
 await p.getByRole("checkbox",{name:"Complete task: Read chapter"}).check();await p.reload();
 assert(await p.getByRole("checkbox",{name:"Complete task: Read chapter"}).isChecked());
 await p.getByRole("button",{name:"Clear completed"}).click();await p.reload();assert.equal(await p.locator("article").count(),0);
}finally{await taskBrowser.close();await rm(taskDir,{recursive:true,force:true});}
console.log("PASS: visible task-entry recognition, local empty list, completion filters, bulk actions, and offline state");

// Responsive geometry is measured from actual source rectangles, including flex.
const gridSource=await observeHtml('<title>Field guide</title><style>main{width:100%}.items{display:flex;flex-wrap:wrap;gap:8px}.items article{width:calc((100% - 16px)/3)}@media(max-width:600px){.items article{width:calc((100% - 8px)/2)}}</style><main><h1>Field guide</h1><div class="items">'+["Alpha","Beta","Gamma","Delta","Epsilon","Zeta"].map(x=>'<article><h2>'+x+'</h2></article>').join("")+'</div></main>',"https://guide.example/");
assert.deepEqual(gridSource.collectionGeometry,{desktop:{columns:3,items:6},mobile:{columns:2,items:6}});
const gridPlan=await planReconstruction(gridSource,{env:{}});
const gridResult=await verifyStandalone(renderStandalone(gridSource,gridPlan));
assert.equal(gridResult.status,"local-checks-passed",JSON.stringify(gridResult));
assert.deepEqual(gridResult.collectionAudit,[{label:"Desktop collection",source:3,output:3,status:"match"},{label:"Mobile collection",source:2,output:2,status:"match"}]);
const forcedList=await verifyStandalone(renderStandalone(gridSource,{profile:"content",layout:"list"}));
assert(forcedList.collectionAudit.every(x=>x.status==="different"&&x.output===1));
const sortedTasks=await verifyStandalone(renderStandalone({url:"https://tasks.example/",title:"Todos",headings:["Tasks"],controls:["Sort"],taskEntry:true}));
assert.equal(sortedTasks.status,"local-checks-passed",JSON.stringify(sortedTasks));
console.log("PASS: measured flex collection adapts at desktop/mobile, explicit layout mismatch, empty task list sorting");

const tabMarkup='<title>Public tabs example</title><main><h1>Field guide</h1><div role="tablist" aria-label="Guide"><button role="tab" aria-controls="p1">Overview</button><button role="tab" aria-controls="p2">Examples</button><button role="tab" aria-controls="p3">Glossary</button></div><section role="tabpanel" id="p1">SOURCE_PANEL_BODY</section><section role="tabpanel" id="p2" hidden>HIDDEN_BODY</section><section role="tabpanel" id="p3" hidden>HIDDEN_BODY_2</section><form><input type="password" value="PRIVATE_PASSWORD"><input type="file"><input type="text" value="PRIVATE_VALUE"></form><canvas width="40" height="40"></canvas><div contenteditable="true">LOCAL_EDITOR</div></main>';
const tabEvidence=await observeHtml(tabMarkup,"https://tabs.example/");
assert.deepEqual(tabEvidence.tabs,["Overview","Examples","Glossary"]);
const tabExport=renderStandalone(tabEvidence);
assert.deepEqual(tabExport.spec.workflowOrder,["tabs","collection"]);
assert.deepEqual(tabExport.spec.interfaceLimits.map(x=>x.id),["credentialFields","fileInputs","remoteForms","customCanvas","editableRegions"]);
for(const forbidden of ["SOURCE_PANEL_BODY","HIDDEN_BODY","PRIVATE_PASSWORD","PRIVATE_VALUE","LOCAL_EDITOR"])assert(!tabExport.html.includes(forbidden));
const tabReport=await verifyStandalone(tabExport);assert.equal(tabReport.status,"local-checks-passed",JSON.stringify(tabReport));
const invalidTabs=await observeHtml(tabMarkup.replace("Examples</button>","Account</button>"),"https://tabs.example/");
assert.deepEqual(invalidTabs.tabs,[]);assert.equal(invalidTabs.interfaceLimits.unmappedTabGroups,1);
console.log("PASS: source ARIA tab recognition, accessible click and keyboard switching, sensitive groups excluded, missing source behaviors explicitly reported");

const verticalMarkup='<title>Vertical tabs</title><style>[role=tablist]{display:flex;flex-direction:column;width:110px}</style><main><h1>Vertical tabs</h1><div role="tablist" aria-orientation="vertical">'+["Start","Unavailable","Finish"].map((label,i)=>'<button id="PRIVATE_TAB_'+i+'" role="tab" aria-controls="PRIVATE_PANEL_'+i+'" aria-selected="'+(i===0)+'" '+(i===1?'disabled':'')+'>'+label+'</button>').join("")+'</div>'+[0,1,2].map(i=>'<section role="tabpanel" id="PRIVATE_PANEL_'+i+'" aria-labelledby="PRIVATE_TAB_'+i+'"><h3>PRIVATE_BODY_'+i+'</h3><button>PRIVATE_ACTION_'+i+'</button></section>').join("")+'</main>';
const verticalEvidence=await observeHtml(verticalMarkup,"https://fixture.invalid/tabs");
assert.deepEqual(verticalEvidence.tabs,["Start","Unavailable","Finish"]);assert.equal(verticalEvidence.tabOrientation,"vertical");assert.deepEqual(verticalEvidence.disabledTabIndices,[1]);assert.equal(verticalEvidence.tabWidth,110);
assert(!JSON.stringify(verticalEvidence).includes("PRIVATE_"));
const verticalResult=renderStandalone(verticalEvidence);assert.deepEqual(verticalResult.spec.workflowOrder,["tabs"]);assert(!verticalResult.html.includes("PRIVATE_"));
const verticalReport=await verifyStandalone(verticalResult);assert.equal(verticalReport.status,"local-checks-passed",JSON.stringify(verticalReport));assert(verticalReport.checks.some(c=>c.name==="Disabled tabs cannot be activated"&&c.passed));assert(verticalReport.checks.some(c=>c.name==="Vertical keyboard moves to the next enabled tab"&&c.passed));
for(const malformed of [
 verticalMarkup.replace('aria-orientation="vertical"','aria-orientation="diagonal"'),
 verticalMarkup.replace('aria-labelledby="PRIVATE_TAB_1"','aria-labelledby="wrong"'),
 verticalMarkup.replace('id="PRIVATE_TAB_2"','id="PRIVATE_TAB_1"'),
 verticalMarkup.replace('>Unavailable</button>','>Account</button>'),
 verticalMarkup.replace('disabled>Unavailable','hidden disabled>Unavailable'),
 verticalMarkup.replace('<h3>PRIVATE_BODY_1</h3>','<form><input aria-label="PRIVATE_INPUT"></form>'),
 verticalMarkup.replace('Vertical tabs</title>','Project directory</title>')
]){
 const bad=await observeHtml(malformed,"https://fixture.invalid/tabs");assert.deepEqual(bad.tabs,[]);assert.equal(bad.interfaceLimits.unmappedTabGroups,1);
}
console.log("PASS: vertical tabs, explicit disabled state, bounded width and keyboard skipping; malformed or sensitive groups remain unmapped, panel data excluded");

const rangeMarkup='<title>Range</title><main><h1>Range</h1><label for="PRIVATE_RANGE_ID">Example range</label><input id="PRIVATE_RANGE_ID" name="PRIVATE_RANGE_FIELD" type="range" min="0" max="5" step="0.5" value="4.5" style="width:100%"></main>';
const rangeEvidence=await observeHtml(rangeMarkup,"https://fixture.invalid/range");
assert.equal(rangeEvidence.nativeRange.label,"Example range");assert.equal(rangeEvidence.nativeRange.step,.5);
assert(!JSON.stringify(rangeEvidence.nativeRange).includes("4.5"));assert(!JSON.stringify(rangeEvidence).includes("PRIVATE_RANGE"));
const rangeResult=renderStandalone(rangeEvidence);assert.deepEqual(rangeResult.spec.workflowOrder,["native-range"]);assert(!rangeResult.html.includes("PRIVATE_RANGE"));
const rangeReport=await verifyStandalone(rangeResult);assert.equal(rangeReport.status,"local-checks-passed",JSON.stringify(rangeReport));assert(rangeReport.checks.some(c=>c.name==="Native range keyboard respects step"&&c.passed));
for(const bad of [
 rangeMarkup.replace('type="range"','type="range" disabled'),
 rangeMarkup.replace('type="range"','type="range" aria-label="Other"'),
 rangeMarkup.replace('type="range"','type="range" hidden'),
 rangeMarkup.replace('step="0.5"','step="any"'),
 rangeMarkup.replace('Example range','Salary'),
 rangeMarkup.replace('Example range','Example range <output>4.5</output>'),
 rangeMarkup.replace('<label','<fieldset disabled><label').replace('</main>','</fieldset></main>'),
 rangeMarkup.replace('<label','<form><label').replace('</main>','</form></main>'),
 rangeMarkup.replace('</main>','<input type="number"></main>'),
 rangeMarkup.replace('<title>Range','<title>Settings'),
]){
 const rejected=await observeHtml(bad,"https://fixture.invalid/range");assert.equal(rejected.nativeRange,undefined);assert.equal(renderStandalone(rejected).spec.extensions.nativeRange,undefined);
}
console.log("PASS: standalone native range captures structural min/max/step, rejects source state/IDs and sensitive, hidden, form-linked or malformed controls");

const selectMarkup='<title>Select</title><main><h1>Select</h1><label for="PRIVATE_SELECT_ID">Example select</label><select id="PRIVATE_SELECT_ID" name="PRIVATE_FIELD" style="width:100%;height:38px"><option value="PRIVATE_VALUE_A">PRIVATE_TEXT_A</option><option disabled value="PRIVATE_VALUE_B">PRIVATE_TEXT_B</option><option value="PRIVATE_VALUE_C" selected>PRIVATE_TEXT_C</option><option value="PRIVATE_VALUE_D">PRIVATE_TEXT_D</option></select></main>';
const selectEvidence=await observeHtml(selectMarkup,"https://fixture.invalid/select");
assert.deepEqual(selectEvidence.nativeSelect,{label:"Example select",count:4,disabled:[1],width:1424,height:38});assert(!JSON.stringify(selectEvidence).includes("PRIVATE_"));
const selectResult=renderStandalone(selectEvidence);assert.deepEqual(selectResult.spec.workflowOrder,["native-select"]);assert(!JSON.stringify(selectResult).includes("PRIVATE_"));
const selectReport=await verifyStandalone(selectResult);assert.equal(selectReport.status,"local-checks-passed",JSON.stringify(selectReport));assert(selectReport.checks.some(c=>c.name==="Native select keyboard skips disabled choices"&&c.passed));
for(const bad of [
 selectMarkup.replace('<select','<select disabled'),selectMarkup.replace('<select','<select multiple'),selectMarkup.replace('<select','<select size="3"'),
 selectMarkup.replace('<select','<select aria-label="Other select"'),selectMarkup.replace('<select','<select aria-labelledby="PRIVATE_SELECT_ID"'),
 selectMarkup.replace('<select','<select hidden'),selectMarkup.replace('Example select','Account select'),
 selectMarkup.replace('<option disabled','<option hidden disabled'),selectMarkup.replace('<option disabled','<option style="display:none" disabled'),
 selectMarkup.replace('<label','<fieldset disabled><label').replace('</main>','</fieldset></main>'),
 selectMarkup.replace('<label','<form><label').replace('</main>','</form></main>'),
 selectMarkup.replace('<option value="PRIVATE_VALUE_A">','<optgroup label="PRIVATE_GROUP"><option value="PRIVATE_VALUE_A">').replace('</select>','</optgroup></select>'),
 selectMarkup.replace('</main>','<input type="radio"></main>'),selectMarkup.replace('<title>Select','<title>Settings')
]){
 const rejected=await observeHtml(bad,"https://fixture.invalid/select");assert.equal(rejected.nativeSelect,undefined);
 assert.equal(renderStandalone(rejected).spec.extensions.nativeSelect,undefined);assert(!JSON.stringify(rejected).includes("PRIVATE_TEXT_"));
}
console.log("PASS: native standalone selection retains count/disabled controls and keyboard behavior; no original option labels, values, state or identifiers, unsafe widgets remain unsupported");

const productMarkup='<title>Independent product catalog</title><main><h1>Products</h1>'+["Paper","Objects"].map((group,g)=>'<section><h2>'+group+'</h2>'+Array.from({length:4},(_,i)=>'<article><h3>'+group+' item '+(i+1)+'</h3><p>SECRET_PRICE_'+g+i+'</p><button>Add to basket</button></article>').join("")+'</section>').join("")+'<article><h3>Unrelated guide</h3><button>Read more</button></article></main>';
const productEvidence=await observeHtml(productMarkup,"https://shop.example/");
assert.equal(productEvidence.productRecords.length,8);assert(!productEvidence.productRecords.some(r=>r.label==="Unrelated guide"));
const productResult=renderStandalone(productEvidence);
assert(productResult.spec.extensions.paginated);assert(productResult.spec.extensions.detailView);assert(!productResult.html.includes("SECRET_PRICE"));
const productReport=await verifyStandalone(productResult);assert.equal(productReport.status,"local-checks-passed",JSON.stringify(productReport));
const productDir=await mkdtemp(join(tmpdir(),"recon-product-")),productFile=join(productDir,"Catalog.html");
await writeFile(productFile,productResult.html);
const productBrowser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined});
try{
 const ctx=await productBrowser.newContext({offline:true,viewport:{width:390,height:844}});
 const p=await ctx.newPage();await p.goto(pathToFileURL(productFile).href);
 await p.getByRole("button",{name:"Objects",exact:true}).click();
 assert.equal(await p.locator("article h3").count(),4);assert((await p.locator("article h3").allTextContents()).every(x=>x.startsWith("Objects")));
 const title="Objects item 1",price=productResult.spec.content.records.find(r=>r.label===title).demoPrice;
 await p.locator("article").filter({has:p.getByRole("heading",{name:title,exact:true})}).getByRole("button",{name:"Open details"}).click();
 await p.getByRole("button",{name:"Add to cart"}).click();await p.getByRole("button",{name:"Add to cart"}).click();
 await p.reload();await p.getByRole("button",{name:"Cart (2)",exact:true}).click();
 assert(await p.getByRole("heading",{name:title,exact:true}).isVisible());assert(await p.getByText("Cart subtotal · $"+price*2).isVisible());
 // A later capture may remove a product. Do not retain orphaned cart counts.
 const changed=renderStandalone({...productEvidence,productRecords:productEvidence.productRecords.filter(r=>r.label!==title).reverse()});
 await writeFile(productFile,changed.html);await p.reload();
 assert(await p.getByRole("button",{name:"Cart (0)",exact:true}).isVisible());
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
}finally{await productBrowser.close();await rm(productDir,{recursive:true,force:true});}
console.log("PASS: evidence-grounded product labels, synthetic prices, category filters, local detail/cart, quantity and changed-catalog persistence");

const calcSource=await observeHtml('<title>Basic Calculator</title><main><div>'+["C","Del",...Array.from({length:10},(_,i)=>String(i)),".","+","-","×","÷","="].map(k=>'<button>'+k+'</button>').join("")+'</div><script>throw Error("SOURCE_SCRIPT")</script></main>',"https://calc.example/");
const calcResult=renderStandalone(calcSource);
assert.deepEqual(calcResult.spec.workflowOrder,["calculator"]);
assert(!calcResult.html.includes("SOURCE_SCRIPT"));
const calcReport=await verifyStandalone(calcResult);assert.equal(calcReport.status,"local-checks-passed",JSON.stringify(calcReport));
const calcBrowser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined});
try{
 const p=await calcBrowser.newPage({viewport:{width:390,height:844}});
 await p.setContent(calcResult.html);assert.equal(await p.getByLabel("Search").count(),0);assert.equal(await p.locator("article").count(),0);
 const calc=p.getByRole("region",{name:"Basic calculator"});
 for(const key of ["9","9","Delete","Multiply","3","Equals"])await calc.getByRole("button",{name:key,exact:true}).click();
 assert.equal(await calc.getByLabel("Calculator display").textContent(),"27");
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
}finally{await calcBrowser.close();}
console.log("PASS: evidence-grounded calculator works without irrelevant collection, mouse and keyboard, safe arithmetic and error recovery");

const disclosureSource=await observeHtml('<title>Frequently asked questions</title><main><h1>Frequently asked questions</h1><details open><summary>How to start?</summary><p>PRIVATE_ANSWER_MARKER</p></details><button aria-expanded="false" aria-controls="panel">How to stop?</button><div id="panel" hidden>UNOBSERVED_ANSWER_MARKER</div><button aria-expanded="false" aria-controls="missing">Missing panel</button><details><summary>Account</summary><form><input></form></details></main>',"https://guide.example/faq");
assert.deepEqual(disclosureSource.disclosures,["How to start?","How to stop?"]);
const disclosureResult=renderStandalone(disclosureSource);
assert(!disclosureResult.html.includes("PRIVATE_ANSWER_MARKER")&&!disclosureResult.html.includes("UNOBSERVED_ANSWER_MARKER"));
const disclosureReport=await verifyStandalone(disclosureResult);assert.equal(disclosureReport.status,"local-checks-passed",JSON.stringify(disclosureReport));
assert(disclosureReport.checks.some(c=>c.name==="Disclosure collapse preserves other open topic"&&c.passed));
console.log("PASS: native and ARIA FAQ labels, model-free accessible independent disclosure state; no source answers or initial expanded state imported");
const genericDisclosure=await observeHtml('<title>Accordion</title><main><h1>Accordion</h1><details open><summary>Topic A</summary><h3>PRIVATE_OPEN_BODY</h3></details><button aria-expanded="false" aria-controls="b">Topic B</button><section id="b"><h3>PRIVATE_CLOSED_BODY</h3></section><button aria-expanded="true" aria-controls="unsafe">Topic C</button><section id="unsafe"><form><input aria-label="PRIVATE_FIELD"></form><h3>PRIVATE_FORM_BODY</h3></section><details name="exclusive" open><summary>Exclusive item</summary><h3>PRIVATE_EXCLUSIVE_BODY</h3></details></main>',"https://fixture.invalid/accordion");
assert.deepEqual(genericDisclosure.disclosures,["Topic A","Topic B"]);
assert.equal(genericDisclosure.interfaceLimits.unmappedDisclosures,2);
assert(!JSON.stringify(genericDisclosure).includes("PRIVATE_"));
const genericDisclosureResult=renderStandalone(genericDisclosure);
assert(!genericDisclosureResult.html.includes("PRIVATE_"));
assert.deepEqual(genericDisclosureResult.spec.workflowOrder,["help"]);
const genericReport=await verifyStandalone(genericDisclosureResult);
assert.equal(genericReport.status,"local-checks-passed",JSON.stringify(genericReport));
console.log("PASS: standalone disclosure intent, safe local topics, no generic collection, form and native exclusive groups remain unmapped; open/closed bodies do not leak");


// Native exclusive groups require complete evidence. A hidden or unsafe
// member must never silently turn its peers into independent controls.
const groupMarkup='<title>Accordion</title><main><h1>Accordion</h1><details name="PRIVATE_GROUP_ID" open><summary>First topic</summary><p>PRIVATE_GROUP_BODY</p></details><details name="PRIVATE_GROUP_ID"><summary>Second topic</summary><p>PRIVATE_GROUP_BODY_TWO</p></details></main>';
const exclusiveEvidence=await observeHtml(groupMarkup,"https://fixture.invalid/group");
assert.equal(exclusiveEvidence.disclosureExclusive,true);
assert.deepEqual(exclusiveEvidence.disclosures,["First topic","Second topic"]);
assert(!JSON.stringify(exclusiveEvidence).includes("PRIVATE_"));
const exclusiveResult=renderStandalone(exclusiveEvidence);
assert.equal(exclusiveResult.spec.extensions.disclosureExclusive,true);
assert(!exclusiveResult.html.includes("PRIVATE_"));
const exclusiveReport=await verifyStandalone(exclusiveResult);
assert.equal(exclusiveReport.status,"local-checks-passed",JSON.stringify(exclusiveReport));
assert(exclusiveReport.checks.some(c=>c.name==="Exclusive keyboard disclosure activation"&&c.passed));
for(const markup of [
 groupMarkup.replace("</main>",'<details hidden name="PRIVATE_GROUP_ID"><summary>Hidden topic</summary></details></main>'),
 groupMarkup.replace("PRIVATE_GROUP_BODY_TWO","<form><input></form>"),
 groupMarkup.replace("Second topic","First topic"),
 groupMarkup.replace("</main>",'<details><summary>Independent topic</summary></details></main>'),
 groupMarkup.replace("</main>",'<details name="another"><summary>Other group</summary></details></main>')
]){
 const partial=await observeHtml(markup,"https://fixture.invalid/group");
 assert.notEqual(partial.disclosureExclusive,true);
 assert.deepEqual(partial.disclosures,[]);
 assert(partial.interfaceLimits.unmappedDisclosures>=1);
 assert(!JSON.stringify(partial).includes("PRIVATE_"));
}
const badBootstrap='<title>Accordion</title><main id="group"><h1>Accordion</h1><button aria-expanded="true" aria-controls="a" data-bs-toggle="collapse" data-bs-target="#a">A</button><div id="a" data-bs-parent="#group">PRIVATE_A</div><button aria-expanded="false" aria-controls="b" data-bs-toggle="collapse" data-bs-target="#wrong">B</button><div id="b" data-bs-parent="#group">PRIVATE_B</div></main>';
const invalidParent=await observeHtml(badBootstrap,"https://fixture.invalid/group");
assert.deepEqual(invalidParent.disclosures,[]);assert.equal(invalidParent.interfaceLimits.unmappedDisclosures,2);assert(!JSON.stringify(invalidParent).includes("PRIVATE_"));
console.log("PASS: exclusive native disclosure group with keyboard/click; partial, mixed, unsafe or malformed group remains unmapped, no private group names or bodies");

// Own a dummy loopback listener and assert no TCP connection at all, not
// merely no successful HTTP request. Source URL is synthetic; no private
// URL is submitted to production capture or used as a network destination.
let attemptedConnections=0,attemptedRequests=0;
const captureProbe=createServer((_req,res)=>{attemptedRequests++;res.writeHead(200).end("probe");});
captureProbe.on("connection",()=>attemptedConnections++);
await new Promise(r=>captureProbe.listen(0,"127.0.0.1",r));
const probe="http://127.0.0.1:"+captureProbe.address().port;
try{
 const hostileMarkup=`<!doctype html><html><head><title>Offline observation</title><link rel="preconnect" href="${probe}"><link rel="dns-prefetch" href="${probe}"><link rel="prefetch" href="${probe}/prefetch"><link rel="prerender" href="${probe}/prerender"><link rel="stylesheet" href="/theme.css"><meta http-equiv="refresh" content="0;url=${probe}/refresh"><style>@import url('${probe}/css');body{font-size:17px;background-image:url('${probe}/background')}</style></head><body><main><h1>Visible sample</h1><img src="${probe}/image" alt="Sample"><iframe src="${probe}/frame"></iframe><object data="${probe}/object"></object><script src="${probe}/script"></script><script>fetch('${probe}/fetch')</script></main></body></html>`;
 const loaded=[];
 const captured=await observeHtml(hostileMarkup,"https://fixture.example/",async(url)=>{loaded.push(url);return `@import url('${probe}/linked-import');h1{font-size:36px}`;});
 assert.deepEqual(loaded,["https://fixture.example/theme.css"]);
 assert.equal(captured.title,"Offline observation");assert(captured.headings.includes("Visible sample"));assert.equal(captured.visual.headingSize,36);
 assert.equal(attemptedConnections,0,"Unexpected browser connection to owned probe");assert.equal(attemptedRequests,0);
 const exported=renderStandalone(captured);assert(!exported.html.includes(probe));
 console.log("PASS: static observation denies speculative hints, refresh, scripts, frames, images and CSS subresources; owned network probe received zero connections, approved CSS still observed");
}finally{await new Promise(r=>{captureProbe.closeAllConnections();captureProbe.close(r);});}

const unsupportedHtml='<title>Public preferences demo</title><main><h1>Settings</h1><label>Category <select><option value="PRIVATE_VALUE_SENTINEL">PRIVATE_OPTION_SENTINEL</option><option selected>PRIVATE_SELECTION_SENTINEL</option></select></label><div role="combobox" aria-expanded="false" aria-controls="closed" style="width:100px;height:30px">PRIVATE_COMBO_SENTINEL<button>PRIVATE_COMBO_BUTTON</button></div><div role="combobox" tabindex="0" style="height:0;width:0"></div><div role="listbox" id="closed" style="height:20px;width:80px"><span>Collapsed option</span></div><div role="listbox" hidden><div role="option">HIDDEN_CHOICE_SENTINEL</div></div><input type="radio" name="choice" value="PRIVATE_RADIO_SENTINEL"><input type="range" min="0" max="100" value="73"><input type="number" value="987654321"><div role="slider" aria-valuenow="PRIVATE_RANGE_SENTINEL" style="width:80px;height:20px"></div><input type="range" hidden></main>';
const unsupportedEvidence=await observeHtml(unsupportedHtml,"https://fixture.invalid/settings");
assert.equal(unsupportedEvidence.interfaceLimits.selectionControls,4);
assert.equal(unsupportedEvidence.interfaceLimits.rangeControls,3);
const unsupportedResult=renderStandalone(unsupportedEvidence);
assert.deepEqual(unsupportedResult.spec.interfaceLimits.map(x=>[x.id,x.count]),[["selectionControls",4],["rangeControls",3]]);
for(const marker of ["PRIVATE_VALUE_SENTINEL","PRIVATE_OPTION_SENTINEL","PRIVATE_SELECTION_SENTINEL","PRIVATE_COMBO_SENTINEL","PRIVATE_COMBO_BUTTON","HIDDEN_CHOICE_SENTINEL","PRIVATE_RADIO_SENTINEL","PRIVATE_RANGE_SENTINEL","987654321"]){
 assert(!JSON.stringify(unsupportedEvidence).includes(marker),marker+" leaked into observed evidence");
 assert(!JSON.stringify(unsupportedResult).includes(marker),marker+" leaked into local export");
}
console.log("PASS: selection and range controls are counted without option labels, values, current state or hidden controls");

// Independent adversarial markup: an unsupported widget may have visible
// geometry when its source CSS or scripts are missing. Never copy its nested
// records, headings, links, images, hidden panels or field content.
const nestedWidgetHtml=`<title>Public guide</title><main><h1>Public guide <span aria-hidden="true">PRIVATE_HIDDEN_INLINE</span></h1>
<section><h2>Public topic</h2><button>View topic</button></section>
<div role="combobox" aria-expanded="false" aria-controls="popup" tabindex="0"><h2>PRIVATE_COMBO_HEADING</h2></div>
<section id="popup"><article><h3>PRIVATE_POPUP_RECORD</h3><a href="/docs/PRIVATE_POPUP_ROUTE">PRIVATE_POPUP_LINK</a><img src="/PRIVATE_POPUP_IMAGE" alt="PRIVATE_POPUP_ALT"></article></section>
<div role="listbox" aria-label="PRIVATE_WIDGET_LABEL" style="display:block"><article><h3>PRIVATE_LIST_RECORD</h3><button>PRIVATE_LIST_BUTTON</button></article></div>
<section aria-hidden="true"><h2>PRIVATE_ARIA_HEADING</h2><a href="/docs/PRIVATE_ARIA_ROUTE">Hidden</a></section>
<div contenteditable="true"><h2>PRIVATE_EDITOR_TEXT</h2></div>
<button aria-expanded="false" aria-controls="closed-panel">Show section</button><section id="closed-panel"><h2>PRIVATE_CLOSED_PANEL</h2></section>
<details><summary>Read more</summary><h2>PRIVATE_DETAILS_BODY</h2></details>
<button>Public action <span role="option">PRIVATE_INLINE_OPTION</span></button>
<h2>Public heading <select><option>PRIVATE_INLINE_SELECT</option></select></h2></main>`;
const nestedEvidence=await observeHtml(nestedWidgetHtml,"https://fixture.invalid/guide");
const nestedResult=renderStandalone(nestedEvidence);
assert(!JSON.stringify(nestedEvidence).includes("PRIVATE_"),"Hidden or unsupported widget content entered evidence");
assert(!JSON.stringify(nestedResult).includes("PRIVATE_"),"Hidden or unsupported widget content entered export");
assert(nestedEvidence.headings.includes("Public guide"));
assert(nestedEvidence.headings.includes("Public heading"));
assert(nestedEvidence.controls.includes("Public action"));
assert(nestedEvidence.controls.includes("Show section"));
assert(nestedEvidence.interfaceLimits.selectionControls>=2);
assert.equal(nestedEvidence.interfaceLimits.unmappedDisclosures,2);
assert(nestedResult.spec.interfaceLimits.some(x=>x.id==="unmappedDisclosures"&&x.count===2));
console.log("PASS: nested unsupported widgets, collapsed panels and aria-hidden content cannot enter generic evidence or exports; unmapped disclosure controls counted");

// Source-first landing regression: a realistic storefront with header/footer CSS
// ahead of page CSS, wide hero, short CTA labels and actual product families.
const landingHtml=`<!doctype html><html><head><title>Northstar Store</title><link rel="stylesheet" href="/header.css"><link rel="stylesheet" href="/footer.css"><link rel="stylesheet" href="/page.css"></head><body><nav><a href="/store">Store</a><a href="/phones">Phones</a><a href="/tablets">Tablets</a><a href="/support">Support</a><a hidden href="/secret">HIDDEN_NAV_SENTINEL</a></nav><main><section><h2>Northstar Phone</h2><p>Designed for everyday use.</p><a href="/phones">Learn more</a><a href="/shop-phone">Shop phone</a><figure aria-label="Device media"></figure></section><section><h2>Northstar Tablet</h2><p>Room for your ideas.</p><a href="/tablets">Learn more</a><a href="/shop-tablet">Buy tablet</a></section></main></body></html>`;
const pageCss='body{margin:0;font-family:Arial,sans-serif}nav{display:flex;justify-content:center;gap:30px;height:50px}main section{height:600px;background:#f4f4f7;text-align:center;padding:40px}h2{font-size:56px;font-weight:600;margin:0}a{display:inline-block;padding:12px}figure{height:200px;background:#ddd}';
const landingCapture=await observeHtml(landingHtml,"https://owned.example/",async url=>url.endsWith("/page.css")?pageCss:"");
assert.equal(landingCapture.stylesheets.observed,3);
assert.deepEqual(landingCapture.landing.navigation,["Store","Phones","Tablets","Support"]);
assert.deepEqual(landingCapture.landing.blocks.map(b=>b.title),["Northstar Phone","Northstar Tablet"]);
assert.equal(landingCapture.landing.blocks[0].fontSize,56);assert.equal(landingCapture.landing.blocks[0].align,"center");
const landingExport=renderStandalone(landingCapture);
assert.equal(landingExport.spec.profile,"commerce");
assert.deepEqual(landingExport.spec.content.records.map(r=>r.label),["Northstar Phone","Northstar Tablet"]);
assert(!landingExport.html.includes("HIDDEN_NAV_SENTINEL"));
const landingReport=await verifyStandalone(landingExport);
assert.equal(landingReport.status,"local-checks-passed");assert(landingReport.checks.find(x=>x.name==="Source landing hierarchy and order")?.passed);
console.log("PASS: source-first storefront, third stylesheet, real navigation and hero labels, source product families, source hierarchy, mobile and cart");

// Original synthetic raster fixture: exercise capture -> trusted re-encode ->
// standalone + editable output. No real website asset or provider is involved.
const imageBrowser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined});
let ownedPng,ownedJpeg;
try{
 const p=await imageBrowser.newPage();
 [ownedPng,ownedJpeg]=await p.evaluate(()=>{const c=document.createElement("canvas");c.width=320;c.height=180;const ctx=c.getContext("2d");ctx.fillStyle="#1559bd";ctx.fillRect(0,0,320,180);ctx.fillStyle="#ffc63e";ctx.fillRect(60,35,200,110);return [c.toDataURL("image/png"),c.toDataURL("image/jpeg")];});
}finally{await imageBrowser.close();}
const originalImage=Buffer.from(ownedPng.split(",")[1],"base64"),originalJpeg=Buffer.from(ownedJpeg.split(",")[1],"base64");
const rasterMarkup=landingHtml.replace('<figure aria-label="Device media"></figure>','<img hidden width="320" height="180" src="/assets/hidden.png"><img width="320" height="180" src="/assets/hero.png" alt="Owned phone mockup">').replace('Buy tablet</a></section>','Buy tablet</a><figure class="tablet-media"></figure></section>');
const rasterCSS=pageCss+' .tablet-media{width:320px;height:180px;background-image:url(./assets/tablet.jpg)}';
const rasterLoader=async url=>url.endsWith("/page.css")?rasterCSS:"";
let requested=[];
const noPermission=await observeHtml(rasterMarkup,"https://owned.example/",rasterLoader);
assert.equal(noPermission.rasterCount,0);assert(!renderStandalone(noPermission).html.includes(ownedPng));
const permissioned=await observeHtml(rasterMarkup,"https://owned.example/",rasterLoader,false,async url=>{
 requested.push(url);return url.endsWith(".jpg")?{bytes:originalJpeg,type:"image/jpeg"}:{bytes:originalImage,type:"image/png"};
});
assert.deepEqual(requested,["https://owned.example/assets/hero.png","https://owned.example/assets/tablet.jpg"]);
assert.equal(permissioned.rasterCount,2);
const renderedImages=renderStandalone(permissioned);
assert.equal(renderedImages.spec.landing.blocks.filter(b=>b.raster).length,2);
assert(renderedImages.projectFiles["data.js"].includes("data:image/png;base64,"));
assert(renderedImages.projectFiles["index.html"].includes("img-src data:"));
assert(!renderedImages.html.includes("https://owned.example/assets/hero.png"));
const permissionReport=await verifyStandalone(renderedImages);
assert.equal(permissionReport.status,"local-checks-passed",JSON.stringify(permissionReport));
assert(permissionReport.checks.find(c=>c.name==="Permissioned hero images decode locally")?.passed);
const rasterBrowser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined});
try{
 const c=await rasterBrowser.newContext({offline:true}),p=await c.newPage();
 await c.route("**/*",r=>{throw Error("Unexpected URL "+r.request().url());});
 await p.setContent(renderedImages.html);
 const pixels=await p.locator(".source-raster").first().evaluate(async img=>{
   await img.decode();const canvas=document.createElement("canvas");canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;
   const ctx=canvas.getContext("2d");ctx.drawImage(img,0,0);return [Array.from(ctx.getImageData(10,10,1,1).data),Array.from(ctx.getImageData(100,80,1,1).data)];
 });
 assert.deepEqual(pixels,[[21,89,189,255],[255,198,62,255]]);
}finally{await rasterBrowser.close();}

const {modelEvidence}=await import("../lib/reconstruction/model.mjs");
assert(!JSON.stringify(modelEvidence(permissioned)).includes("data:image"));
const blockedRaster=await observeHtml(rasterMarkup.replace("/assets/hero.png","https://outside.example/hero.png"),"https://owned.example/",rasterLoader,false,async url=>{
 assert.equal(url,"https://owned.example/assets/tablet.jpg");return {bytes:originalImage,type:"image/jpeg"};
});
assert.equal(blockedRaster.rasterCount,0);assert(!renderStandalone(blockedRaster).html.includes("data:image/png;base64,"));
console.log("PASS: opted-in owned PNG/JPEG hero images, no default fetch, hidden/cross-origin refusal, byte/type validation, offline standalone and editable data, no model asset disclosure");

// Independent authored sites: compare real browser source rectangles against
// the actual export, including asymmetric 3-column widths and sidebar pages
// without shop/learn-more calls to action.
const geometryFixtures=[
 {name:"asymmetric public collection",html:`<!doctype html><title>Field Instruments</title><style>
 body{margin:0;font:16px Arial}nav{height:60px;display:flex;gap:28px;align-items:center;justify-content:center;background:#182c45;color:white}nav a{color:inherit}
 main{display:grid;grid-template-columns:2fr 1fr 1fr;gap:16px;padding:20px 48px}section{background:#eef3f5;box-sizing:border-box;height:260px;padding:24px}section:first-child{grid-column:1/-1;height:240px;background:#ece7d6}h2{font-size:28px;margin:0 0 12px}p{font-size:18px;margin:0}a{color:#205a97}
 @media(max-width:650px){main{display:block;padding:12px}section{height:auto;min-height:160px;margin-bottom:12px}}</style><nav><a href="#overview">Overview</a><a href="#field">Field</a><a href="#lab">Lab</a></nav><main>
 <section id="overview"><h2>Overview</h2><p>Original field instruments designed for observation.</p><a href="#field">Explore</a></section>
 <section id="field"><h2>Field</h2><p>Compact measurement instruments.</p></section>
 <section id="lab"><h2>Lab</h2><p>Bench equipment for calibration.</p></section>
 <section><h2>Notes</h2><p>Practical measurement notes.</p></section></main>`},
 {name:"editorial sidebar",html:`<!doctype html><title>Independent Handbook</title><style>
 body{margin:0;font:16px Georgia;display:grid;grid-template-columns:240px 1fr;gap:32px}nav{height:660px;background:#e9eff5;display:flex;flex-direction:column;gap:18px;padding:24px;box-sizing:border-box}main{padding:16px 64px 16px 0}section{box-sizing:border-box;background:#f6f4ee;padding:24px;height:180px;margin-bottom:18px}h2{font-size:24px;margin:0 0 10px}p{font-size:16px;margin:0}
 @media(max-width:650px){body{display:block}nav{height:auto;flex-direction:row;flex-wrap:wrap}main{padding:12px}}</style><nav><a href="#start">Start</a><a href="#methods">How it works</a><a href="#glossary">Glossary</a></nav><main>
 <section id="start"><h2>Start</h2><p>A short introduction to the field.</p></section><section id="methods"><h2>Methods</h2><p>Observation, measurement and recording.</p></section><section id="glossary"><h2>Glossary</h2><p>Plain language reference terms.</p></section></main>`}
];
const geometryBrowser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined});
try{
 for(const fixture of geometryFixtures){
  const sourcePage=await geometryBrowser.newPage({viewport:{width:1440,height:900}}),outputPage=await geometryBrowser.newPage({viewport:{width:1440,height:900}});
  await sourcePage.setContent(fixture.html);
  const read=async(page,selector)=>page.locator(selector).evaluateAll(nodes=>nodes.map(n=>{const b=n.getBoundingClientRect();return {x:b.x,y:b.y,width:b.width,height:b.height}}));
  const sourceBoxes=await read(sourcePage,"main section");
  const evidence=await observeHtml(fixture.html,"https://owned.example/handbook");
  const generated=renderStandalone(evidence);
  assert(generated.spec.landing?.geometry,fixture.name);
  await outputPage.setContent(generated.html);
  const resultBoxes=await read(outputPage,".source-panel");
  assert.equal(resultBoxes.length,sourceBoxes.length,fixture.name);
  for(const [i,box] of sourceBoxes.entries()){
   assert(Math.abs(resultBoxes[i].x-box.x)<=15,`${fixture.name}: panel ${i} x ${resultBoxes[i].x} vs ${box.x}`);
   assert(Math.abs(resultBoxes[i].width-box.width)<=15,`${fixture.name}: panel ${i} width ${resultBoxes[i].width} vs ${box.width}`);
   assert(Math.abs(resultBoxes[i].y-box.y)<=20,`${fixture.name}: panel ${i} y ${resultBoxes[i].y} vs ${box.y}`);
   assert(Math.abs(resultBoxes[i].height-box.height)<=20,`${fixture.name}: panel ${i} height ${resultBoxes[i].height} vs ${box.height}`);
  }
  await outputPage.getByRole("navigation",{name:"Observed navigation"}).getByRole("button",{name:fixture.name==="editorial sidebar"?"How it works":"Lab",exact:true}).click();
  const expectedTarget=fixture.name==="editorial sidebar"?1:2;
  const scrollTarget=await outputPage.locator("#source-panel-"+expectedTarget).evaluate(n=>({top:n.getBoundingClientRect().top,y:scrollY,max:document.documentElement.scrollHeight-innerHeight}));
  assert(scrollTarget.y>0&&Math.abs(scrollTarget.top)<=2||scrollTarget.y>=scrollTarget.max-2&&scrollTarget.top<900,fixture.name+": explicit anchor navigation");
  if(fixture.name==="asymmetric public collection"){
    assert.deepEqual(generated.spec.landing.blocks[0].actionTargets,[1]);
    await outputPage.locator("#source-panel-0").getByRole("button",{name:"Explore"}).click();
    assert(await outputPage.locator("#source-panel-1").evaluate(n=>n.getBoundingClientRect().top>=-2&&n.getBoundingClientRect().top<innerHeight));
  }
  await outputPage.setViewportSize({width:390,height:844});
  assert(await outputPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),fixture.name);
  assert(await outputPage.locator(".source-panel").evaluateAll(nodes=>nodes.every(n=>n.getBoundingClientRect().width>=innerWidth-2)));
  const report=await verifyStandalone(generated);
  assert.equal(report.status,"local-checks-passed",fixture.name+": "+JSON.stringify(report));
  console.log("PASS: independent "+fixture.name+" surface; desktop x/width within 15px, y/height within 20px, responsive mobile and local workflows");
  await sourcePage.close();await outputPage.close();
 }
}finally{await geometryBrowser.close();}

const flyoutHtml=`<title>Public device guide</title><style>body{margin:0}nav{position:absolute;width:280px;height:800px;display:flex;flex-direction:column}main{padding-top:70px}section{height:260px;background:#eee}h2{margin:0}</style><nav><a href="#overview">Overview</a><a href="#second">Second</a><a href="#third">Third</a></nav><main><section id="overview"><h2>Overview</h2><p>Public introduction.</p><a href="#second">Explore</a></section><section id="second"><h2>Second</h2><p>Second example.</p></section><section id="third"><h2>Third</h2><p>Third example.</p></section></main>`;
const flyoutEvidence=await observeHtml(flyoutHtml,"https://owned.example/guide");
const flyoutResult=renderStandalone(flyoutEvidence);assert.equal(flyoutResult.spec.landing.geometry.sidebar,false);assert.equal(flyoutResult.spec.landing.geometry.nav.uncertain,true);assert(flyoutEvidence.warnings.some(w=>w.includes("overlap")));
const flyoutBrowser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined});
try{const p=await flyoutBrowser.newPage({viewport:{width:1440,height:900}});await p.setContent(flyoutResult.html);const bounds=await p.evaluate(()=>({n:document.querySelector(".source-navigation").getBoundingClientRect().toJSON(),b:document.querySelector(".source-panel").getBoundingClientRect().toJSON()}));assert(bounds.n.bottom<=bounds.b.top&&bounds.n.width>=1438);assert.equal((await verifyStandalone(flyoutResult)).status,"local-checks-passed");}finally{await flyoutBrowser.close();}
console.log("PASS: overlapping source flyout cannot become a fake desktop sidebar over a full-width hero");
const logoHeadingSource=`<title>Device previews</title><style>body{margin:0}nav{height:50px;display:flex}section{height:300px}h2.logo{width:0;height:0;overflow:hidden}</style><nav><a href="#one">One</a><a href="#two">Two</a><a href="#three">Three</a></nav><main><section id="one"><h2 class="logo"><picture><img src="/wordmark.png" alt=""></picture><span hidden>HIDDEN_LOGO_PRIVATE_TEXT</span></h2><p>First public product.</p><a href="#two" aria-label="Learn more, Model One">Learn more</a><a href="#two" aria-label="Buy, Model One">Buy</a></section><section id="two"><h2>Model Two</h2><p>Second public product.</p><a href="#one">Explore</a></section></main>`;
const logoEvidence=await observeHtml(logoHeadingSource,"https://owned.example/");
assert.deepEqual(logoEvidence.landing.blocks.map(b=>b.title),["Model One","Model Two"]);
assert(!renderStandalone(logoEvidence).html.includes("HIDDEN_LOGO_PRIVATE_TEXT"));
assert.equal((await verifyStandalone(renderStandalone(logoEvidence))).status,"local-checks-passed");
console.log("PASS: public image-wordmark heading recovered from matched visible CTA accessible labels; hidden text excluded");

// Native video controls are independently observed on an authored offline
// fixture; never fetch its deliberately invalid source video or subtitles.
const clipEvidence=await observeHtml('<html><head><title>Video player workshop</title></head><body><main><h1>Video player</h1><video controls width="320" height="180" src="https://media.invalid/protected.webm"><track src="https://media.invalid/subtitle.vtt"></video><video controls style="display:none"></video></main></body></html>',"https://video-workshop.example/");
assert.equal(clipEvidence.videoPlayerCount,1);
const clipResult=renderStandalone(clipEvidence);
assert(clipResult.spec.extensions.videoPlayer);
assert(!clipResult.html.includes("media.invalid"));
const clipReport=await verifyStandalone(clipResult);
assert.equal(clipReport.status,"local-checks-passed",JSON.stringify(clipReport));
assert(clipReport.checks.some(c=>c.name==="Actual offline silent video playback"&&c.passed));
assert(clipReport.checks.some(c=>c.name==="Video seek and pause"&&c.passed));
console.log("PASS: independent video capture, real silent sample playback, seek, playback rate, captions, queue and search/save");

const documentSource='<title>Document editor</title><main><h1>Document editor</h1><button>New page</button><button>Add block</button><div contenteditable="true" aria-label="Edit body">PRIVATE_DOCUMENT_SENTINEL<h2>PRIVATE_BLOCK_HEADING</h2></div><div hidden contenteditable="true">PRIVATE_HIDDEN</div></main>';
const docEvidence=await observeHtml(documentSource,"https://documents.example/");
assert.equal(docEvidence.documentEditorCount,1);
assert(!JSON.stringify(docEvidence).includes("PRIVATE_DOCUMENT_SENTINEL"));
assert(!JSON.stringify(docEvidence).includes("PRIVATE_BLOCK_HEADING"));
const hiddenDoc=await observeHtml('<title>Document editor</title><main><h1>Document editor</h1><button>New page</button><button>Add block</button><form><div contenteditable="true">PRIVATE_FORM_EDITOR</div></form><div hidden contenteditable="true">PRIVATE_HIDDEN</div></main>',"https://documents.example/hidden");
assert.equal(hiddenDoc.documentEditorCount,0);assert(!renderStandalone(hiddenDoc).spec.extensions.documents);
const docResult=renderStandalone(docEvidence);
assert.deepEqual(docResult.spec.workflowOrder,["documents"]);
assert(!docResult.html.includes("PRIVATE_DOCUMENT_SENTINEL"));assert(!JSON.stringify(docResult.projectFiles).includes("PRIVATE_BLOCK_HEADING"));
const docReport=await verifyStandalone(docResult);
assert.equal(docReport.status,"local-checks-passed",JSON.stringify(docReport));
assert(docReport.checks.some(c=>c.name==="Document reload retains selected page, order and completion"&&c.passed));
console.log("PASS: independent document capture, nested pages, block edits/reorder/checklist, reload, deletion, no source content");

const docBrowser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined});
try{
 const docPage=await docBrowser.newPage({viewport:{width:390,height:844}});
 await docPage.setContent('<iframe sandbox="allow-scripts allow-modals"></iframe>');
 await docPage.locator("iframe").evaluate((f,html)=>{f.srcdoc=html;},docResult.html);
 const preview=docPage.frameLocator("iframe");
 await preview.getByLabel("Page title").fill("Preview note");
 await preview.getByRole("button",{name:"Save page title",exact:true}).click();
 assert(await preview.getByRole("heading",{name:"Preview note",exact:true}).isVisible());
 assert(await preview.getByText("Changed in this temporary preview.",{exact:false}).isVisible());
 // Export localStorage is validated, including cycles and hostile text.
 const url="http://document-test.invalid/";
 await docPage.route(url,r=>r.fulfill({contentType:"text/html",body:docResult.html}));
 await docPage.goto(url);
 await docPage.getByLabel("Page title").fill("<img src=x onerror=alert(1)>");
 await docPage.getByRole("button",{name:"Save page title",exact:true}).click();
 assert(await docPage.getByRole("heading",{name:"<img src=x onerror=alert(1)>",exact:true}).isVisible());
 assert.equal(await docPage.locator("img").count(),0);
 const key=await docPage.evaluate(()=>Object.keys(localStorage).find(k=>k.endsWith(":documents:v1")));
 await docPage.evaluate(k=>{const x=JSON.parse(localStorage.getItem(k));x.pages[0].parent=x.pages[0].id;localStorage.setItem(k,JSON.stringify(x));},key);
 await docPage.reload();
 assert(await docPage.getByText("Document storage is unavailable or invalid.",{exact:false}).isVisible());
 assert.equal(await docPage.getByLabel("Page title").count(),0);
 assert.equal(await docPage.evaluate(k=>JSON.parse(localStorage.getItem(k)).pages[0].parent,key),1);
}finally{await docBrowser.close();}
console.log("PASS: sandboxed preview edits are temporary; hostile document text inert; corrupted hierarchy fails closed");

const inlineSource='<title>Block editor</title><style>main{max-width:650px;margin:0 auto}body{margin:20px}</style><main><h2 contenteditable="true">PRIVATE_INLINE_HEADING</h2><p contenteditable="true">PRIVATE_INLINE_BODY</p><div role="menu"><button role="menuitem">Text</button><button role="menuitem">Heading</button><button role="menuitem">Checklist</button></div></main>';
const inlineEvidence=await observeHtml(inlineSource,"https://editor.example/");
assert.equal(inlineEvidence.blockEditorCount,2);assert(inlineEvidence.blockToolMenu);assert(!JSON.stringify(inlineEvidence).includes("PRIVATE_INLINE_"));
const hiddenMenu=await observeHtml(inlineSource.replace('<div role="menu">','<div role="menu" style="height:0;overflow:hidden">'),"https://editor.example/hidden");
assert.equal(hiddenMenu.blockToolMenu,false);assert(!renderStandalone(hiddenMenu).spec.extensions.blockEditor);
const inlineResult=renderStandalone(inlineEvidence);assert.deepEqual(inlineResult.spec.workflowOrder,["block-editor"]);
assert.equal((await verifyStandalone(inlineResult)).status,"local-checks-passed");
const inlineBrowser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined});
try{
 const page=await inlineBrowser.newPage({viewport:{width:390,height:844}}),url="http://inline-editor-test.invalid/";
 await page.route(url,r=>r.fulfill({contentType:"text/html",body:inlineResult.html}));await page.goto(url);
 const field=page.getByLabel("Block 1 text",{exact:true});await field.fill("<img src=x onerror=alert(1)>");
 await page.getByRole("button",{name:"Save JSON",exact:true}).click();
 assert.equal(await page.locator("img").count(),0);
 assert.equal(JSON.parse(await page.getByLabel("Saved document JSON").textContent()).blocks[0].text,"<img src=x onerror=alert(1)>");
 const key=await page.evaluate(()=>Object.keys(localStorage).find(k=>k.endsWith(":block-editor:v1")));
 await page.evaluate(k=>localStorage.setItem(k,"corrupted"),key);await page.reload();
 assert(await page.getByText("Existing data is unavailable; reload after resolving storage.",{exact:true}).isVisible());
 assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),"corrupted");
}finally{await inlineBrowser.close();}
console.log("PASS: independently observed standalone block toolbox, hidden menu ignored, plaintext hostile text inert and corrupt storage preserved");

const audioMarkup='<title>Music player</title><style>main{max-width:760px;margin:0 auto;background:#1a1a1a;color:white}</style><main><h1>Music player</h1><button>Browse Files</button><input type="file" multiple accept=".wav,.ogg,audio/*" hidden><button>Play</button><button>Next</button><input type="range"><audio src="https://media.invalid/protected.mp3"></audio><p>PRIVATE_SOURCE_FILENAME</p></main>';
const audioEvidence=await observeHtml(audioMarkup,"https://player.example/");
assert.equal(audioEvidence.localAudioImport,true);assert(!JSON.stringify(audioEvidence).includes("PRIVATE_SOURCE_FILENAME"));
for(const markup of [audioMarkup.replace('accept=".wav,.ogg,audio/*"','accept="*/*"'),audioMarkup.replace('<audio src="https://media.invalid/protected.mp3"></audio>',''),audioMarkup.replace('Browse Files','Submit'),audioMarkup.replace("<title>Music player</title>","<title>Account music player</title>")]){
 const negative=await observeHtml(markup,"https://player.example/negative");assert(!renderStandalone(negative).spec.extensions.localAudio);
}
const audioResult=renderStandalone(audioEvidence);assert(!audioResult.html.includes("media.invalid"));assert.deepEqual(audioResult.spec.workflowOrder,["local-audio"]);
const audioReport=await verifyStandalone(audioResult);assert.equal(audioReport.status,"local-checks-passed",JSON.stringify(audioReport));
const {testAudioFile}=await import("../lib/reconstruction/test-audio.mjs");
const audioBrowser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined});
try{
 const page=await audioBrowser.newPage({viewport:{width:390,height:844}});
 await page.setContent('<iframe sandbox="allow-scripts allow-modals"></iframe>');
 await page.locator("iframe").evaluate((f,html)=>{f.srcdoc=html;},audioResult.html);
 const frame=page.frameLocator("iframe");
 const files=frame.getByLabel("Local audio files");
 await files.setInputFiles([testAudioFile("<img src=x onerror=alert(1)>.wav",440),{name:"not-audio.html",mimeType:"text/html",buffer:Buffer.from("<script>alert(1)</script>")}]);
 assert.equal(await frame.locator(".local-audio-track").count(),1);
 assert.equal(await frame.locator("img").count(),0);
 assert(await frame.getByText("Some files were not supported or exceeded local limits.",{exact:true}).isVisible());
 await frame.getByRole("button",{name:"Play",exact:true}).click();
 await frame.getByRole("button",{name:"Pause",exact:true}).waitFor();
 await frame.getByRole("button",{name:"Shuffle",exact:true}).click();assert.equal(await frame.getByRole("button",{name:"Shuffle",exact:true}).getAttribute("aria-pressed"),"true");
 await frame.getByRole("button",{name:"Clear tracks",exact:true}).click();await frame.getByRole("button",{name:"Cancel clear",exact:true}).click();assert.equal(await frame.locator(".local-audio-track").count(),1);await frame.getByRole("button",{name:"Clear tracks",exact:true}).click();await frame.getByRole("button",{name:"Confirm clear",exact:true}).click();assert.equal(await frame.locator(".local-audio-track").count(),0);
}finally{await audioBrowser.close();}
console.log("PASS: audio-only picker and structural capture, local audio playback, geometry, sandboxed preview, hostile filename inert and invalid files refused");

const rideMarkup='<title>Find a trip</title><style>body{margin:0}main{width:100%;background:white;padding:16px;box-sizing:border-box}</style><main><h1>Find a trip</h1><input placeholder="Add a pick-up location" value="PRIVATE_PICKUP"><input placeholder="Add a drop-off location" value="PRIVATE_DROPOFF"><button>Search</button><p>PRIVATE_ROUTE_LABEL</p><iframe src="https://maps.invalid/private-location"></iframe></main>';
const rideEvidence=await observeHtml(rideMarkup,"https://ride.example/");
assert(rideEvidence.rideForm);assert(!JSON.stringify(rideEvidence).includes("PRIVATE_"));assert(!JSON.stringify(rideEvidence).includes("maps.invalid"));
for(const markup of [rideMarkup.replace('Add a drop-off location','Email'),rideMarkup.replace('<h1>Find a trip</h1>','<h1>Address book</h1>'),rideMarkup.replace('<input placeholder="Add a drop-off location"','<input hidden placeholder="Add a drop-off location"'),rideMarkup.replace('<title>Find a trip</title>','<title>Sign in</title>'),rideMarkup.replace('<button>Search</button>','<input type="password"><button>Search</button>')]){
 const negative=await observeHtml(markup,"https://ride.example/negative");assert(!renderStandalone(negative).spec.extensions.ride);
}
const rideResult=renderStandalone(rideEvidence);assert.deepEqual(rideResult.spec.workflowOrder,["ride"]);
const rideReport=await verifyStandalone(rideResult);assert.equal(rideReport.status,"local-checks-passed",JSON.stringify(rideReport));
const rideBrowser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined});
try{
 const page=await rideBrowser.newPage({viewport:{width:390,height:844}});const blocked=[];
 await page.route("**/*",r=>{blocked.push(r.request().url());return r.abort();});
 await page.setContent('<iframe sandbox="allow-scripts allow-modals" style="width:100%;height:800px"></iframe>');
 await page.locator("iframe").evaluate((f,html)=>{f.srcdoc=html;},rideResult.html);
 const frame=page.frameLocator("iframe");
 await frame.getByLabel("Pickup location").fill("North");await frame.getByRole("button",{name:"North Station",exact:true}).click();
 await frame.getByLabel("Drop-off location").fill("Cedar");await frame.getByRole("button",{name:"Cedar Library",exact:true}).click();
 await frame.getByRole("button",{name:"Search",exact:true}).click();await frame.getByRole("button",{name:"Car · ₹130 demo fare",exact:true}).click();
 await frame.getByRole("button",{name:"Confirm simulated ride",exact:true}).click();await frame.getByRole("button",{name:"Cancel simulated ride",exact:true}).click();
 assert.equal(await frame.getByLabel("Pickup location").inputValue(),"");assert.deepEqual(blocked,[]);
}finally{await rideBrowser.close();}
console.log("PASS: paired pickup/drop-off structure, no location/embedded map capture, simulated lifecycle, opaque preview and corrupt-state safety");

const {catalogFixture}=await import("./fixtures/catalog-fixture.mjs");
const catalogEvidence=await observeHtml(catalogFixture,"https://fixture.invalid/catalog");
assert.deepEqual(catalogEvidence.catalogControls.categories,["Paper","Tools"]);
assert.deepEqual(catalogEvidence.productRecords.map(r=>r.group),["Paper","Paper","Tools","Tools"]);
assert(!JSON.stringify(catalogEvidence).includes("PRIVATE_RATING_OPTION"));
assert(!JSON.stringify(catalogEvidence).includes("PRIVATE_SORT_OPTION"));
assert(!JSON.stringify(catalogEvidence).includes("PRIVATE_RADIO_TOKEN"));
const catalogResult=renderStandalone(catalogEvidence,await planReconstruction(catalogEvidence,{env:{}}));
assert(catalogResult.spec.extensions.catalog);
assert(!catalogResult.html.includes("987.65"));
const catalogReport=await verifyStandalone(catalogResult);
assert.equal(catalogReport.status,"local-checks-passed",JSON.stringify(catalogReport));
assert(catalogReport.checks.some(x=>x.name==="Catalog cart survives reload"&&x.passed));
assert(catalogReport.checks.some(x=>x.name==="Combined category and price cap"&&x.passed));
console.log("PASS: evidence-grounded catalog captures filter group labels without private option values; real price/rating/search/sort and cart reload checks");
const hiddenCatalog=await observeHtml(catalogFixture.replace("<aside>","<aside hidden>"),"https://fixture.invalid/hidden-catalog");
assert(!hiddenCatalog.catalogControls);
const catalogBrowser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined});
try{
 const ctx=await catalogBrowser.newContext({viewport:{width:390,height:844},serviceWorkers:"block"});
 const url="https://offline-catalog.invalid/";let current=catalogResult.html;
 const blocked=[];await ctx.route("**/*",r=>r.request().url()===url?r.fulfill({body:current,contentType:"text/html"}):(blocked.push(r.request().url()),r.abort()));
 const p=await ctx.newPage();await p.goto(url);
 const first=catalogResult.spec.content.records[0],second=catalogResult.spec.content.records[1];
 for(const r of [first,second])await p.locator(".catalog-card").filter({has:p.getByRole("heading",{name:r.label,exact:true})}).getByRole("button",{name:"Add to cart",exact:true}).click();
 await p.getByRole("button",{name:"Cart (2)",exact:true}).click();
 const subtotal="Cart subtotal · $"+(first.demoPrice+second.demoPrice).toFixed(2);
 assert(await p.getByText(subtotal,{exact:true}).isVisible());
 current=renderStandalone({...catalogEvidence,productRecords:[...catalogEvidence.productRecords].reverse()}).html;
 await p.reload();await p.getByRole("button",{name:"Cart (2)",exact:true}).click();assert(await p.getByText(subtotal,{exact:true}).isVisible());
 for(const r of [first,second])assert(await p.locator(".catalog-cart-lines").getByRole("heading",{name:r.label,exact:true}).isVisible());
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.deepEqual(blocked,[]);
}finally{await catalogBrowser.close();}
console.log("PASS: hidden filters not promoted; mobile multi-product cart totals and identity preserved after catalog reorder");
