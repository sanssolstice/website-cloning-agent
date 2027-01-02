import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chromium } from "playwright";
import {isDashboardResult} from "../lib/reconstruction/dashboard-response.mjs";
import {colorHex} from "../lib/reconstruction/spec.mjs";
import { createServer } from "node:net";
import { request as httpRequest } from "node:http";
import {mkdtemp,rm, mkdir, readFile,writeFile} from "node:fs/promises";
import {unzipSync,strFromU8} from "fflate";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
const probe=createServer();
await new Promise(r=>probe.listen(0,"127.0.0.1",r));
const port=probe.address().port;await new Promise(r=>probe.close(r));
const base="http://127.0.0.1:"+port;
const server=spawn(process.execPath,["node_modules/next/dist/bin/next","start","--hostname","127.0.0.1","--port",String(port)],{env:{...process.env,RECON_MODEL_ENABLED:"0",RECON_DYNAMIC_ENABLED:"0",RECON_CHROMIUM_PATH:process.env.CHROMIUM_PATH||process.env.RECON_CHROMIUM_PATH||""},stdio:["ignore","pipe","pipe"]});
const stopped=new Promise(resolve=>server.once("close",resolve));
let log="";
server.stdout.on("data",x=>log+=x);server.stderr.on("data",x=>log+=x);
try {
 for(let i=0;;i++){
   if(server.exitCode!==null||server.signalCode!==null||i===200)throw Error("Server startup failed: "+log);
   try{await fetch(base,{redirect:"manual"});break;}catch{await new Promise(r=>setTimeout(r,100));}
 }
 for(const path of ["analyze","generate","modify"]){
  const res=await fetch(base+"/api/"+path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({url:"http://127.0.0.1",projectDirectory:"/tmp"})});assert.equal(res.status,410);
 }
 for(const [body,extra,status] of [[{url:"http://127.0.0.1"}, {},400],[{url:"https://example.com",modelEndpoint:"http://localhost"}, {},400],[{url:"https://example.com",isolatedInlineConfirmed:"true"}, {},400],[{url:"https://example.com",isolatedInlineConfirmed:false}, {},400],[{url:"https://example.com",isolatedScriptsConfirmed:true}, {},400],[{url:"https://example.com",isolatedInlineConfirmed:true,isolatedScriptsConfirmed:"yes"}, {},400],[{url:"https://example.com"},{Origin:"https://foreign.example"},403],[{url:"x".repeat(9000)}, {},400]]){
  const res=await fetch(base+"/api/reconstruct",{method:"POST",headers:{"Content-Type":"application/json",...extra},body:JSON.stringify(body)});assert.equal(res.status,status);
 }
 // Use a real HTTP request: fetch may normalize a caller-supplied Host.
 for(const origin of [undefined,"http://rebound.example:3000"]){
  const status=await new Promise((resolve,reject)=>{
   const req=httpRequest(base+"/api/reconstruct",{method:"POST",headers:{Host:"rebound.example:3000",...(origin?{Origin:origin}:{}),"Content-Type":"application/json"}},res=>{res.resume();res.on("end",()=>resolve(res.statusCode));});
   req.on("error",reject);req.end(JSON.stringify({url:"http://127.0.0.1"}));
  });assert.equal(status,403,"unexpected Host must be rejected before source validation");
 }
 // Query-bearing and fragment URLs cannot be sent to the source or echoed in errors.
 for(const url of ["https://example.com/?token=TEST_PRIVATE_SENTINEL","https://example.com/#access_token=TEST_PRIVATE_SENTINEL"]){
  const res=await fetch(base+"/api/reconstruct",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({url})});
  assert.equal(res.status,400);const error=await res.text();assert.match(error,/without a query string or fragment/);assert(!error.includes("TEST_PRIVATE_SENTINEL"));
 }
 // Stream incomplete JSON to the actual production server. The application
 // must answer within its deadline and recover for the next complete request.
 const slow=await new Promise((resolve,reject)=>{
  const req=httpRequest(base+"/api/reconstruct",{method:"POST",headers:{"Content-Type":"application/json","Transfer-Encoding":"chunked"}},res=>{res.resume();res.on("end",()=>{clearTimeout(timer);req.destroy();resolve(res.statusCode);});});
  const timer=setTimeout(()=>{req.destroy();reject(Error("Incomplete body did not receive timely response"));},12000);
  req.on("error",error=>{clearTimeout(timer);reject(error);});req.write('{"url":');
 });
 assert.equal(slow,408);
 const recovery=await fetch(base+"/api/reconstruct",{method:"POST",headers:{"Content-Type":"application/json"},body:'{"url":"http://127.0.0.1"}'});
 assert.equal(recovery.status,400);assert.match(await recovery.text(),/Private or special-use/);
 console.log("PASS: query/fragment rejection, incomplete body deadline, next request recovery");
 // The snapshot path has an explicit opt-in, bounded body and no source fetch.
 for(const consent of [{licensedImagesConfirmed:false},{licensedImagesConfirmed:true,isolatedInlineConfirmed:true}]){
   const rejected=await fetch(base+"/api/reconstruct",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({url:"https://fixture.invalid/",...consent})});
   assert.equal(rejected.status,400);
 }
 const snapshotURL="https://does-not-exist.invalid/library";
 const snapHTML='<title>Rendered library</title><style>body{background:#f0f3f5}article{background:#223344;color:#fff}</style><main><h1>Public library</h1><article><h2>Alpha</h2></article><article><h2>Beta</h2></article><article><h2>Gamma</h2></article><fieldset><legend>Reading checklist</legend><label><input type="checkbox" checked value="PRIVATE_PRESET">Read introduction</label><label><input type="checkbox">Review index</label></fieldset><form><input type="file"><input type="password" value="PRIVATE_FORM_VALUE"><select><option>PRIVATE_API_OPTION_SENTINEL</option></select><input type="range" value="83"></form></main><script>document.title="INJECTED";</script><img src="https://does-not-exist.invalid/pixel" alt="Demo">';
 const postSnapshot=(body)=>fetch(base+"/api/reconstruct",{method:"POST",headers:{"Content-Type":"application/json","X-Recon-Input":"snapshot"},body:JSON.stringify(body)});
 for(const bad of [{url:snapshotURL,snapshot:snapHTML},{url:snapshotURL,snapshot:"",permissionConfirmed:true},{url:snapshotURL,snapshot:"x".repeat(512*1024+1),permissionConfirmed:true},{url:snapshotURL,snapshot:snapHTML,permissionConfirmed:true,modelEndpoint:"http://localhost"}]){
   const response=await postSnapshot(bad);assert.equal(response.status,400);
 }
 const response=await postSnapshot({url:snapshotURL,snapshot:snapHTML,permissionConfirmed:true});
 assert.equal(response.status,200);const snapshotResult=await response.json();
 assert.equal(snapshotResult.evidence.captureMode,"provided-rendered-snapshot");assert.equal(snapshotResult.spec.coverage.mode,"provided-rendered-snapshot");
 assert.equal(snapshotResult.spec.planning.mode,"deterministic");assert.equal(snapshotResult.evidence.title,"Rendered library");assert(!snapshotResult.html.includes("INJECTED"));
 assert.equal(snapshotResult.validation.status,"local-checks-passed",JSON.stringify(snapshotResult.validation));assert.equal(snapshotResult.evidence.routes.length,0);
 assert.deepEqual(snapshotResult.spec.extensions.checklist,["Read introduction","Review index"]);assert(!snapshotResult.html.includes("PRIVATE_PRESET"));assert(!snapshotResult.html.includes("PRIVATE_FORM_VALUE"));assert(snapshotResult.spec.interfaceLimits.some(x=>x.id==="fileInputs"&&x.count===1));assert(snapshotResult.spec.interfaceLimits.some(x=>x.id==="selectionControls"&&x.count===1));assert(snapshotResult.spec.interfaceLimits.some(x=>x.id==="rangeControls"&&x.count===1));assert(!JSON.stringify(snapshotResult).includes("PRIVATE_API_OPTION_SENTINEL"));
 console.log("PASS: permissioned snapshot API, no live source dependency, deterministic planning, strict input limits");
 const {catalogFixture}=await import("./fixtures/catalog-fixture.mjs");
 const catalogResponse=await postSnapshot({url:"https://fixture.invalid/catalog",snapshot:catalogFixture,permissionConfirmed:true});
 assert.equal(catalogResponse.status,200);
 const catalog=await catalogResponse.json();
 assert(catalog.spec.extensions.catalog);
 assert.equal(catalog.validation.status,"local-checks-passed",JSON.stringify(catalog.validation));
 assert(catalog.validation.checks.some(x=>x.name==="Catalog cart survives reload"&&x.passed));
 assert(!JSON.stringify(catalog).includes("PRIVATE_SORT_OPTION"));assert(!catalog.html.includes("987.65"));
 console.log("PASS: production snapshot API reconstructs public structured catalog, price/rating filter, cart and reload");

 const calculatorMarkup='<title>Calculator</title><main>'+[...Array.from({length:10},(_,i)=>String(i)),"+","-","*","/","="].map(x=>'<button>'+x+'</button>').join("")+'</main>';
 const calculatorResponse=await postSnapshot({url:"https://fixture.invalid/calculator",snapshot:calculatorMarkup,permissionConfirmed:true});
 assert.equal(calculatorResponse.status,200);
 const calculatorResult=await calculatorResponse.json();
 assert.deepEqual(calculatorResult.spec.workflowOrder,["calculator"]);
 assert.equal(calculatorResult.validation.status,"local-checks-passed",JSON.stringify(calculatorResult.validation));
 assert(calculatorResult.validation.checks.some(x=>x.name==="Arithmetic precedence"&&x.passed));
 console.log("PASS: production API emits working arithmetic-only runtime without relying on model or source code");
 const tableMarkup='<title>Sortable table</title><main><h1>Sortable table</h1><table><thead><tr><th><button>Item</button></th><th><button>Score</button></th><th>Category</th></tr></thead><tbody><tr><td><h3>PRIVATE_ROW_MARKER</h3><button>PRIVATE_ROW_CONTROL</button><a href="https://example.com/private">PRIVATE_ROW_LINK</a></td><td>9999</td><td>Original</td></tr><tr><td>OTHER_ROW_MARKER</td><td>4444</td><td>Original</td></tr></tbody></table></main>';
 const tableResponse=await postSnapshot({url:"https://fixture.invalid/table",snapshot:tableMarkup,permissionConfirmed:true});
 assert.equal(tableResponse.status,200);
 const tableResult=await tableResponse.json();
 assert.deepEqual(tableResult.spec.workflowOrder,["table"]);
 assert.deepEqual(tableResult.spec.extensions.tableColumns,[{label:"Item",sortable:true},{label:"Score",sortable:true},{label:"Category",sortable:false}]);
 assert.equal(tableResult.validation.status,"local-checks-passed",JSON.stringify(tableResult.validation));
 assert(!JSON.stringify(tableResult).includes("PRIVATE_ROW_MARKER"));
 assert(!JSON.stringify(tableResult).includes("OTHER_ROW_MARKER"));
 assert(!JSON.stringify(tableResult).includes("PRIVATE_ROW_CONTROL"));
 assert(!JSON.stringify(tableResult).includes("PRIVATE_ROW_LINK"));
 console.log("PASS: production API reconstructs sortable native table with synthetic rows only");
 const videoResponse=await postSnapshot({url:"https://fixture.invalid/video",snapshot:'<title>Video player</title><main><h1>Video player</h1><video controls width="320" height="180" src="https://media.invalid/private.webm"></video></main>',permissionConfirmed:true});
 assert.equal(videoResponse.status,200);
 const videoResult=await videoResponse.json();
 assert(videoResult.spec.extensions.videoPlayer);
 assert.equal(videoResult.validation.status,"local-checks-passed",JSON.stringify(videoResult.validation));
 assert(videoResult.validation.checks.some(x=>x.name==="Actual offline silent video playback"&&x.passed));
 assert(!JSON.stringify(videoResult).includes("media.invalid"));
 console.log("PASS: production snapshot API emits verified offline playable video without source media");
 const customVideo=await postSnapshot({url:"https://fixture.invalid/custom-video",snapshot:'<title>Video player</title><style>body{margin:0}main{max-width:960px;margin:0 auto;padding:16px}video{display:block;width:100%;aspect-ratio:16/9}</style><main><h1>Video player</h1><video src="https://media.invalid/protected.webm"></video><button>Play</button><button>Mute</button><input aria-label="Seek" type="range"></main>',permissionConfirmed:true});
 assert.equal(customVideo.status,200);const localVideo=await customVideo.json();assert(localVideo.spec.focusedVideo);assert.deepEqual(localVideo.spec.workflowOrder,["video"]);assert.equal(localVideo.validation.status,"local-checks-passed",JSON.stringify(localVideo.validation));assert(localVideo.validation.checks.some(x=>x.name==="Video timeline keyboard seek"&&x.passed));assert(!JSON.stringify(localVideo).includes("media.invalid"));
 console.log("PASS: custom video player recognized from a media element and real visible seek/control evidence; focused playback and source media exclusion");

 const docResponse=await postSnapshot({url:"https://fixture.invalid/documents",snapshot:'<title>Document editor</title><main><h1>Document editor</h1><button>New page</button><button>Add block</button><div contenteditable="true">PRIVATE_SOURCE_DOCUMENT</div></main>',permissionConfirmed:true});
 assert.equal(docResponse.status,200);const docResult=await docResponse.json();
 assert.deepEqual(docResult.spec.workflowOrder,["documents"]);
 assert.equal(docResult.validation.status,"local-checks-passed",JSON.stringify(docResult.validation));
 assert(!JSON.stringify(docResult).includes("PRIVATE_SOURCE_DOCUMENT"));
 console.log("PASS: production snapshot API delivers tested independent local document workspace");
 const inlineMarkup='<title>Block editor</title><style>main{max-width:650px;margin:0 auto}body{margin:20px}</style><main><h2 contenteditable="true">PRIVATE_INLINE_HEADING</h2><p contenteditable="true">PRIVATE_INLINE_BODY</p><div role="menu"><button role="menuitem">Text</button><button role="menuitem">Heading</button><button role="menuitem">Checklist</button></div></main>';
 const inlineResponse=await postSnapshot({url:"https://fixture.invalid/block-editor",snapshot:inlineMarkup,permissionConfirmed:true});
 assert.equal(inlineResponse.status,200);const inlineResult=await inlineResponse.json();
 assert.deepEqual(inlineResult.spec.workflowOrder,["block-editor"]);assert(inlineResult.spec.extensions.blockEditor);
 assert.equal(inlineResult.validation.status,"local-checks-passed",JSON.stringify(inlineResult.validation));
 assert(!JSON.stringify(inlineResult).includes("PRIVATE_INLINE_"));
 console.log("PASS: production snapshot API delivers standalone editable block toolbox, local JSON and privacy-safe output");



 const audioResponse=await postSnapshot({url:"https://fixture.invalid/audio-player",snapshot:'<title>Music player</title><main><h1>Music player</h1><button>Browse Files</button><input type="file" multiple accept="audio/*,.wav" hidden><button>Play</button><button>Next</button><input type="range"><audio src="https://media.invalid/protected.mp3"></audio><p>PRIVATE_FILENAME_SENTINEL</p></main>',permissionConfirmed:true});
 assert.equal(audioResponse.status,200);const audioResult=await audioResponse.json();
 assert.deepEqual(audioResult.spec.workflowOrder,["local-audio"]);assert.equal(audioResult.validation.status,"local-checks-passed",JSON.stringify(audioResult.validation));
 assert(!JSON.stringify(audioResult).includes("PRIVATE_FILENAME_SENTINEL"));assert(!JSON.stringify(audioResult).includes("media.invalid"));
 console.log("PASS: production snapshot API delivers local audio-file import, playback, seek, queue and no source media");
 const rideResponse=await postSnapshot({url:"https://fixture.invalid/ride",snapshot:'<title>Find a trip</title><main><h1>Find a trip</h1><input placeholder="Pickup location" value="PRIVATE_ROUTE_PICKUP"><input placeholder="Drop-off location" value="PRIVATE_ROUTE_DESTINATION"><button>Search</button><h2>PRIVATE_ROUTE_LABEL</h2><iframe src="https://maps.invalid/private-route"></iframe></main>',permissionConfirmed:true});
 assert.equal(rideResponse.status,200);const rideResult=await rideResponse.json();
 assert.deepEqual(rideResult.spec.workflowOrder,["ride"]);assert.equal(rideResult.validation.status,"local-checks-passed",JSON.stringify(rideResult.validation));
 assert(rideResult.validation.checks.some(x=>x.name==="Local simulated trip lifecycle"&&x.passed));assert(!JSON.stringify(rideResult).includes("PRIVATE_ROUTE_"));assert(!JSON.stringify(rideResult).includes("maps.invalid"));
 console.log("PASS: production snapshot API delivers independent simulation ride lifecycle without source locations, external map or bookings");
 const boardMarkup='<title>Kanban board</title><main><h1>Kanban board</h1><button>Add New Task</button><section><h2>To Do</h2><article><h3>UNIMPORTED_TASK</h3></article></section><section><h2>In Progress</h2></section><section><h2>Done</h2></section></main>';
 const boardResponse=await postSnapshot({url:"https://fixture.invalid/board",snapshot:boardMarkup,permissionConfirmed:true});
 assert.equal(boardResponse.status,200);
 const boardResult=await boardResponse.json();
 assert(boardResult.spec.extensions.kanban);assert(!boardResult.html.includes("UNIMPORTED_TASK"));assert(!JSON.stringify(boardResult.projectFiles).includes("UNIMPORTED_TASK"));
 assert.equal(boardResult.validation.status,"local-checks-passed",JSON.stringify(boardResult.validation));
 assert(boardResult.validation.checks.some(x=>x.name==="Kanban drag moves task"&&x.passed));
 console.log("PASS: production API recognizes Kanban and verifies real drag/status interaction");
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true});
 try{
  const page=await browser.newPage();
  await page.goto(base);await page.waitForURL("**/reconstruct");
  // Exercise the first-time path through the actual production UI, without
  // live source access, a model key, or a pre-created result.
  if(!process.env.RECON_SMOKE_URL){
   const calls=[];const track=req=>{if(req.url()===base+"/api/reconstruct"&&req.method()==="POST")calls.push({body:req.postDataJSON(),headers:req.headers()});};
   page.on("request",track);
   await page.getByRole("button",{name:"Fill bookstore URL"}).click();
   assert.equal(await page.getByLabel("Public website URL").inputValue(),"https://books.toscrape.com/");
   await page.getByRole("button",{name:"Fill task app URL"}).click();
   assert.equal(await page.getByLabel("Public website URL").inputValue(),"https://todomvc.com/examples/closure/");
   assert.equal(calls.length,0,"Choosing examples must not request a source");
   await page.getByLabel("Public website URL").fill("");
   await page.getByRole("button",{name:"Try built-in offline demo"}).click();
   await page.getByRole("heading",{name:"Local verification: local-checks-passed",exact:true}).waitFor({timeout:60000});
   assert(await page.getByText("Built-in demo: original synthetic HTML, processed locally. No website or model request was made.",{exact:true}).isVisible());
   assert.equal(calls.length,1);assert.equal(calls[0].headers["x-recon-input"],"snapshot");assert.equal(calls[0].body.url,"https://demo.invalid/reading");
   assert.equal(calls[0].body.permissionConfirmed,true);
   assert(await page.getByText(/Planner: deterministic/).isVisible());
   assert.equal(await page.getByLabel("Public website URL").inputValue(),"");
   const frame=page.frameLocator('iframe[title="Isolated functional prototype"]');
   await frame.getByLabel("Search").fill("Field notes");
   assert.equal(await frame.locator("article").count(),1);
   const demoDir=await mkdtemp(join(tmpdir(),"recon-first-run-")),demoOffline=await browser.newContext({offline:true,viewport:{width:390,height:844}});
   try{
    const transfer=page.waitForEvent("download");await page.getByRole("button",{name:"Download standalone HTML"}).click();
    const file=join(demoDir,"first-demo.html");await (await transfer).saveAs(file);
    const local=await demoOffline.newPage(),external=[];local.on("request",r=>{if(/^https?:/i.test(r.url()))external.push(r.url());});
    await local.goto(pathToFileURL(file).href);
    await local.getByLabel("Search").fill("Field notes");
    await local.getByRole("button",{name:"Save",exact:true}).click();
    await local.getByRole("checkbox",{name:"Choose a note"}).check();
    await local.reload();await local.getByRole("button",{name:"Saved",exact:true}).click();
    assert.equal(await local.locator("article h3").textContent(),"Field notes");
    assert(await local.getByRole("checkbox",{name:"Choose a note"}).isChecked());
    assert(await local.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    assert.deepEqual(external,[]);
   }finally{await demoOffline.close();await rm(demoDir,{recursive:true,force:true});}
   // Real production dashboard, deliberately interrupted transport and proxy
   // responses. A previous export stays explicitly labelled and downloadable.
   const priorTitle=await page.getByRole("region",{name:"Latest reconstruction result"}).locator("h2").textContent();
   const priorHtml=await page.locator("iframe").getAttribute("srcdoc");
   const api=base+"/api/reconstruct",alerts=page.locator("p[role=alert]");
   for(const [kind,expected] of [
     ["connection","Could not reach the local reconstruction server."],
     ["proxy","The local reconstruction server could not complete the request."],
     ["bad-json","The local server returned an incomplete or unexpected reconstruction."],
     ["wrong-shape","The local server returned an incomplete or unexpected reconstruction."],
     ["capacity","Reconstruction capacity reached. Try again later."]
   ]){
    const intercept=async route=>{
      if(kind==="connection")return route.abort("failed");
      if(kind==="proxy")return route.fulfill({status:502,contentType:"text/html",body:"<h1>PRIVATE_PROXY_SENTINEL</h1>"});
      if(kind==="bad-json")return route.fulfill({status:200,contentType:"application/json",body:'{"PRIVATE_PROXY_SENTINEL":'});
      if(kind==="wrong-shape")return route.fulfill({status:200,json:{status:"prototype",html:"PRIVATE_PROXY_SENTINEL",spec:{},evidence:{}}});
      return route.fulfill({status:429,json:{error:"Reconstruction capacity reached. Try again later."}});
    };
    await page.route(api,intercept,{times:1});
    await page.getByRole("button",{name:"Try built-in offline demo"}).click();
    await alerts.waitFor({timeout:10000});
    assert((await alerts.textContent()).includes(expected),kind+": "+await alerts.textContent());
    assert(!(await alerts.textContent()).includes("PRIVATE_PROXY_SENTINEL"));
    assert.equal(await page.getByRole("region",{name:"Previous reconstruction result"}).locator("h2").textContent(),priorTitle);
    assert.equal(await page.locator("iframe").getAttribute("srcdoc"),priorHtml);
    assert(await page.getByRole("button",{name:"Download standalone HTML"}).isEnabled());
    assert(await page.getByRole("button",{name:"Try built-in offline demo"}).isEnabled());
   }
   // Prove previous export really survived, rather than a stale button.
   const retainedDir=await mkdtemp(join(tmpdir(),"recon-retained-"));
   try{
    const transfer=page.waitForEvent("download");await page.getByRole("button",{name:"Download standalone HTML"}).click();
    const downloaded=join(retainedDir,"previous.html");await (await transfer).saveAs(downloaded);
    assert.equal(await readFile(downloaded,"utf8"),priorHtml);
   }finally{await rm(retainedDir,{recursive:true,force:true});}
   // New real successful run must replace the labelled previous result.
   await page.getByRole("button",{name:"Try built-in offline demo"}).click();
   await page.getByRole("region",{name:"Latest reconstruction result"}).waitFor({timeout:60000});
   assert(!(await alerts.isVisible()));
   await frame.getByLabel("Search").waitFor();
   assert.equal(await frame.getByLabel("Search").inputValue(),"","a new completed result starts with fresh preview state");
   assert.equal(calls.length,7,"one request per submitted demo even when transport fails");
   page.off("request",track);
   console.log("PASS: production UI recovers from connection failure, proxy HTML, malformed JSON, incomplete response and capacity errors; previous export retained and real retry succeeds");
   console.log("PASS: first-run offline sample through production UI, no model/source request, example URL fill only, real download and persistent offline state");
  }

  await page.getByLabel("Public website URL").fill("http://127.0.0.1");
  await page.getByRole("button",{name:"Reconstruct",exact:true}).click();
  await page.locator("p[role=alert]").waitFor();assert((await page.locator("p[role=alert]").textContent()).includes("Private"));
  console.log("PASS: production dashboard redirect, retired endpoints, private address, invalid JSON shape, oversized request, origin restriction, UI error");
  await page.getByText("Optional: use rendered HTML for a JavaScript-heavy site",{exact:true}).click();
  await page.getByLabel("Public website URL").fill(snapshotURL);
  await page.getByLabel("Rendered HTML file (512 KiB max)").setInputFiles({name:"rendered.html",mimeType:"text/html",buffer:Buffer.from(snapHTML)});
  await page.getByRole("checkbox",{name:"I have permission and confirm this is public, nonsensitive content."}).check();
  await page.getByRole("button",{name:"Reconstruct",exact:true}).click();
  await page.getByRole("region",{name:"Latest reconstruction result"}).waitFor({timeout:60000});
  assert(await page.getByRole("heading",{name:"Local verification: local-checks-passed",exact:true}).isVisible());
  assert(await page.getByRole("heading",{name:"Measured typography comparison"}).isVisible());
  assert(await page.getByRole("heading",{name:"Measured color comparison"}).isVisible());
  assert(await page.getByRole("heading",{name:"Observed source behaviors not reconstructed"}).isVisible());assert(await page.getByText("Partial functional coverage:",{exact:false}).isVisible());assert(await page.getByText("Source selection menus, listboxes or radio controls: 1",{exact:true}).isVisible());assert(await page.getByText("Source range or numeric controls: 1",{exact:true}).isVisible());
  assert(await page.getByRole("heading",{name:"Measured collection layout"}).isVisible());
  assert(await page.getByText("Desktop collection: 1 → 1", {exact:false}).isVisible());
  assert(await page.getByText("Provided snapshot: no live source requests or model calls. Original interactions remain unverified.",{exact:true}).isVisible());
  // Transfer the real downloaded file into a new offline Chromium session.
  // The destination includes spaces and non-ASCII characters, including on Windows.
  const exportDir=await mkdtemp(join(tmpdir(),"recon-transfer-"));
  const offline=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true});
  try{
   const folder=join(exportDir,"Offline café");
   await mkdir(folder);
   const target=join(folder,"Reading Room.html");
   const transferred=page.waitForEvent("download");
   await page.getByRole("button",{name:"Download standalone HTML"}).click();
   await (await transferred).saveAs(target);
   const exported=await readFile(target,"utf8");
   assert(!exported.includes("INJECTED"));
   const context=await offline.newContext({offline:true,viewport:{width:390,height:844}});
   const local=await context.newPage();
   const errors=[],outgoing=[];
   local.on("pageerror",error=>errors.push(error.message));
   local.on("request",req=>{if(/^https?:/i.test(req.url()))outgoing.push(req.url());});
   await local.goto(pathToFileURL(target).href);
   assert(await local.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   await local.getByLabel("Search").fill("Beta");
   assert.equal(await local.locator("article").count(),1);
   await local.getByRole("button",{name:"Save",exact:true}).click();
   const checklist=local.getByRole("checkbox",{name:"Review index"});
   assert(!(await local.getByRole("checkbox",{name:"Read introduction"}).isChecked()));
   await checklist.check();
   await local.getByRole("button",{name:"Saved",exact:true}).click();
   assert.equal(await local.locator("article h3").innerText(),"Beta");
   await local.reload();
   await local.getByRole("button",{name:"Saved",exact:true}).click();
   assert.equal(await local.locator("article h3").innerText(),"Beta");
   assert(await checklist.isChecked());
   assert.equal(await local.getByLabel("Checklist progress").textContent(),"1 of 2 completed");
   assert.deepEqual(errors,[]);
   assert.deepEqual(outgoing,[]);
   console.log("PASS: actual snapshot download transferred to separate offline browser, mobile search and checklist reload persistence, Unicode/spaced path, no outbound HTTP(S)");
  }finally{await offline.close();await rm(exportDir,{recursive:true,force:true});}
  // Transfer the actual editable ZIP and run its own dependency-free server
  // from a new directory, not the application's preview or server.
  const projectDir=await mkdtemp(join(tmpdir(),"recon-editable-"));
  let projectServer,projectStopped;
  try{
   const downloaded=page.waitForEvent("download");await page.getByRole("button",{name:"Download editable project ZIP"}).click();
   const archive=join(projectDir,"project.zip");await (await downloaded).saveAs(archive);
   const files=unzipSync(new Uint8Array(await readFile(archive)));
   assert.equal(strFromU8(files["LICENSE"]),(await readFile(new URL("../LICENSE",import.meta.url),"utf8")).replace(/\r\n/g,"\n"));
   assert.deepEqual(Object.keys(files).sort(),["LICENSE","README.md","app.js","data.js","index.html","server.mjs","styles.css"]);
   for(const [name,bytes] of Object.entries(files)){assert(!strFromU8(bytes).includes("PRIVATE_FORM_VALUE"));await writeFile(join(projectDir,name),bytes);}
   const portProbe=createServer();await new Promise(r=>portProbe.listen(0,"127.0.0.1",r));const projectPort=portProbe.address().port;await new Promise(r=>portProbe.close(r));
   const projectOrigin="http://127.0.0.1:"+projectPort;
   projectServer=spawn(process.execPath,[join(projectDir,"server.mjs"),String(projectPort)],{cwd:projectDir,stdio:"ignore"});
   projectStopped=new Promise(r=>projectServer.once("close",r));
   let ready=false;for(let i=0;i<100;i++){try{ready=(await fetch(projectOrigin)).ok;if(ready)break;}catch{}await new Promise(r=>setTimeout(r,80));}
   assert(ready,"Exported project server failed to start");
   for(const path of ["/server.mjs","/README.md","/LICENSE","/project.zip","/../package.json"])assert.equal((await fetch(projectOrigin+path)).status,404);
   assert.equal((await fetch(projectOrigin,{method:"POST"})).status,405);
   const projectContext=await browser.newContext({viewport:{width:390,height:844}});
   try{
    const external=[],errors=[];
    await projectContext.route("**/*",route=>{if(route.request().url().startsWith(projectOrigin+"/"))return route.continue();external.push(route.request().url());return route.abort();});
    const editable=await projectContext.newPage();editable.on("pageerror",err=>errors.push(err.message));
    await editable.goto(projectOrigin);await editable.getByLabel("Search").fill("Beta");
    await editable.getByRole("button",{name:"Save",exact:true}).click();await editable.reload();
    await editable.getByRole("button",{name:"Saved",exact:true}).click();assert(await editable.getByRole("heading",{name:"Beta",exact:true}).isVisible());
    // Modify the actual generated data file, then reload and exercise the changed app.
    const data=join(projectDir,"data.js");await writeFile(data,(await readFile(data,"utf8")).replaceAll('"Beta"','"Edited Beta"'));
    await editable.reload();await editable.getByLabel("Search").fill("Edited Beta");
    assert(await editable.getByRole("heading",{name:"Edited Beta",exact:true}).isVisible());
    assert(await editable.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
   }finally{await projectContext.close();}
   console.log("PASS: editable ZIP downloaded, extracted, dependency-free server, allowlisted paths, working local interactions and editable data");
  }finally{if(projectServer?.exitCode===null)projectServer.kill("SIGTERM");if(projectStopped)await projectStopped;await rm(projectDir,{recursive:true,force:true});}
  await page.getByRole("button",{name:"Use URL only instead"}).click();
  assert.equal(await page.getByLabel("Rendered HTML file (512 KiB max)").inputValue(),"");
  console.log("PASS: production dashboard snapshot upload, consent, result and reset");
  // A genuine dashboard snapshot upload must be usable in the isolated
  // preview, and the downloaded standalone must persist its own changes.
  await page.getByLabel("Public website URL").fill("https://fixture.invalid/documents-ui");
  await page.getByLabel("Rendered HTML file (512 KiB max)").setInputFiles({name:"editor.html",mimeType:"text/html",buffer:Buffer.from('<title>Document editor</title><main><h1>Document editor</h1><button>New page</button><button>Add block</button><div contenteditable="true">PRIVATE_SOURCE_DOCUMENT</div></main>')});
  await page.getByRole("checkbox",{name:"I have permission and confirm this is public, nonsensitive content."}).check();
  const docReply=page.waitForResponse(r=>r.url()===base+"/api/reconstruct"&&r.request().method()==="POST");
  await page.getByRole("button",{name:"Reconstruct",exact:true}).click();
  assert.equal((await docReply).status(),200,"Document dashboard reconstruction request must succeed");
  await page.getByRole("heading",{name:"Document editor · content prototype",exact:true}).waitFor({timeout:60000});
  assert(await page.getByRole("heading",{name:"Local verification: local-checks-passed",exact:true}).isVisible());
  const documentFrame=page.frameLocator("iframe");
  await documentFrame.getByLabel("Page title").fill("Temporary preview");
  await documentFrame.getByRole("button",{name:"Save page title",exact:true}).click();
  assert(await documentFrame.getByRole("heading",{name:"Temporary preview",exact:true}).isVisible());
  assert(await documentFrame.getByText("Changed in this temporary preview.",{exact:false}).isVisible());
  const docDir=await mkdtemp(join(tmpdir(),"recon-doc-file-")),docOffline=await browser.newContext({offline:true,viewport:{width:390,height:844}});
  try{
   const transfer=page.waitForEvent("download");await page.getByRole("button",{name:"Download standalone HTML"}).click();
   const file=join(docDir,"Document workspace.html");await (await transfer).saveAs(file);
   assert(!(await readFile(file,"utf8")).includes("PRIVATE_SOURCE_DOCUMENT"));
   const local=await docOffline.newPage(),outgoing=[],errors=[];
   local.on("request",r=>{if(/^https?:/i.test(r.url()))outgoing.push(r.url());});local.on("pageerror",e=>errors.push(e.message));
   await local.goto(pathToFileURL(file).href);
   assert.equal(await local.getByLabel("Page title").inputValue(),"Untitled page");
   await local.getByLabel("Page title").fill("Offline notebook");await local.getByRole("button",{name:"Save page title",exact:true}).click();
   await local.getByRole("button",{name:"Add paragraph block",exact:true}).click();
   await local.getByLabel("Block 1 text").fill("Offline content");await local.getByRole("button",{name:"Save block 1",exact:true}).click();
   await local.reload();assert.equal(await local.getByLabel("Page title").inputValue(),"Offline notebook");assert.equal(await local.getByLabel("Block 1 text").inputValue(),"Offline content");
   assert(await local.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.deepEqual(outgoing,[]);assert.deepEqual(errors,[]);
  }finally{await docOffline.close();await rm(docDir,{recursive:true,force:true});}
  await page.getByRole("button",{name:"Use URL only instead"}).click();
  console.log("PASS: real dashboard document preview, downloaded standalone offline file, and reload persistence");
  // Optional separate real-world smoke test; no model usage or automated arbitrary crawling.
  if(process.env.RECON_SMOKE_URL){
   await page.getByLabel("Public website URL").fill(process.env.RECON_SMOKE_URL);
   await page.getByRole("button",{name:"Reconstruct",exact:true}).click();
   const download=page.getByRole("button",{name:"Download standalone HTML"});
   await Promise.race([page.locator("p[role=alert]").waitFor({timeout:60000}),page.getByRole("region",{name:"Latest reconstruction result"}).waitFor({timeout:60000})]);
   if(await page.locator("p[role=alert]").isVisible())throw Error("Public URL smoke failed: "+await page.locator("p[role=alert]").textContent());
   assert.equal(await page.locator("iframe").count(),1);
   const verification=page.getByRole("heading",{name:/Local verification:/});
   const detail=await verification.locator("..").innerText();
   if(process.env.RECON_EXPECT_SHELL==="1"){
    assert(await page.getByText(/Limited source coverage: possible client-rendered interface/).isVisible(),"Possible client shell not reported");
    console.log("PASS: partial dynamic source reported separately from local browser checks");
    await page.getByText("Experimental: isolated inline JavaScript rendering",{exact:true}).click();
    await page.getByRole("checkbox",{name:"I have permission to execute source inline scripts in the isolated renderer."}).check();
    await page.getByRole("button",{name:"Reconstruct",exact:true}).click();
    await page.getByText("Isolated inline rendering is disabled by the operator. Static evidence retained.",{exact:true}).waitFor({timeout:60000});
    console.log("PASS: operator-disabled rendering explicitly falls back to static evidence on a live client shell");
   }else assert(await page.getByRole("heading",{name:"Local verification: local-checks-passed",exact:true}).isVisible(),detail);
   if(process.env.RECON_REQUIRE_STYLES==="1"){
    const adaptation=await page.getByText(/Visual adaptation:/).innerText();
    const count=Number(adaptation.match(/(\d+) linked source stylesheet/)?.[1]);
    assert(Number.isInteger(count)&&count>=1&&count<=6,"Expected 1–6 observed stylesheets, got "+adaptation);
    console.log("PASS: observed "+count+" live source stylesheets within the expanded six-sheet bound");
   }
   if(process.env.RECON_REQUIRE_COLLECTION==="1"){
    assert(await page.getByRole("heading",{name:"Measured collection layout"}).isVisible(),"No collection geometry observation");
    assert(await page.getByText("Desktop collection: 1 → 1",{exact:false}).isVisible(),"Desktop row count did not match");
    assert(await page.getByText("Mobile collection: 1 → 1",{exact:false}).isVisible(),"Mobile row count did not match");
    console.log("PASS: measured live source and independent generated collection columns at desktop and mobile");
   }
   if(process.env.RECON_REQUIRE_ROUTES==="1"){assert(await page.getByText("Observed page navigation",{exact:false}).isVisible(),"No observed-route verification");assert(await page.getByText("Return from observed page",{exact:false}).isVisible());}
   if(process.env.RECON_SMOKE_PROFILE)assert(await page.getByRole("heading",{name:new RegExp(" · "+process.env.RECON_SMOKE_PROFILE+" prototype$")}).isVisible(),"Incorrect profile for smoke site");
   if(process.env.RECON_EXPECT_SHELL!=="1"){
    const temp=await mkdtemp(join(tmpdir(),"reconstruction-export-"));
    const context=await browser.newContext({offline:true});
    try{
     const transferred=page.waitForEvent("download");await download.click();
     const file=join(temp,"standalone.html");await (await transferred).saveAs(file);
     const local=await context.newPage();await local.goto(pathToFileURL(file).href);
     if(process.env.RECON_EXPECT_ROUTE_COLLECTION==="1"){
      const spec=JSON.parse(await local.locator("#spec").textContent()),route=spec.routes.find(r=>r.records?.length);
      assert(route,"Observed secondary-page collection missing from live export");
      assert(await page.getByText("Save and filter secondary-page labels",{exact:false}).isVisible());
      await local.locator('button[data-route="'+route.id+'"]').click();
      const region=local.getByRole("region",{name:"Observed page records"}),label=route.records[0].label;
      await local.getByLabel("Search this page").fill(label);
      assert(await region.getByRole("heading",{name:label,exact:true}).first().isVisible());
      await region.getByRole("button",{name:"Save label: "+label,exact:true}).first().click();
      await local.getByRole("button",{name:"Saved route items"}).click();assert.equal(await region.locator("article").count(),1);
      await local.reload();await local.locator('button[data-route="'+route.id+'"]').click();await local.getByRole("button",{name:"Saved route items"}).click();
      assert.equal(await region.locator("article").count(),1);assert(await region.getByRole("heading",{name:label,exact:true}).isVisible());
      await region.getByRole("button",{name:"Remove saved label: "+label,exact:true}).click();assert.equal(await region.locator("article").count(),0);
      await local.getByRole("button",{name:"Return to prototype"}).click();
      console.log("PASS: live linked page independently reconstructed, offline search, save, reload and remove");
     }
     if(process.env.RECON_EXPECT_KANBAN==="1"){
      const todo=local.getByRole("region",{name:"To do column"}),progress=local.getByRole("region",{name:"In progress column"}),done=local.getByRole("region",{name:"Done column"});
      assert(await todo.isVisible()&&await progress.isVisible()&&await done.isVisible());
      const sourcePalette=JSON.parse(await local.locator("#spec").textContent()).paletteReference;
      assert(sourcePalette.background&&sourcePalette.navigation,"Live board palette evidence missing");
      const generatedPalette=await local.evaluate(()=>({body:getComputedStyle(document.body).backgroundColor,nav:getComputedStyle(document.querySelector("aside")).backgroundColor}));
      assert.equal(colorHex(generatedPalette.body),sourcePalette.background);
      assert.equal(colorHex(generatedPalette.nav),sourcePalette.navigation);
      assert(await page.getByRole("heading",{name:"Measured color comparison"}).isVisible());

      assert.equal(await local.locator("article").count(),0);
      await local.getByLabel("New task").fill("Build the demo");await local.getByRole("button",{name:"Add task"}).click();
      const card=todo.locator("article").filter({has:local.getByRole("heading",{name:"Build the demo",exact:true})});
      assert.equal(await card.count(),1);await card.dragTo(progress);
      const status=local.getByLabel("Task status: Build the demo");
      assert.equal(await status.inputValue(),"In progress");assert.equal(await progress.locator("article").count(),1);
      await status.selectOption("Done");assert.equal(await done.locator("article").count(),1);
      await local.reload();assert.equal(await status.inputValue(),"Done");
      assert.equal(await done.locator("article").count(),1);
      await local.setViewportSize({width:390,height:844});assert(await local.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await done.getByRole("button",{name:"Delete",exact:true}).click();await local.reload();assert.equal(await local.locator("article").count(),0);
      console.log("PASS: live Kanban URL, offline task creation, drag, accessible status move, reload, mobile layout and delete");
     }else if(process.env.RECON_EXPECT_TABLE==="1"){
      const section=local.getByRole("region",{name:"Local data table"}),columns=section.getByRole("columnheader");
      assert(await section.isVisible());assert(await columns.count()>=3);
      assert(await section.getByText(/Every row is synthetic/).isVisible());
      const sort=section.getByRole("button",{name:"Sort by Favorite Number",exact:true});
      const values=()=>section.locator("tbody tr").evaluateAll(rows=>rows.map(row=>Number(row.cells[row.cells.length-1].textContent)));
      await sort.click();const asc=await values();assert.deepEqual(asc,[...asc].sort((a,b)=>a-b));
      await sort.press("Enter");assert.deepEqual(await values(),[...asc].reverse());
      assert.equal(await section.getByRole("button",{name:"Sort by Address",exact:true}).count(),0);
      await section.getByLabel("Filter example rows").fill(String(asc[0]));assert.equal(await section.locator("tbody tr").count(),1);
      console.log("PASS: public sortable table URL, synthetic numeric sorting by button and keyboard, row filter, nonsortable column preserved");
     }else if(process.env.RECON_EXPECT_CATALOG==="1"){
      assert(await page.getByText("Desktop collection: 4 → 4",{exact:false}).isVisible(),"Live desktop catalog column count differs");
      assert(await page.getByText("Mobile collection: 2 → 2",{exact:false}).isVisible(),"Live mobile catalog column count differs");
      const localSpec=JSON.parse(await local.locator("#spec").textContent());
      assert(localSpec.content.records.length>=10,"Live catalog cards were not observed");
      const product=localSpec.content.records.find(x=>x.label.startsWith("A Light in the"));
      assert(product,"Known public demo book label missing");
      const liveProjectTransfer=page.waitForEvent("download");await page.getByRole("button",{name:"Download editable project ZIP"}).click();
      const liveProjectFile=join(temp,"catalog-project.zip");await (await liveProjectTransfer).saveAs(liveProjectFile);
      const liveProject=unzipSync(new Uint8Array(await readFile(liveProjectFile)));
      assert.deepEqual(Object.keys(liveProject).sort(),["LICENSE","README.md","app.js","data.js","index.html","server.mjs","styles.css"]);
      assert.equal(strFromU8(liveProject["LICENSE"]),(await readFile(new URL("../LICENSE",import.meta.url),"utf8")).replace(/\r\n/g,"\n"));
      assert(strFromU8(liveProject["data.js"]).includes(product.label),"Live catalog label missing from editable project");

      assert(await local.getByText(/All prices are synthetic demo prices/).isVisible());
      await local.getByLabel("Search").fill(product.label);
      const card=local.locator("article").filter({has:local.getByRole("heading",{name:product.label,exact:true})});
      await card.getByRole("button",{name:"Open details"}).click();
      await local.getByRole("button",{name:"Add to cart"}).click();
      await local.reload();await local.getByRole("button",{name:"Cart (1)",exact:true}).click();
      assert(await local.getByRole("heading",{name:product.label,exact:true}).isVisible());
      assert(await local.getByText("Cart subtotal · $"+product.demoPrice).isVisible());
      await local.getByRole("button",{name:"Place demo order"}).click();
      assert(await local.getByText("Demo order 1 saved locally. No payment made.").isVisible());
      await local.getByRole("button",{name:"Browse",exact:true}).click();
      console.log("PASS: actual public catalog label through direct URL, search/detail, offline cart reload and simulated order");
     }
     if(process.env.RECON_EXPECT_DISCLOSURE==="1"){
      const faq=local.getByRole("region",{name:"Observed FAQ topics"}),topics=faq.locator("details");
      assert.equal(await topics.count(),4,"Expected four independent public FAQ topic labels");
      assert(await topics.getByText("Is there free parking on holidays?",{exact:true}).isVisible());
      assert.equal(await topics.evaluateAll(nodes=>nodes.filter(x=>x.open).length),0);
      await topics.nth(0).locator("summary").press("Enter");await topics.nth(1).locator("summary").press("Space");
      assert(await topics.nth(0).evaluate(x=>x.open)&&await topics.nth(1).evaluate(x=>x.open));
      assert(await topics.nth(0).getByText("Independent local disclosure. Original answer not imported.",{exact:true}).isVisible());
      await topics.nth(0).locator("summary").click();assert(!(await topics.nth(0).evaluate(x=>x.open))&&await topics.nth(1).evaluate(x=>x.open));
      await local.setViewportSize({width:390,height:844});assert(await local.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      console.log("PASS: public FAQ direct URL, four observed labels, independent click/keyboard disclosures, no imported answers");
     }
     if(process.env.RECON_EXPECT_TABS==="1"){
      const tabs=local.getByRole("tablist",{name:"Observed tabs"}).getByRole("tab");
      assert(await tabs.count()>=3);
      await tabs.nth(1).click();assert.equal(await tabs.nth(1).getAttribute("aria-selected"),"true");
      assert.equal(await local.getByRole("tabpanel").count(),1);
      await tabs.nth(1).press("Home");assert.equal(await tabs.first().getAttribute("aria-selected"),"true");
      await tabs.first().press("ArrowLeft");assert.equal(await tabs.last().getAttribute("aria-selected"),"true");
      assert(await tabs.last().evaluate(e=>document.activeElement===e));
      console.log("PASS: public ARIA tabs reconstructed with offline click and keyboard navigation; original panels not imported");
     }
     if(process.env.RECON_EXPECT_CALCULATOR==="1"){
      const calc=local.getByRole("region",{name:"Basic calculator"});
      assert(await calc.isVisible());assert.equal(await local.getByLabel("Search").count(),0);
      for(const label of ["2","Add","3","Multiply","4","Equals"])await calc.getByRole("button",{name:label,exact:true}).click();
      assert.equal(await calc.getByLabel("Calculator display").textContent(),"14");
      await calc.getByRole("button",{name:"Clear",exact:true}).click();await calc.focus();
      for(const key of ["7","/","0","Enter"])await calc.press(key);
      assert.equal(await calc.getByLabel("Calculator display").textContent(),"Cannot divide by zero");
      console.log("PASS: public calculator direct URL, independent offline arithmetic, keyboard and error handling");
     }else      if(process.env.RECON_EXPECT_TODO==="1"){
      assert.equal(await local.locator("article").count(),0,"Task list must start without imported or synthetic tasks");
      for(const title of ["Review notes","Make tea"]){await local.getByLabel("New task").fill(title);await local.getByRole("button",{name:"Add task"}).click();}
      await local.getByRole("checkbox",{name:"Complete task: Review notes"}).check();
      await local.getByRole("button",{name:"Completed tasks",exact:true}).click();
      assert.deepEqual(await local.locator("article h3").allTextContents(),["Review notes"]);
      await local.reload();
      assert(await local.getByRole("checkbox",{name:"Complete task: Review notes"}).isChecked());
      await local.getByRole("button",{name:"Clear completed"}).click();
      assert.deepEqual(await local.locator("article h3").allTextContents(),["Make tea"]);
      await local.reload();assert.deepEqual(await local.locator("article h3").allTextContents(),["Make tea"]);
      console.log("PASS: public task app reconstructed as independent offline task list; creation, completion, filtering, deletion and reload verified");
     }else if(process.env.RECON_EXPECT_KANBAN!=="1"){
      // Kanban already verifies persistence and deletion. Its empty final board has no Save button.
      await local.getByRole("button",{name:"Save",exact:true}).first().click();
      await local.getByRole("button",{name:"Saved",exact:true}).click();
     assert.equal(await local.locator("article").count(),1);
     await local.reload();await local.getByRole("button",{name:"Saved",exact:true}).click();
     assert.equal(await local.locator("article").count(),1);
     console.log("PASS: downloaded HTML runs offline and saved items persist across reload");
     }
    }finally{await context.close();await rm(temp,{recursive:true,force:true});}
   }
   console.log("PASS: public URL returned preview; source parity requires separate verification");
  }
 }finally{await browser.close();}
}finally{
 if(server.exitCode===null&&server.signalCode===null)server.kill("SIGTERM");
 await stopped;
}

// Keep the social and grouped-disclosure holdouts in a separate production process: the previous
// end-to-end suite already consumes the 20-job rolling admission budget.
// Do not change or bypass the production limit to make a longer suite pass.
const socialProbe=createServer();await new Promise(r=>socialProbe.listen(0,"127.0.0.1",r));
const socialPort=socialProbe.address().port;await new Promise(r=>socialProbe.close(r));
const socialBase="http://127.0.0.1:"+socialPort;
const socialServer=spawn(process.execPath,["node_modules/next/dist/bin/next","start","--hostname","127.0.0.1","--port",String(socialPort)],{env:{...process.env,RECON_MODEL_ENABLED:"0",RECON_DYNAMIC_ENABLED:"0",RECON_CHROMIUM_PATH:process.env.CHROMIUM_PATH||process.env.RECON_CHROMIUM_PATH||""},stdio:["ignore","pipe","pipe"]});
const socialStopped=new Promise(r=>socialServer.once("close",r));let socialLog="";socialServer.stdout.on("data",x=>socialLog+=x);socialServer.stderr.on("data",x=>socialLog+=x);
try{
 for(let i=0;;i++){if(socialServer.exitCode!==null||socialServer.signalCode!==null||i===200)throw Error("Social production server startup failed: "+socialLog);try{await fetch(socialBase,{redirect:"manual"});break;}catch{await new Promise(r=>setTimeout(r,100));}}
 const postSnapshot=body=>fetch(socialBase+"/api/reconstruct",{method:"POST",headers:{"Content-Type":"application/json","X-Recon-Input":"snapshot"},body:JSON.stringify(body)});
 const socialMarkup='<title>Feed</title><nav><a href="/">Feed</a><a href="/compose">Compose</a><a href="/profile/PRIVATE_SOCIAL_ID">Profile</a></nav><main>'+[1,2].map(n=>'<article><h2>PRIVATE_SOCIAL_AUTHOR_'+n+'</h2><p>PRIVATE_SOCIAL_BODY</p><button>Like</button><button>Bookmark</button><button>Repost</button><a href="/post/PRIVATE_SOCIAL_ID">Reply to this post</a></article>').join('')+'</main>';
 const socialResponse=await postSnapshot({url:"https://fixture.invalid/social",snapshot:socialMarkup,permissionConfirmed:true});
 assert.equal(socialResponse.status,200);const socialResult=await socialResponse.json();
 assert(isDashboardResult(socialResult),"Social result must pass the actual dashboard decoder");assert.deepEqual(socialResult.spec.workflowOrder,["social"]);assert.equal(socialResult.validation.status,"local-checks-passed",JSON.stringify(socialResult.validation));
 assert(!JSON.stringify(socialResult).includes("PRIVATE_SOCIAL_"));assert(socialResult.validation.checks.some(x=>x.name==="Composed post survives reload"&&x.passed));
 console.log("PASS: production snapshot API delivers local social engagement, composition, reload and privacy-safe dashboard result");
 const groupResponse=await postSnapshot({url:"https://fixture.invalid/accordion",permissionConfirmed:true,snapshot:'<title>Accordion</title><main><h1>Accordion</h1><details name="PRIVATE_API_GROUP" open><summary>First topic</summary><p>PRIVATE_API_ANSWER</p></details><details name="PRIVATE_API_GROUP"><summary>Second topic</summary><p>PRIVATE_API_ANSWER_TWO</p></details></main>'});
 assert.equal(groupResponse.status,200);const exclusive=await groupResponse.json();
 assert.equal(exclusive.spec.extensions.disclosureExclusive,true);
 assert.deepEqual(exclusive.spec.workflowOrder,["help"]);assert.deepEqual(exclusive.spec.extensions.disclosures,["First topic","Second topic"]);
 assert.equal(exclusive.validation.status,"local-checks-passed",JSON.stringify(exclusive.validation));
 assert(exclusive.validation.checks.some(c=>c.name==="Exclusive keyboard disclosure activation"&&c.passed));
 assert(!JSON.stringify(exclusive).includes("PRIVATE_API_"));
 console.log("PASS: production snapshot API preserves exclusive disclosure behavior, no source body or group identifier");
 const verticalMarkup='<title>Vertical tabs</title><style>[role=tablist]{display:flex;flex-direction:column;width:108px}</style><main><h1>Vertical tabs</h1><div role="tablist" aria-orientation="vertical"><button role="tab" id="PRIVATE_A" aria-controls="PRIVATE_P1">Overview</button><button role="tab" id="PRIVATE_B" aria-controls="PRIVATE_P2" disabled>Unavailable</button><button role="tab" id="PRIVATE_C" aria-controls="PRIVATE_P3">Examples</button></div><section id="PRIVATE_P1" role="tabpanel" aria-labelledby="PRIVATE_A"><h3>PRIVATE_BODY_A</h3></section><section id="PRIVATE_P2" role="tabpanel" aria-labelledby="PRIVATE_B"><h3>PRIVATE_BODY_B</h3></section><section id="PRIVATE_P3" role="tabpanel" aria-labelledby="PRIVATE_C"><h3>PRIVATE_BODY_C</h3></section></main>';
 const verticalResponse=await postSnapshot({url:"https://fixture.invalid/tabs",permissionConfirmed:true,snapshot:verticalMarkup});
 assert.equal(verticalResponse.status,200);const vertical=await verticalResponse.json();
 assert(isDashboardResult(vertical));assert.deepEqual(vertical.spec.workflowOrder,["tabs"]);assert.equal(vertical.spec.extensions.tabOrientation,"vertical");assert.deepEqual(vertical.spec.extensions.disabledTabIndices,[1]);assert.equal(vertical.spec.extensions.tabWidth,108);
 assert.equal(vertical.validation.status,"local-checks-passed",JSON.stringify(vertical.validation));assert(vertical.validation.checks.some(c=>c.name==="Disabled tabs cannot be activated"&&c.passed));assert(!JSON.stringify(vertical).includes("PRIVATE_"));
 console.log("PASS: production snapshot API vertical tabs with disabled control, numeric layout and no original panels");
 const rangeResponse=await postSnapshot({url:"https://fixture.invalid/range",permissionConfirmed:true,snapshot:'<title>Range</title><main><h1>Range</h1><label for="PRIVATE_RANGE">Example range</label><input id="PRIVATE_RANGE" name="PRIVATE_FIELD" type="range" min="0" max="5" step=".5" value="4.5" style="width:100%"></main>'});
 assert.equal(rangeResponse.status,200);const range=await rangeResponse.json();
 assert(isDashboardResult(range));assert.deepEqual(range.spec.workflowOrder,["native-range"]);assert.equal(range.spec.extensions.nativeRange.step,.5);
 assert.equal(range.validation.status,"local-checks-passed",JSON.stringify(range.validation));assert(range.validation.checks.some(c=>c.name==="Native range keyboard respects step"&&c.passed));assert(!JSON.stringify(range).includes("PRIVATE_RANGE")&&!JSON.stringify(range).includes("PRIVATE_FIELD"));
 console.log("PASS: production snapshot API native range with public step and bounds, no source state or identifiers");
 const selectResponse=await postSnapshot({url:"https://fixture.invalid/select",permissionConfirmed:true,snapshot:'<title>Select</title><main><h1>Select</h1><select aria-label="Example select"><option value="PRIVATE_SELECT_VALUE">PRIVATE_OPTION_A</option><option disabled>PRIVATE_OPTION_B</option><option selected>PRIVATE_OPTION_C</option></select></main>'});
 assert.equal(selectResponse.status,200);const select=await selectResponse.json();
 assert(isDashboardResult(select));assert.deepEqual(select.spec.workflowOrder,["native-select"]);assert.deepEqual(select.spec.extensions.nativeSelect.disabled,[1]);
 assert.equal(select.validation.status,"local-checks-passed",JSON.stringify(select.validation));assert(select.validation.checks.some(c=>c.name==="Native select keyboard skips disabled choices"&&c.passed));assert(!JSON.stringify(select).includes("PRIVATE_"));
 console.log("PASS: production snapshot API native selection with synthetic choices, no source option labels, values or state");
 // All five preceding successful jobs count toward the unchanged limit.
 const denyPrivate=()=>fetch(socialBase+"/api/reconstruct",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({url:"http://127.0.0.1"})});
 for(let i=0;i<15;i++){const r=await denyPrivate();assert.equal(r.status,400);assert.match(await r.text(),/Private or special-use/);}
 const capped=await denyPrivate();assert.equal(capped.status,429);assert.equal(capped.headers.get("Retry-After"),"60");
 console.log("PASS: real production 20-job rolling limit preserved; isolated social/disclosure verification does not weaken admission");
}finally{if(socialServer.exitCode===null&&socialServer.signalCode===null)socialServer.kill("SIGTERM");await socialStopped;}
