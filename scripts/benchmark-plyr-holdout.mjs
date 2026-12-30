// Independent MIT Plyr 3.7.8 HTML5 player component, rendered locally with
// original silent sample media. This is not YouTube, nor the Plyr live demo.
// No source media, third-party CDN, accounts, remote playback or source code
// in generated exports. Only separately supplied, reviewed build files.
import {readFile} from "node:fs/promises";
import {resolve} from "node:path";
import {createHash} from "node:crypto";
import assert from "node:assert/strict";
import {chromium} from "playwright";
import {videoSamples} from "../lib/reconstruction/video-samples.mjs";
import {captureRenderedSnapshot} from "../lib/reconstruction/capture.mjs";
import {planReconstruction} from "../lib/reconstruction/model.mjs";
import {renderStandalone} from "../lib/reconstruction/runtime.mjs";
import {verifyStandalone} from "../lib/reconstruction/verify.mjs";
const hashes={
 "LICENSE.md":"e303d2001a0eda66488152a9089b84a9df608c40c5fb9eca56154f79d487c29c",
 "dist/plyr.js":"d4db890743afdf9a0d5c6da69f53ba4beb11553ee64f7430530deb98ef60c2bd",
 "dist/plyr.css":"2ee720801746a99015c74144707638048778223b2520c8228b627f7262fb122b",
 "dist/plyr.svg":"4846018760f6e11a8a1dea7639a5c75c712f198d978eccf117840820bb8c37d7"
};
if(!process.argv[2])throw Error("Supply separately reviewed Plyr 3.7.8 package directory");
const data=new Map(),dir=resolve(process.argv[2]);
for(const [path,hash] of Object.entries(hashes)){const buf=await readFile(resolve(dir,path));assert.equal(createHash("sha256").update(buf).digest("hex"),hash);data.set("/"+path,buf);}
assert.match(data.get("/LICENSE.md").toString(),/MIT License/);
// Official documented HTML5 initialization, neutral wrapper and original
// local sample. No external icon assets or media requested.
data.set("/",Buffer.from(`<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Video player</title><link rel="stylesheet" href="/dist/plyr.css"><style>body{margin:0;background:#111827;color:#f9fafb;font:16px system-ui}main{max-width:960px;margin:auto;padding:16px}h1{font-size:32px;margin:0 0 12px}.plyr{border-radius:8px}</style></head><body><main><h1>Video player</h1><video id="player" playsinline controls preload="metadata"><source src="/sample.webm" type="video/webm"><track kind="captions" label="Original captions" src="/sample.vtt" srclang="en"></video></main><script src="/dist/plyr.js"></script><script src="/init.js"></script></body></html>`));
data.set("/init.js",Buffer.from(`new Plyr('#player',{iconUrl:'/dist/plyr.svg',storage:{enabled:false},autoplay:false,captions:{active:false},controls:['play-large','play','progress','current-time','mute','volume','captions','settings','fullscreen'],settings:['captions','speed','loop']});`));
data.set("/sample.webm",Buffer.from(videoSamples[0],"base64"));
data.set("/sample.vtt",Buffer.from("WEBVTT\n\n00:00:00.000 --> 00:00:02.000\n[Silent moving color pattern]\n\n00:00:02.000 --> 00:00:05.000\n[Pattern changes over time]\n"));
const types={".js":"application/javascript",".css":"text/css",".svg":"image/svg+xml",".webm":"video/webm",".vtt":"text/vtt"};
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined});
const sourceOrigin="https://independent-plyr.invalid",cloneOrigin="https://video-reconstruction.invalid/",sourceErrors=[],blocked=[],cloneErrors=[],cloneBlocked=[];
let sourceContext,cloneContext;
const measure=async(page,selector)=>page.evaluate(selector=>{
 const x=document.querySelector(selector),r=x?.getBoundingClientRect();return {viewport:innerWidth,bodyWidth:document.documentElement.scrollWidth,background:getComputedStyle(document.body).backgroundColor,player:r?{x:Math.round(r.x),y:Math.round(r.y),width:Math.round(r.width),height:Math.round(r.height)}:null};
},selector);
try{
 sourceContext=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:"block"});
 await sourceContext.route("**/*",route=>{
  const u=new URL(route.request().url());if(u.origin!==sourceOrigin||u.search||!data.has(u.pathname)||u.pathname==="/LICENSE.md"){blocked.push(u.origin+u.pathname);return route.abort();}
  const ext=u.pathname.slice(u.pathname.lastIndexOf(".")),bytes=data.get(u.pathname);
  const headers={"Content-Security-Policy":"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; media-src 'self'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'"};
  if(ext===".webm"){
    const range=/^bytes=(\d+)-(\d*)$/.exec(route.request().headers().range||"");
    if(range){const start=Number(range[1]),end=range[2]?Math.min(Number(range[2]),bytes.length-1):bytes.length-1;if(start>end)return route.fulfill({status:416,headers:{"Content-Range":"bytes */"+bytes.length}});return route.fulfill({status:206,contentType:types[ext],body:bytes.subarray(start,end+1),headers:{...headers,"Accept-Ranges":"bytes","Content-Range":`bytes ${start}-${end}/${bytes.length}`,"Content-Length":String(end-start+1)}});}
    headers["Accept-Ranges"]="bytes";
  }
  return route.fulfill({contentType:types[ext]||"text/html",body:bytes,headers});
 });
 const source=await sourceContext.newPage();source.setDefaultTimeout(5000);source.on("pageerror",e=>sourceErrors.push(e.message));await source.goto(sourceOrigin);const player=source.locator("video");
 await source.locator(".plyr__controls").waitFor({timeout:10000});await source.waitForFunction(()=>document.querySelector("video").readyState>=1);
 const sourceDesktop=await measure(source,".plyr__video-wrapper");
 const markup=await source.evaluate(css=>{const copy=document.documentElement.cloneNode(true);copy.querySelectorAll("script,link[rel=stylesheet]").forEach(n=>n.remove());const style=document.createElement("style");style.textContent=css;copy.querySelector("head").append(style);return "<!doctype html>"+copy.outerHTML;},data.get("/dist/plyr.css").toString());
 await source.setViewportSize({width:390,height:844});const sourceMobile=await measure(source,".plyr__video-wrapper");await source.setViewportSize({width:1440,height:900});
 const sourcePlay=source.locator('button[data-plyr="play"]').first();
 await sourcePlay.click();await source.waitForFunction(()=>document.querySelector("video").currentTime>.1&&!document.querySelector("video").paused);
 await sourcePlay.click();assert(await player.evaluate(v=>v.paused));console.log("source play/pause pass");
 const sourceSeek=source.getByLabel("Seek",{exact:true}),seekBox=await sourceSeek.boundingBox();
 await sourceSeek.click({position:{x:seekBox.width*.5,y:seekBox.height/2}});
 await source.waitForFunction(()=>{const v=document.querySelector("video");return !v.seeking&&Math.abs(v.currentTime-v.duration/2)<.25;});
 console.log("source seek pass");await source.locator('button[data-plyr="mute"]').click();assert(await player.evaluate(v=>v.muted));
 await source.locator('button[data-plyr="mute"]').click();assert(!(await player.evaluate(v=>v.muted)));
 const volume=source.getByLabel("Volume",{exact:true});await volume.focus();await volume.press("Home");await volume.press("ArrowRight");
 assert(await player.evaluate(v=>v.volume>0&&v.volume<1));
 console.log("source volume pass");await source.locator('button[data-plyr="settings"]').first().click();
 await source.locator('button[data-plyr="settings"]').filter({hasText:"Speed"}).click();
 await source.locator('button[data-plyr="speed"]').filter({hasText:/^1\.5×$/}).click();
 await source.waitForFunction(()=>document.querySelector("video").playbackRate===1.5);
 console.log("source speed pass");await source.locator('button[data-plyr="captions"]').click();
 assert(await source.locator(".plyr").evaluate(n=>n.classList.contains("plyr--captions-active")));
 await sourcePlay.click();await source.waitForFunction(()=>document.querySelector(".plyr__captions")?.textContent.includes("Pattern changes over time"));
 await sourcePlay.click();
 console.log("source captions pass");await source.locator('button[data-plyr="fullscreen"]').click();
 await source.waitForFunction(()=>!!document.fullscreenElement||document.querySelector(".plyr")?.classList.contains("plyr--fullscreen-active"));
 await source.locator('button[data-plyr="fullscreen"]').click();await source.waitForFunction(()=>!document.fullscreenElement&&!document.querySelector(".plyr")?.classList.contains("plyr--fullscreen-active"));
 assert.deepEqual(sourceErrors,[]);assert.deepEqual(blocked,[]);
 const evidence=await captureRenderedSnapshot(sourceOrigin+"/",markup);
 const spec=await planReconstruction(evidence,{env:{}}),result=renderStandalone(evidence,spec);
 const report=await verifyStandalone(result);
 cloneContext=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:"block"});
 await cloneContext.route("**/*",r=>r.request().url()===cloneOrigin?r.fulfill({contentType:"text/html",body:result.html}):(cloneBlocked.push(r.request().url()),r.abort()));
 const clone=await cloneContext.newPage();clone.setDefaultTimeout(5000);clone.on("pageerror",e=>cloneErrors.push(e.message));await clone.goto(cloneOrigin);
 const cloneDesktop=await measure(clone,"video");await clone.setViewportSize({width:390,height:844});const cloneMobile=await measure(clone,"video");
 assert.equal(spec.extensions.videoPlayer,true);assert.equal(spec.focusedVideo,true);assert.equal(report.status,"local-checks-passed",JSON.stringify(report));
 for(const [ref,output] of [[sourceDesktop,cloneDesktop],[sourceMobile,cloneMobile]]){assert.equal(output.background,ref.background);assert.equal(output.bodyWidth,ref.bodyWidth);assert(output.player&&Object.keys(ref.player).every(k=>Math.abs(ref.player[k]-output.player[k])<=2),JSON.stringify({ref,output}));}
 await clone.setViewportSize({width:1440,height:900});
 const region=clone.getByRole("region",{name:"Local video player"}),cloned=region.locator("video");
 await region.getByRole("button",{name:"Play clip",exact:true}).click();
 await clone.waitForFunction(()=>document.querySelector("video").currentTime>.1&&!document.querySelector("video").paused);
 await region.getByRole("button",{name:"Pause clip",exact:true}).click();
 assert(await cloned.evaluate(v=>v.paused));
 const clonedSeek=region.getByLabel("Seek",{exact:true}),cloneSeekBox=await clonedSeek.boundingBox();
 await clonedSeek.click({position:{x:cloneSeekBox.width*.5,y:cloneSeekBox.height/2}});
 await clone.waitForFunction(()=>{const v=document.querySelector("video");return !v.seeking&&Math.abs(v.currentTime-v.duration/2)<.25;});
 await region.getByRole("button",{name:"Mute",exact:true}).click();assert(await cloned.evaluate(v=>v.muted));
 await region.getByRole("button",{name:"Unmute",exact:true}).click();assert(!(await cloned.evaluate(v=>v.muted)));
 const cloneVolume=region.getByLabel("Volume",{exact:true});await cloneVolume.focus();await cloneVolume.press("Home");await cloneVolume.press("ArrowRight");assert(await cloned.evaluate(v=>v.volume>0&&v.volume<1));
 await region.getByLabel("Playback speed").selectOption("1.5");assert.equal(await cloned.evaluate(v=>v.playbackRate),1.5);
 await region.getByRole("button",{name:"Captions",exact:true}).click();assert(await cloned.evaluate(v=>v.textTracks[0].mode==="showing"&&v.textTracks[0].cues.length===2));
 await region.getByRole("button",{name:"Fullscreen",exact:true}).click();await clone.waitForFunction(()=>!!document.fullscreenElement);
 await region.getByRole("button",{name:"Fullscreen",exact:true}).click();await clone.waitForFunction(()=>!document.fullscreenElement);
 await region.getByRole("button",{name:"Loop clip",exact:true}).click();assert(await cloned.evaluate(v=>v.loop));
 await region.getByRole("button",{name:"Loop clip",exact:true}).click();assert(!(await cloned.evaluate(v=>v.loop)));
 assert.deepEqual(cloneErrors,[]);assert.deepEqual(cloneBlocked,[]);
 console.log(JSON.stringify({scope:"Plyr component, independent licensed local source; not live URL",sourceDesktop,sourceMobile,evidence:{headings:evidence.headings,controls:evidence.controls,videoPlayerCount:evidence.videoPlayerCount,visibleVideoCount:evidence.visibleVideoCount,videoSeekCount:evidence.videoSeekCount,videoGeometry:evidence.videoGeometry,visual:evidence.visual},generated:{video:spec.extensions.videoPlayer,focusedVideo:spec.focusedVideo,workflow:spec.workflowOrder,desktop:cloneDesktop,mobile:cloneMobile},sourceChecks:["play/pause","seek slider","mute/unmute","volume slider","speed menu","actual local captions","fullscreen enter/exit"],cloneChecks:["play/pause","seek slider","mute/unmute","volume slider","speed selection","original local captions","fullscreen enter/exit","loop"],sourceErrors,blocked,cloneErrors,cloneBlocked,report}));
}finally{await cloneContext?.close();await sourceContext?.close();await browser.close();}
