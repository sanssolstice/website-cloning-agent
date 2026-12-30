// Independently authored MIT offline-music-player single-file source.
// Only source code and license, never remote music, are fetched. All playback
// uses a synthetic non-musical PCM test signal, no external network.
import {readFile} from "node:fs/promises";
import {resolve} from "node:path";
import {createHash} from "node:crypto";
import assert from "node:assert/strict";
import {chromium} from "playwright";
import {captureRenderedSnapshot} from "../lib/reconstruction/capture.mjs";
import {planReconstruction} from "../lib/reconstruction/model.mjs";
import {renderStandalone} from "../lib/reconstruction/runtime.mjs";
import {verifyStandalone} from "../lib/reconstruction/verify.mjs";
import {testAudioFile} from "../lib/reconstruction/test-audio.mjs";
const dir=process.argv[2];if(!dir)throw Error("Supply exact pinned standalone HTML and license");
const hashes={"standalone.html":"f051dea4c092807f7732fb0cdcd1960120c932d4ebd4ee0135bc2a5d2dfb1e4f","LICENSE":"3ab7fadb1561680dbb1dc7e19a5afcdabd25bc5a586ab720421a25506915fa6b"};
const files={};
for(const [name,hash] of Object.entries(hashes)){const b=await readFile(resolve(dir,name));assert.equal(createHash("sha256").update(b).digest("hex"),hash);files[name]=b.toString();}
assert.match(files.LICENSE,/MIT License/);
const origin="https://independent-audio.invalid/",cloneOrigin="https://independent-audio-clone.invalid/";
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined});
const errors=[],blocked=[];
const metrics=(p,selector)=>p.locator(selector).evaluate(n=>{const r=n.getBoundingClientRect();return {viewport:innerWidth,left:Math.round(r.x),width:Math.round(r.width),top:Math.round(r.y+scrollY),background:getComputedStyle(n).backgroundColor,bodyWidth:document.documentElement.scrollWidth};});
const payload=[testAudioFile("Signal A.wav",220),testAudioFile("Signal B.wav",330)];
let context,cloneContext;
try{
 context=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:"block"});
 await context.route("**/*",r=>r.request().url()===origin?r.fulfill({body:files["standalone.html"],contentType:"text/html",headers:{"Content-Security-Policy":"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; media-src blob:; img-src data: blob:; connect-src 'none'; base-uri 'none'; form-action 'none'"}}):(blocked.push(r.request().url()),r.abort()));
 const source=await context.newPage();source.on("pageerror",e=>errors.push(e.message));await source.goto(origin);
 const desktop=await metrics(source,".player-container");await source.setViewportSize({width:390,height:844});const mobile=await metrics(source,".player-container");await source.setViewportSize({width:1440,height:900});
 const markup=await source.content();
 await source.locator("#fileInput").setInputFiles(payload);
 await source.waitForFunction(()=>document.querySelector("#audioPlayer").duration>=10);
 assert.equal(await source.locator(".playlist-item").count(),2);
 await source.locator("#playPauseBtn").click();await source.waitForFunction(()=>!document.querySelector("#audioPlayer").paused&&document.querySelector("#audioPlayer").currentTime>0.05);
 await source.locator("#playPauseBtn").click();assert(await source.locator("#audioPlayer").evaluate(n=>n.paused));
 const progress=await source.locator("#progressBar").boundingBox();await source.mouse.click(progress.x+progress.width/2,progress.y+progress.height/2);await source.waitForFunction(()=>Math.abs(document.querySelector("#audioPlayer").currentTime-6)<.3);
 await source.locator("#volumeSlider").evaluate(n=>{n.value=25;n.dispatchEvent(new Event("input",{bubbles:true}));});assert(Math.abs(await source.locator("#audioPlayer").evaluate(n=>n.volume)-.25)<.01);
 await source.locator('[data-action=next]').click();assert.equal(await source.locator("#songTitle").textContent(),"Signal B");
 await source.locator('[data-action=prev]').click();assert.equal(await source.locator("#songTitle").textContent(),"Signal A");
 await source.locator("#repeatBtn").click();assert(await source.locator("#audioPlayer").evaluate(n=>n.loop));
 await source.locator(".remove-btn").last().click();assert.equal(await source.locator(".playlist-item").count(),1);
 await source.reload();assert.equal(await source.locator(".playlist-item").count(),0);
 assert.deepEqual(errors,[]);assert.deepEqual(blocked,[]);
 console.log(JSON.stringify({source:"Offline Music Player",commit:"8b4ec3ff286bc4655e7e6629e4f1edd13da39cc4",desktop,mobile,sourceChecks:["two local file imports","play/pause","seek","volume","next/previous","repeat","remove track","reload resets local files"],errors,blocked}));
 const evidence=await captureRenderedSnapshot(origin,markup);
 console.log(JSON.stringify({evidence:{title:evidence.title,headings:evidence.headings,controls:evidence.controls,localAudioImport:evidence.localAudioImport,audioGeometry:evidence.audioGeometry},baseline:(await planReconstruction(evidence,{env:{}})).extensions}));
 const ablated={...evidence,localAudioImport:false};
 const baseline=renderStandalone(ablated,await planReconstruction(ablated,{env:{}}));
 assert.equal(baseline.spec.extensions.localAudio,false);
 console.log(JSON.stringify({structuralEvidenceAblated:baseline.spec.profile,localStatus:(await verifyStandalone(baseline)).status}));
 assert.equal(evidence.localAudioImport,true);
 const result=renderStandalone(evidence,await planReconstruction(evidence,{env:{}}));
 assert.equal(result.spec.extensions.localAudio,true);assert.deepEqual(result.spec.workflowOrder,["local-audio"]);
 const report=await verifyStandalone(result);assert.equal(report.status,"local-checks-passed",JSON.stringify(report));
 const cloneErrors=[],cloneBlocked=[];
 cloneContext=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:"block"});
 await cloneContext.route("**/*",r=>r.request().url()===cloneOrigin?r.fulfill({contentType:"text/html",body:result.html}):(cloneBlocked.push(r.request().url()),r.abort()));
 const clone=await cloneContext.newPage();clone.on("pageerror",e=>cloneErrors.push(e.message));await clone.goto(cloneOrigin);
 const cloneDesktop=await metrics(clone,".local-audio-panel");await clone.setViewportSize({width:390,height:844});const cloneMobile=await metrics(clone,".local-audio-panel");await clone.setViewportSize({width:1440,height:900});
 for(const [a,b] of [[desktop,cloneDesktop],[mobile,cloneMobile]]) {assert(Math.abs(a.left-b.left)<=2);assert(Math.abs(a.width-b.width)<=2);assert(Math.abs(a.top-b.top)<=2);assert.equal(a.background,b.background);assert(b.bodyWidth<=b.viewport);}
 const region=clone.getByRole("region",{name:"Local audio player"}),audio=region.locator("audio"),click=name=>region.getByRole("button",{name,exact:true}).click();
 await region.getByLabel("Local audio files").setInputFiles(payload);await clone.waitForFunction(()=>document.querySelector("audio").duration>=10);
 assert.equal(await region.locator(".local-audio-track").count(),2);
 await click("Play");await clone.waitForFunction(()=>!document.querySelector("audio").paused&&document.querySelector("audio").currentTime>.05);await click("Pause");assert(await audio.evaluate(n=>n.paused));
 await region.getByLabel("Seek",{exact:true}).evaluate(n=>{n.value=500;n.dispatchEvent(new Event("input",{bubbles:true}));});await clone.waitForFunction(()=>Math.abs(document.querySelector("audio").currentTime-6)<.3);
 await region.getByLabel("Volume").evaluate(n=>{n.value=25;n.dispatchEvent(new Event("input",{bubbles:true}));});assert(Math.abs(await audio.evaluate(n=>n.volume)-.25)<.01);
 await click("Next");assert(await region.getByRole("heading",{name:"Signal B.wav",exact:true}).isVisible());await click("Previous");assert(await region.getByRole("heading",{name:"Signal A.wav",exact:true}).isVisible());
 await click("Repeat");assert(await audio.evaluate(n=>n.loop));await click("Remove track 2");assert.equal(await region.locator(".local-audio-track").count(),1);
 await clone.reload();assert.equal(await region.locator(".local-audio-track").count(),0);
 assert.deepEqual(cloneErrors,[]);assert.deepEqual(cloneBlocked,[]);
 console.log(JSON.stringify({generated:{desktop:cloneDesktop,mobile:cloneMobile},report,notReconstructed:["source theming","mini player","visualizer","exact artwork/icons","remote catalogs or streaming","persistent device file access"]}));
}finally{await cloneContext?.close();await context?.close();await browser.close();}
