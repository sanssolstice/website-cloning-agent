// Independently authored MIT TaskFlow source at a pinned revision. Explicit
// local read only; no network, install scripts, third-party content or source
// application code in the generated clone. This is a rendered-snapshot test,
// not a direct live-URL test. Review source before using a new revision.
import {readFile} from "node:fs/promises";
import {resolve} from "node:path";
import {createHash} from "node:crypto";
import assert from "node:assert/strict";
import {chromium} from "playwright";
import {captureRenderedSnapshot} from "../lib/reconstruction/capture.mjs";
import {planReconstruction} from "../lib/reconstruction/model.mjs";
import {renderStandalone} from "../lib/reconstruction/runtime.mjs";
import {verifyStandalone} from "../lib/reconstruction/verify.mjs";
const files=["index.html","css/styles.css","js/app.js","js/board.js","js/state.js","js/storage.js","js/dragdrop.js","LICENSE"];
const hashes=JSON.parse(await readFile(new URL("./taskflow-holdout-hashes.json",import.meta.url),"utf8"));
if(!process.argv[2])throw Error("Supply a separately reviewed checkout of TaskFlow commit 1fc15cb0ba263c207ce70e95ba14919ba6dd8fe3.");
const sourceDir=resolve(process.argv[2]),data=new Map();
for(const path of files){
 const bytes=await readFile(resolve(sourceDir,path));
 assert.equal(createHash("sha256").update(bytes).digest("hex"),hashes[path],"Source changed: "+path);
 data.set("/"+path,bytes);
}
assert.match(data.get("/LICENSE").toString(),/MIT License/);
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined});
const sourceOrigin="https://independent-taskflow.invalid",errors=[],blocked=[];
let context,cloneContext;
const metrics=async(page,selector)=>page.evaluate(selector=>{
 const els=[...document.querySelectorAll(selector)];
 return {viewport:innerWidth,background:getComputedStyle(document.body).backgroundColor,bodyWidth:document.documentElement.scrollWidth,columns:els.map(x=>{const r=x.getBoundingClientRect();return {x:Math.round(r.x),y:Math.round(r.y),width:Math.round(r.width),height:Math.round(r.height)};})};
},selector);
try{
 context=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:"block",colorScheme:"light"});
 await context.route("**/*",route=>{
  const u=new URL(route.request().url()),path=u.pathname==="/"?"/index.html":u.pathname;
  if(u.origin!==sourceOrigin||u.search||u.hash||!data.has(path)||path==="/LICENSE"){blocked.push(u.origin+u.pathname);return route.abort();}
  return route.fulfill({contentType:path.endsWith(".js")?"text/javascript":path.endsWith(".css")?"text/css":"text/html",body:data.get(path),headers:{"Content-Security-Policy":"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'none'; img-src 'none'; base-uri 'none'; form-action 'none'"}});
 });
 const source=await context.newPage();source.on("pageerror",e=>errors.push(e.name));await source.goto(sourceOrigin);
 await source.locator(".column").nth(2).waitFor();
 assert.equal(await source.locator(".column").count(),3);
 const desktop=await metrics(source,".column");
 // Capture the actual independently rendered DOM. Inline the reviewed public
 // stylesheet only for inert measurement, remove executable scripts.
 const markup=await source.evaluate(css=>{
  const copy=document.documentElement.cloneNode(true);copy.querySelectorAll("script,link[rel=stylesheet]").forEach(n=>n.remove());
  const style=document.createElement("style");style.textContent=css;copy.querySelector("head").append(style);
  return "<!doctype html>"+copy.outerHTML;
 },data.get("/css/styles.css").toString());
 await source.setViewportSize({width:390,height:844});const mobile=await metrics(source,".column");await source.setViewportSize({width:1440,height:900});
 const prompts=["Independent sample card","Benchmark note","high","review"];
 const handle=async dialog=>{assert.equal(dialog.type(),"prompt");assert(prompts.length);await dialog.accept(prompts.shift());};
 source.on("dialog",handle);
 await source.getByRole("button",{name:"+ Add card",exact:true}).first().click();
 source.off("dialog",handle);assert.equal(prompts.length,0);
 const card=source.getByRole("heading",{name:"Independent sample card",exact:true});
 assert(await card.isVisible());assert(await source.getByText("Benchmark note",{exact:true}).isVisible());assert(await source.getByText("high",{exact:true}).isVisible());
 await source.locator(".card").dragTo(source.locator(".card-list").nth(1));
 assert(await source.locator(".column").nth(1).getByRole("heading",{name:"Independent sample card",exact:true}).isVisible());
 await source.waitForFunction(()=>Object.values(localStorage).some(x=>x.includes("Independent sample card")));
 await source.reload();assert(await source.locator(".column").nth(1).getByRole("heading",{name:"Independent sample card",exact:true}).isVisible());
 await source.getByLabel("Search cards").fill("not-present");assert.equal(await source.locator(".card").count(),0);
 await source.getByLabel("Search cards").fill("review");assert.equal(await source.locator(".card").count(),1);
 assert.deepEqual(errors,[]);assert.deepEqual(blocked,[]);
 console.log(JSON.stringify({source:"TaskFlow",commit:"1fc15cb0ba263c207ce70e95ba14919ba6dd8fe3",sourceDesktop:desktop,sourceMobile:mobile,sourceChecks:["add card with description, priority and label","drag between lanes","reload persistence","search labels"]}));
 const evidence=await captureRenderedSnapshot(sourceOrigin+"/",markup);
 const spec=await planReconstruction(evidence,{env:{}}),result=renderStandalone(evidence,spec);
 const report=await verifyStandalone(result);
 cloneContext=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:"block",colorScheme:"light"});
 const cloneOrigin="https://independent-clone.invalid/";
 const cloneBlocked=[],cloneErrors=[];
 await cloneContext.route("**/*",r=>r.request().url()===cloneOrigin?r.fulfill({contentType:"text/html",body:result.html}):(cloneBlocked.push(r.request().url()),r.abort()));
 const clone=await cloneContext.newPage();clone.on("pageerror",e=>cloneErrors.push(e.name));await clone.goto(cloneOrigin);
 const cloneDesktop=await metrics(clone,".board-column");await clone.setViewportSize({width:390,height:844});const cloneMobile=await metrics(clone,".board-column");await clone.setViewportSize({width:1440,height:900});
 assert.equal(result.spec.extensions.kanban,true,"independent board evidence must enable the Kanban renderer");
 assert.equal(report.status,"local-checks-passed",JSON.stringify(report));
 for(const [ref,actual] of [[desktop,cloneDesktop],[mobile,cloneMobile]]){
   assert.equal(actual.columns.length,ref.columns.length);
   assert.equal(actual.background,ref.background);assert.equal(actual.bodyWidth,ref.bodyWidth);
   assert(actual.columns.every((x,i)=>Math.abs(x.width-ref.columns[i].width)<=2&&Math.abs(x.x-ref.columns[i].x)<=2),"Lane widths/positions do not match the independently observed board");
 }
 await clone.getByRole("button",{name:"Add card To do",exact:true}).click();
 await clone.getByLabel("New task",{exact:true}).fill("Independent sample card");
 if(await clone.getByText("Card fields",{exact:true}).count())await clone.getByText("Card fields",{exact:true}).click();
 await clone.getByLabel("Task description",{exact:true}).fill("Benchmark note");
 await clone.getByLabel("Task priority",{exact:true}).selectOption("high");
 await clone.getByLabel("Task labels (comma separated)",{exact:true}).fill("review");
 await clone.getByRole("button",{name:"Add task",exact:true}).click();
 const clonedCard=clone.getByRole("region",{name:"To do column"}).locator("article");
 assert(await clonedCard.getByText("Benchmark note",{exact:true}).isVisible());
 assert(await clonedCard.getByText("Priority: high",{exact:true}).isVisible());
 assert(await clonedCard.getByText("#review",{exact:true}).isVisible());
 await clonedCard.dragTo(clone.getByRole("region",{name:"In progress column"}));
 await clone.reload();
 assert(await clone.getByRole("region",{name:"In progress column"}).getByRole("heading",{name:"Independent sample card",exact:true}).isVisible());
 await clone.getByLabel("Search",{exact:true}).fill("not-present");assert.equal(await clone.locator(".board-column article").count(),0);
 await clone.getByLabel("Search",{exact:true}).fill("review");assert.equal(await clone.locator(".board-column article").count(),1);
 assert.deepEqual(cloneErrors,[]);assert.deepEqual(cloneBlocked,[]);
 console.log(JSON.stringify({scope:"licensed independent rendered snapshot, not live URL",observed:{headings:evidence.headings,controls:evidence.controls,visual:evidence.visual,colors:evidence.colors},generated:{profile:result.spec.profile,kanban:result.spec.extensions.kanban,desktop:cloneDesktop,mobile:cloneMobile},cloneChecks:["add card with description, priority and label","drag between lanes","reload persistence","search labels","lane horizontal positions and widths within 2px at desktop/mobile","no page overflow or outbound requests"],notReconstructed:["board and column CRUD","in-column drag reorder","undo/redo","JSON import/export"],report}));
}finally{await cloneContext?.close();await context?.close();await browser.close();}
