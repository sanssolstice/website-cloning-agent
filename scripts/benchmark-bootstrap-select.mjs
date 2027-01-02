// Independent MIT Bootstrap v5.3.8 native select default example.
// Usage: RECON_CHROMIUM_PATH=... node scripts/benchmark-bootstrap-select.mjs /path/to/bootstrap
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {resolve,join} from "node:path";
import {execFileSync} from "node:child_process";
import {chromium} from "playwright";
import {observeHtml} from "../lib/reconstruction/capture.mjs";
import {renderStandalone} from "../lib/reconstruction/runtime.mjs";
import {verifyStandalone} from "../lib/reconstruction/verify.mjs";
const dir=resolve(process.argv[2]||""),pinned="25aa8cc0b32f0d1a54be575347e6d84b70b1acd7";
assert.equal(execFileSync("git",["-C",dir,"rev-parse","HEAD"],{encoding:"utf8"}).trim(),pinned);
for(const path of ["LICENSE","site/src/content/docs/forms/select.mdx","dist/css/bootstrap.min.css"]){
 const hash=execFileSync("git",["-C",dir,"hash-object",path],{encoding:"utf8"}).trim();
 assert.equal(hash,execFileSync("git",["-C",dir,"rev-parse","HEAD:"+path],{encoding:"utf8"}).trim(),"Modified upstream "+path);
}
assert.match(await readFile(join(dir,"LICENSE"),"utf8"),/MIT License/);
const doc=await readFile(join(dir,"site/src/content/docs/forms/select.mdx"),"utf8");
const example=doc.split("## Default")[1]?.split('<Example code={\x60')[1]?.split('\x60} />')[0];
assert(example?.includes('aria-label="Default select example"')&&example.includes('<option value="3">Three</option>'));
const css=await readFile(join(dir,"dist/css/bootstrap.min.css"),"utf8");
const markup='<!doctype html><html><head><title>Select</title><style>'+css+'</style></head><body><main><h1>Select</h1>'+example+'</main></body></html>';
const evidence=await observeHtml(markup,"https://getbootstrap.com/docs/5.3/forms/select/");
const result=renderStandalone(evidence);
console.log("Observed planner:",JSON.stringify({workflowOrder:result.spec.workflowOrder,interfaceLimits:result.spec.interfaceLimits}));
assert.deepEqual(result.spec.workflowOrder,["native-select"],"Independent native select absent");
assert.equal(result.spec.extensions.nativeSelect.count,4);
assert.equal(result.spec.extensions.nativeSelect.label,"Default select example");
assert(!result.spec.interfaceLimits.some(x=>x.id==="selectionControls"));
for(const sentinel of ["Open this select menu","<option value=\"1\">One","<option value=\"2\">Two","<option value=\"3\">Three",".form-select"])assert(!result.html.includes(sentinel));
const browser=await chromium.launch({headless:true,executablePath:process.env.RECON_CHROMIUM_PATH||undefined});
try{
 for(const [width,height] of [[1440,900],[390,844]]){
  const context=await browser.newContext({offline:true,viewport:{width,height}}),outbound=[];
  await context.route("**/*",route=>{outbound.push(route.request().url());return route.abort();});
  const source=await context.newPage(),output=await context.newPage();
  await source.setContent(markup);await output.setContent(result.html);
  for(const page of [source,output]){
   const select=page.getByRole("combobox",{name:"Default select example"});assert.equal(await select.count(),1);
   assert.equal(await select.locator("option").count(),4);
   const index=()=>select.evaluate(x=>x.selectedIndex);
   // Indexed selection exercises equivalent native behavior, not imported option strings or values.
   await select.selectOption({index:1});assert.equal(await index(),1);
   await select.press("ArrowDown");assert.equal(await index(),2);
   await select.press("End");assert.equal(await index(),3);
   await select.press("Home");assert.equal(await index(),0);
   if(page===output)assert.equal(await page.getByLabel("Local selected choice").textContent(),"Choice 1");
  }
  const measure=async page=>{const b=await page.getByRole("combobox",{name:"Default select example"}).boundingBox();return [Math.round(b.width),Math.round(b.height)];};
  const s=await measure(source),o=await measure(output);
  assert(Math.abs(s[0]-o[0])<=2&&Math.abs(s[1]-o[1])<=2,"Control geometry mismatch");
  assert(await output.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.deepEqual(outbound,[]);
  console.log("PASS",width,"px: native indexed selection, ArrowDown, Home/End; control",s.join("x"),"vs",o.join("x"));
  await context.close();
 }
 const v=await verifyStandalone(result);assert.equal(v.status,"local-checks-passed",JSON.stringify(v));
 console.log("PASS independent Bootstrap select: native selection only, synthetic choices, no source values/labels/state, source CSS/JS or network.");
}finally{await browser.close();}
