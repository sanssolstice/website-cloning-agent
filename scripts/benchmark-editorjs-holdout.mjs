// Official independently authored Apache-2.0 Editor.js example. Pinned
// source + official MIT/Apache UMD packages, no arbitrary source execution
// outside this isolated browser. All external network and image assets
// blocked; no protected media, source accounts, or source JS in the export.
import {readFile} from "node:fs/promises";
import {resolve} from "node:path";
import {createHash} from "node:crypto";
import assert from "node:assert/strict";
import {chromium} from "playwright";
import {captureRenderedSnapshot} from "../lib/reconstruction/capture.mjs";
import {planReconstruction} from "../lib/reconstruction/model.mjs";
import {renderStandalone} from "../lib/reconstruction/runtime.mjs";
import {verifyStandalone} from "../lib/reconstruction/verify.mjs";
const sourceHashes={"LICENSE":"b946f387bbb7de6843c0db34f87a8956f229d220b3bf81b16b8425788cacf3ed","example/example.html":"e97f0f4fd7b8169bab1c8b9ff816df104e2de56305e94e3c965edd2833433d09","public/assets/demo.css":"cf678c9a56d99edcfab4aa2b9f34cabc67b11b5926be7330b4555bc10c413196","public/assets/json-preview.js":"ffc969607b8f377d7a4930f310233a7c4411e7a2088699dc0690464ce5c14d44"};
if(!process.argv[2]||!process.argv[3])throw Error("Supply pinned Editor.js source and reviewed package directories");
const sourcePath=process.argv[2],depPath=process.argv[3],manifest=JSON.parse(await readFile(new URL("./editorjs-holdout-packages.json",import.meta.url),"utf8"));
const verify=(bytes,hash)=>assert.equal(createHash("sha256").update(bytes).digest("hex"),hash);
const data=new Map();
for(const [file,hash] of Object.entries(sourceHashes)){const bytes=await readFile(resolve(sourcePath,file));verify(bytes,hash);data.set(file,bytes);}
assert.match(data.get("LICENSE").toString(),/Apache License/);
const routes=new Map(),origin="https://independent-editorjs.invalid",cloneOrigin="https://independent-editorjs-clone.invalid/";
let html=data.get("example/example.html").toString();
html=html.replace(/https:\/\/cdn\.jsdelivr\.net\/npm\/@editorjs\/([a-z-]+)@latest/g,(_,key)=>"/deps/"+key+".js").replace(/<link href="https:\/\/fonts\.googleapis\.com[^"]+" rel="stylesheet">/,"");
routes.set("/example/example.html",{body:html,contentType:"text/html"});
routes.set("/public/assets/demo.css",{body:data.get("public/assets/demo.css"),contentType:"text/css"});
routes.set("/public/assets/json-preview.js",{body:data.get("public/assets/json-preview.js"),contentType:"application/javascript"});
for(const [name,m] of Object.entries(manifest)){
 assert(["MIT","Apache-2.0"].includes(m.license));
 for(const [file,hash] of Object.entries(m.files)){const bytes=await readFile(resolve(depPath,name,file));verify(bytes,hash);if(file===m.main)routes.set("/deps/"+name+".js",{body:bytes,contentType:"application/javascript"});}
}
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined});
const errors=[],blocked=[],cloneErrors=[],cloneBlocked=[];
let context,cloneContext;
const metrics=(page,selector)=>page.evaluate(selector=>{const r=document.querySelector(selector).getBoundingClientRect();return {viewport:innerWidth,left:Math.round(r.x),width:Math.round(r.width),top:Math.round(r.y+scrollY),bodyWidth:document.documentElement.scrollWidth};},selector);
try{
 context=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:"block"});
 await context.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin||u.search||!routes.has(u.pathname)){blocked.push(u.origin+u.pathname);return r.abort();}return r.fulfill({...routes.get(u.pathname),headers:{"Content-Security-Policy":"default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src data:; connect-src 'none'; font-src 'none'; frame-src 'none'; media-src 'none'; form-action 'none'; base-uri 'none'"}});});
 const source=await context.newPage();source.setDefaultTimeout(10000);source.on("pageerror",e=>errors.push(e.message));
 await source.goto(origin+"/example/example.html");await source.locator(".ce-header[contenteditable=true]").first().waitFor();
 await source.locator("#output").getByText("blocks",{exact:false}).first().waitFor({state:"attached"}).catch(()=>{}); // save preview may be syntax highlighted
 const desktop=await metrics(source,".ce-block__content");
 await source.setViewportSize({width:390,height:844});await source.waitForTimeout(300);const mobile=await metrics(source,".ce-block__content");await source.setViewportSize({width:1440,height:900});
 await source.locator(".ce-header[contenteditable=true]").first().click();await source.locator(".ce-toolbar__plus").click();
 await source.locator(".ce-popover--opened [data-item-name=checklist]").waitFor({state:"visible"});
 // Snapshot the actual rendered public toolbox; no script, media or source
 // dependency is later executed by the agent. The source example contains
 // only its published demo text, which the agent must not import.
 const markup=await source.evaluate(css=>{const copy=document.documentElement.cloneNode(true);copy.querySelectorAll("script,link[rel=stylesheet]").forEach(n=>n.remove());const style=document.createElement("style");style.textContent=css;copy.querySelector("head").prepend(style);return "<!doctype html>"+copy.outerHTML;},data.get("public/assets/demo.css").toString());
 await source.locator(".ce-popover--opened [data-item-name=header]").click();
 const heading=source.locator(".ce-header[contenteditable=true]").nth(1);await heading.fill("Independent heading");
 await heading.click();await source.locator(".ce-toolbar__plus").click();await source.locator(".ce-popover--opened [data-item-name=checklist]").click();
 const checklist=source.locator(".cdx-checklist").first();await checklist.locator("[contenteditable=true]").first().fill("Independent task");await checklist.locator(".cdx-checklist__item-checkbox").first().click();
 await checklist.locator("[contenteditable=true]").first().click();await source.locator(".ce-toolbar__settings-btn").click();await source.locator(".ce-popover--opened [data-item-name=move-up]").click();
 await source.locator("#saveButton").click();
 await source.waitForFunction(()=>document.querySelector("#output")?.textContent.includes("Independent task"));
 // Verify the actual editor's serializer via its public API, not copied
 // markup. The UI save button has already rendered its JSON preview.
 const parsed=await source.evaluate(()=>editor.save());
 const idx=parsed.blocks.findIndex(b=>b.type==="checklist"&&b.data.items.some(i=>i.text==="Independent task"&&i.checked===true));
 const headingIdx=parsed.blocks.findIndex(b=>b.type==="header"&&b.data.text==="Independent heading");
 assert(idx>=0&&headingIdx>=0&&idx<headingIdx);
 await source.locator("#toggleReadOnlyButton").click();await source.locator("#readonly-state").getByText("On",{exact:true}).waitFor();assert.equal(await source.locator(".ce-header[contenteditable=true]").count(),0);
 await source.locator("#toggleReadOnlyButton").click();await source.locator("#readonly-state").getByText("Off",{exact:true}).waitFor();assert(await source.locator(".ce-header[contenteditable=true]").count()>0);
 await source.reload();await source.locator(".ce-header[contenteditable=true]").first().waitFor();assert.equal(await source.getByText("Independent heading",{exact:true}).count(),0); // source demo explicitly does not persist
 assert.deepEqual(errors,[]);assert.deepEqual(blocked,[]);
 console.log(JSON.stringify({source:"Editor.js official example",commit:"abb6086e810a697a302d40b3a074be26b00b2355",desktop,mobile,sourceChecks:["toolbox heading","checklist completion","move block up","save JSON","read-only toggle","reload resets demo"],expectedBlockedAssets:["source example image","remote Google font removed"],errors,blocked}));
 const evidence=await captureRenderedSnapshot(origin+"/example/example.html",markup);
 console.log(JSON.stringify({observation:{blockEditorCount:evidence.blockEditorCount,blockToolMenu:evidence.blockToolMenu,editorGeometry:evidence.blockEditorGeometry,title:evidence.title,headings:evidence.headings,controls:evidence.controls}}));
 assert(evidence.blockEditorCount>=2&&evidence.blockToolMenu===true);
 const ablated={...evidence,blockEditorCount:0,blockToolMenu:false};
 const baseline=renderStandalone(ablated,await planReconstruction(ablated,{env:{}}));
 assert(!baseline.spec.extensions.blockEditor);
 console.log(JSON.stringify({withStructuralEditorFlagsDisabled:{profile:baseline.spec.profile,workflowOrder:baseline.spec.workflowOrder,hasEditor:!!baseline.spec.extensions.blockEditor,localStatus:(await verifyStandalone(baseline)).status}}));
 const spec=await planReconstruction(evidence,{env:{}}),result=renderStandalone(evidence,spec);
 assert.equal(result.spec.extensions.blockEditor,true);assert.equal(result.spec.extensions.documents,false);
 assert(!result.html.includes("What does it mean")&&!result.html.includes("Editor.js 🤩")&&!result.html.includes("codex2x.png"));
 const report=await verifyStandalone(result);assert.equal(report.status,"local-checks-passed",JSON.stringify(report));
 cloneContext=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:"block"});
 await cloneContext.route("**/*",r=>r.request().url()===cloneOrigin?r.fulfill({contentType:"text/html",body:result.html}):(cloneBlocked.push(r.request().url()),r.abort()));
 const clone=await cloneContext.newPage();clone.on("pageerror",e=>cloneErrors.push(e.message));await clone.goto(cloneOrigin);
 const cloneDesktop=await metrics(clone,".block-editor-page");await clone.setViewportSize({width:390,height:844});const cloneMobile=await metrics(clone,".block-editor-page");await clone.setViewportSize({width:1440,height:900});
 for(const [a,b] of [[desktop,cloneDesktop],[mobile,cloneMobile]]){assert(Math.abs(a.left-b.left)<=2);assert(Math.abs(a.width-b.width)<=2);assert(b.bodyWidth<=b.viewport);}
 const region=clone.getByRole("region",{name:"Local block editor"}),click=name=>region.getByRole("button",{name,exact:true}).click();
 await region.getByLabel("Block 1 text",{exact:true}).press("/");await click("Insert Heading block");await region.getByLabel("Block 1 text",{exact:true}).fill("Independent heading");
 await click("Add block");await click("Insert Checklist block");await region.getByLabel("Block 2 text",{exact:true}).fill("Independent task");await region.getByLabel("Complete block 2").check();
 await click("Move block 2 up");await click("Save JSON");const json=JSON.parse(await region.getByLabel("Saved document JSON").textContent());
 assert.deepEqual(json.blocks,[{kind:"checklist",text:"Independent task",done:true},{kind:"heading",text:"Independent heading",done:false}]);
 await click("Read only");assert(await region.getByLabel("Block 1 text",{exact:true}).evaluate(n=>n.readOnly));assert(await region.getByRole("button",{name:"Add block",exact:true}).isDisabled());await click("Enable editing");
 await clone.reload();assert.equal(await region.getByLabel("Block 1 text",{exact:true}).inputValue(),"Independent task");assert(await region.getByLabel("Complete block 1").isChecked());
 assert.deepEqual(cloneErrors,[]);assert.deepEqual(cloneBlocked,[]);
 console.log(JSON.stringify({generated:{profile:result.spec.profile,workflow:result.spec.workflowOrder,desktop:cloneDesktop,mobile:cloneMobile},cloneChecks:["slash menu heading","checklist completion","reorder","JSON output","read-only toggle","extra local persistence","desktop/mobile column geometry"],notReconstructed:["source document contents","exact JSON schema","rich text and nested lists","other media/table/tool types","source demo resets on reload; clone persists","exact vertical spacing and toolbar icons"],report}));
}finally{await cloneContext?.close();await context?.close();await browser.close();}
