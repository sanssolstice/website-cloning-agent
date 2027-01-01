// Independent Bootstrap v5.3.8 documentation example, local and offline.
// Usage: RECON_CHROMIUM_PATH=... node scripts/benchmark-bootstrap-disclosure.mjs /path/to/bootstrap
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {resolve,join} from "node:path";
import {execFileSync} from "node:child_process";
import {chromium} from "playwright";
import {observeHtml} from "../lib/reconstruction/capture.mjs";
import {renderStandalone} from "../lib/reconstruction/runtime.mjs";
import {verifyStandalone} from "../lib/reconstruction/verify.mjs";

const dir=resolve(process.argv[2]||""), pinned="25aa8cc0b32f0d1a54be575347e6d84b70b1acd7";
assert.equal(execFileSync("git",["-C",dir,"rev-parse","HEAD"],{encoding:"utf8"}).trim(),pinned);
for(const path of ["LICENSE","site/src/content/docs/components/accordion.mdx","dist/css/bootstrap.min.css","dist/js/bootstrap.bundle.min.js"]){
 const hash=execFileSync("git",["-C",dir,"hash-object",path],{encoding:"utf8"}).trim();
 const recorded=execFileSync("git",["-C",dir,"rev-parse","HEAD:"+path],{encoding:"utf8"}).trim();
 assert.equal(hash,recorded,"Modified upstream source: "+path);
}
assert.match(await readFile(join(dir,"LICENSE"),"utf8"),/MIT License/);
const doc=await readFile(join(dir,"site/src/content/docs/components/accordion.mdx"),"utf8");
const exclusive=process.argv.includes("--exclusive");
const exampleId=exclusive?"accordionExample":"accordionPanelsStayOpenExample";
const example=doc.split('<Example code={`<div class="accordion" id="'+exampleId+'">')[1]?.split("`} />")[0];
assert(example,"Pinned upstream documentation example missing");
const css=await readFile(join(dir,"dist/css/bootstrap.min.css"),"utf8");
const js=await readFile(join(dir,"dist/js/bootstrap.bundle.min.js"),"utf8");
const markup='<!doctype html><html><head><title>Accordion</title><style>'+css+'</style></head><body><main><h1>Accordion</h1>'+'<div class="accordion" id="'+exampleId+'">'+example+'</main></body></html>';
const browser=await chromium.launch({headless:true,executablePath:process.env.RECON_CHROMIUM_PATH||undefined});
const evidence=await observeHtml(markup,"https://getbootstrap.com/docs/5.3/components/accordion/");
const result=renderStandalone(evidence);
const expected=["Accordion Item #1","Accordion Item #2","Accordion Item #3"];
try{
 for(const [width,height] of [[1440,900],[390,844]]){
  const context=await browser.newContext({offline:true,viewport:{width,height},reducedMotion:"reduce"});
  const outbound=[];await context.route("**/*",route=>{outbound.push(route.request().url());return route.abort();});
  const source=await context.newPage(),output=await context.newPage();
  await source.setContent(markup);await source.addScriptTag({content:js});
  const triggers=source.locator(".accordion-button");
  assert.deepEqual((await triggers.allTextContents()).map(x=>x.trim()),expected);
  // Normalize only the setup state; the current source starts with item 1 open.
  await triggers.first().click();await source.locator(".accordion-collapse").first().waitFor({state:"hidden"});
  await triggers.nth(0).press("Enter");await source.locator(".accordion-collapse").nth(0).waitFor({state:"visible"});
  await triggers.nth(1).press("Space");await source.locator(".accordion-collapse").nth(1).waitFor({state:"visible"});
  assert.equal(await triggers.first().getAttribute("aria-expanded"),String(!exclusive));
  if(exclusive)await source.locator(".accordion-collapse").first().waitFor({state:"hidden"});
  else{await triggers.first().click();await source.locator(".accordion-collapse").first().waitFor({state:"hidden"});}
  assert.equal(await triggers.nth(1).getAttribute("aria-expanded"),"true");
  assert.equal(await source.locator(".accordion-collapse").nth(1).isVisible(),true);
  assert.deepEqual(result.spec.extensions.disclosures,expected, "No generic disclosure plan for independent upstream accordion");
  assert.equal(result.spec.extensions.disclosureExclusive===true,exclusive,"Source grouping was not preserved");
  await output.setContent(result.html);
  const region=output.getByRole("region",{name:"Observed disclosure topics"}),details=region.locator("details"),summary=region.locator("summary");
  assert.deepEqual(await summary.allTextContents(),expected);
  await summary.first().press("Enter");await summary.nth(1).press("Space");
  assert.equal(await details.first().evaluate(n=>n.open),!exclusive);assert(await details.nth(1).evaluate(n=>n.open));
  if(exclusive){await summary.nth(1).click();assert(!(await details.nth(1).evaluate(n=>n.open)));await summary.first().click();assert(await details.first().evaluate(n=>n.open));}
  else{await summary.first().click();assert(!(await details.first().evaluate(n=>n.open)));assert(await details.nth(1).evaluate(n=>n.open));}
  assert(!result.html.includes("This is the first item"));
  assert(!result.html.includes("This is the second item"));
  assert(await output.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.deepEqual(outbound,[]);
  const sourceBox=await triggers.first().boundingBox(),outputBox=await summary.first().boundingBox();
  console.log("PASS",width,"px: source/generated keyboard and click "+(exclusive?"exclusive":"independent")+" behavior; control geometry source",Math.round(sourceBox.width),Math.round(sourceBox.height),"output",Math.round(outputBox.width),Math.round(outputBox.height));
  await context.close();
 }
 const verification=await verifyStandalone(result);assert.equal(verification.status,"local-checks-passed",JSON.stringify(verification));
 console.log("PASS Bootstrap independently authored "+(exclusive?"exclusive":"always-open")+" accordion, three labels, two viewports, no imported panel bodies or network; initial expanded state and pixel parity not claimed");
}finally{await browser.close();}
