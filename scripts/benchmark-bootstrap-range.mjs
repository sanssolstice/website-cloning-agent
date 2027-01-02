// Independently authored MIT Bootstrap v5.3.8 native range steps example.
// Usage: RECON_CHROMIUM_PATH=... node scripts/benchmark-bootstrap-range.mjs /path/to/bootstrap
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
for(const path of ["LICENSE","site/src/content/docs/forms/range.mdx","dist/css/bootstrap.min.css"]){
 const hash=execFileSync("git",["-C",dir,"hash-object",path],{encoding:"utf8"}).trim();
 assert.equal(hash,execFileSync("git",["-C",dir,"rev-parse","HEAD:"+path],{encoding:"utf8"}).trim(),"Modified upstream "+path);
}
assert.match(await readFile(join(dir,"LICENSE"),"utf8"),/MIT License/);
const doc=await readFile(join(dir,"site/src/content/docs/forms/range.mdx"),"utf8");
const example=doc.split("## Steps")[1]?.split('<Example code={\x60')[1]?.split('\x60} />')[0];
assert(example?.includes('step="0.5"')&&example.includes('id="range3"'),"Pinned example unavailable");
const css=await readFile(join(dir,"dist/css/bootstrap.min.css"),"utf8");
const markup='<!doctype html><html><head><title>Range</title><style>'+css+'</style></head><body><main><h1>Range</h1>'+example+'</main></body></html>';
const evidence=await observeHtml(markup,"https://getbootstrap.com/docs/5.3/forms/range/");
const result=renderStandalone(evidence);
assert.deepEqual(result.spec.workflowOrder,["native-range"],"Independent range absent");
assert.deepEqual(result.spec.extensions.nativeRange,{label:"Example range",min:0,max:5,step:.5,width:1440});
assert(!result.spec.interfaceLimits.some(x=>x.id==="rangeControls"));
assert(!result.html.includes('id="range3"')&&!result.html.includes(".form-range"));
const browser=await chromium.launch({headless:true,executablePath:process.env.RECON_CHROMIUM_PATH||undefined});
try{
 for(const [width,height] of [[1440,900],[390,844]]){
  const context=await browser.newContext({offline:true,viewport:{width,height}}),outbound=[];
  await context.route("**/*",route=>{outbound.push(route.request().url());return route.abort();});
  const source=await context.newPage(),output=await context.newPage();
  await source.setContent(markup);await output.setContent(result.html);
  for(const page of [source,output]){
   const slider=page.getByRole("slider",{name:"Example range"});
   assert.equal(await slider.count(),1);
   assert.equal(await slider.inputValue(),"2.5");
   for(const [key,value] of [["Home","0"],["ArrowRight","0.5"],["ArrowRight","1"],["End","5"],["ArrowRight","5"],["ArrowLeft","4.5"]]){
    await slider.press(key);assert.equal(await slider.inputValue(),value);
    if(page===output)assert.equal(await page.getByLabel("Local range value").textContent(),value);
   }
   const box=await slider.boundingBox();assert(box&&box.width>=80);
   await slider.click({position:{x:Math.round(box.width/2),y:Math.round(box.height/2)}});
   assert.equal(await slider.inputValue(),"2.5");
  }
  const measure=async page=>{const b=await page.getByRole("slider",{name:"Example range"}).boundingBox();return [Math.round(b.width),Math.round(b.height)];};
  const s=await measure(source),o=await measure(output);
  assert(Math.abs(s[0]-o[0])<=2,"Range width mismatch");
  assert(Math.abs(s[1]-o[1])<=2,"Range height mismatch");
  assert(await output.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.deepEqual(outbound,[]);
  console.log("PASS",width,"px: source/output half-step, Home/End, clamp, pointer; control",s.join("x"),"vs",o.join("x"));
  await context.close();
 }
 const v=await verifyStandalone(result);assert.equal(v.status,"local-checks-passed",JSON.stringify(v));
 console.log("PASS independent Bootstrap range: native control only; no source values, source CSS/JS/IDs, custom slider logic, network or pixel parity claim");
}finally{await browser.close();}
