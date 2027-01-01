// Independently authored MIT Bootstrap v5.3.8 vertical pills example.
// Usage: RECON_CHROMIUM_PATH=... node scripts/benchmark-bootstrap-tabs.mjs /path/to/bootstrap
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
for(const path of ["LICENSE","site/src/content/docs/components/navs-tabs.mdx","dist/css/bootstrap.min.css","dist/js/bootstrap.bundle.min.js"]){
 const hash=execFileSync("git",["-C",dir,"hash-object",path],{encoding:"utf8"}).trim();
 assert.equal(hash,execFileSync("git",["-C",dir,"rev-parse","HEAD:"+path],{encoding:"utf8"}).trim(),"Modified upstream "+path);
}
assert.match(await readFile(join(dir,"LICENSE"),"utf8"),/MIT License/);
const doc=await readFile(join(dir,"site/src/content/docs/components/navs-tabs.mdx"),"utf8");
const segment=doc.split("And with vertical pills.")[1];
const example=segment?.split('<Example showMarkup={false} code={`')[1]?.split('`} />')[0];
assert(example?.includes('id="v-pills-tab"')&&example.includes('disabled>Disabled</button>'),"Pinned source example unavailable");
const css=await readFile(join(dir,"dist/css/bootstrap.min.css"),"utf8"),js=await readFile(join(dir,"dist/js/bootstrap.bundle.min.js"),"utf8");
const markup='<!doctype html><html><head><title>Vertical tabs</title><style>'+css+'</style></head><body><main><h1>Vertical tabs</h1>'+example+'</main></body></html>';
const browser=await chromium.launch({headless:true,executablePath:process.env.RECON_CHROMIUM_PATH||undefined});
const evidence=await observeHtml(markup,"https://getbootstrap.com/docs/5.3/components/navs-tabs/");
const result=renderStandalone(evidence),labels=["Home","Profile","Disabled","Messages","Settings"];
try{
 for(const [width,height] of [[1440,900],[390,844]]){
  const context=await browser.newContext({offline:true,viewport:{width,height},reducedMotion:"reduce"});
  const outbound=[];await context.route("**/*",route=>{outbound.push(route.request().url());return route.abort();});
  const source=await context.newPage(),output=await context.newPage();
  await source.setContent(markup);await source.addScriptTag({content:js});
  const sourceList=source.getByRole("tablist"),sourceTabs=sourceList.getByRole("tab");
  assert.deepEqual(await sourceTabs.allTextContents(),labels);assert.equal(await sourceList.getAttribute("aria-orientation"),"vertical");
  assert(await sourceTabs.nth(2).isDisabled());
  await sourceTabs.nth(1).click();await source.locator("#v-pills-profile").waitFor({state:"visible"});
  await sourceTabs.nth(1).press("ArrowDown");await source.locator("#v-pills-messages").waitFor({state:"visible"});
  assert.equal(await sourceTabs.nth(3).getAttribute("aria-selected"),"true");
  await sourceTabs.nth(3).press("Home");await source.locator("#v-pills-home").waitFor({state:"visible"});
  await sourceTabs.first().press("ArrowUp");await source.locator("#v-pills-settings").waitFor({state:"visible"});
  assert.equal(await sourceTabs.last().getAttribute("aria-selected"),"true");
  assert.deepEqual(result.spec.extensions.tabs,labels,"Independent upstream vertical tabs absent");
  assert.equal(result.spec.extensions.tabOrientation,"vertical");assert.deepEqual(result.spec.extensions.disabledTabIndices,[2]);assert(Number.isInteger(result.spec.extensions.tabWidth));
  assert.deepEqual(result.spec.workflowOrder,["tabs"]);
  await output.setContent(result.html);
  const outputList=output.getByRole("tablist",{name:"Observed tabs"}),outputTabs=outputList.getByRole("tab");
  assert.deepEqual(await outputTabs.allTextContents(),labels);assert.equal(await outputList.getAttribute("aria-orientation"),"vertical");
  assert(await outputTabs.nth(2).isDisabled());assert.equal(await outputTabs.nth(2).getAttribute("tabindex"),"-1");
  await outputTabs.nth(1).click();await output.getByRole("tabpanel").getByRole("heading",{name:"Profile",exact:true}).waitFor();
  await outputTabs.nth(1).press("ArrowDown");await output.getByRole("tabpanel").getByRole("heading",{name:"Messages",exact:true}).waitFor();
  assert(await outputTabs.nth(3).evaluate(n=>document.activeElement===n));
  await outputTabs.nth(3).press("Home");await output.getByRole("tabpanel").getByRole("heading",{name:"Home",exact:true}).waitFor();
  await outputTabs.first().press("ArrowUp");await output.getByRole("tabpanel").getByRole("heading",{name:"Settings",exact:true}).waitFor();
  assert.equal(await output.getByRole("tabpanel").count(),1);
  assert(!result.html.includes("This is some placeholder content"));
  assert(!result.html.includes("v-pills-disabled"));assert(!result.html.includes("v-pills-tabContent"));
  const geom=async(tabs,panel)=>{const a=await tabs.first().boundingBox(),b=await tabs.last().boundingBox(),c=await panel.boundingBox();assert(a&&b&&c);assert(Math.abs(a.x-b.x)<2&&b.y>a.y&&c.x>=a.x+a.width-1,"Vertical tabs must stack alongside one panel");return [Math.round(a.width),Math.round(a.height)];};
  const sg=await geom(sourceTabs,source.locator("#v-pills-settings")),og=await geom(outputTabs,output.getByRole("tabpanel"));
  assert(Math.abs(sg[0]-og[0])<=4,"Measured tab control width mismatch");
  assert(await output.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.deepEqual(outbound,[]);
  console.log("PASS",width,"px: source/output disabled tab, vertical keyboard skip/wrap, Home, layout side-by-side; source control",sg.join("x"),"output",og.join("x"));
  await context.close();
 }
 const verification=await verifyStandalone(result);assert.equal(verification.status,"local-checks-passed",JSON.stringify(verification));
 console.log("PASS independent Bootstrap vertical pills: public labels, orientation, disabled state and local keyboard; no source panels/scripts/network in output; not pixel parity");
}finally{await browser.close();}
