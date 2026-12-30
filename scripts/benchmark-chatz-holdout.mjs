// Independent MIT CHATZ source, rendered offline with pinned licensed CSS/JS
// dependencies. Only synthetic browser-local data; no source live accounts,
// credential forms, protected assets, messages or external services.
import {readFile} from "node:fs/promises";
import {resolve} from "node:path";
import {createHash} from "node:crypto";
import assert from "node:assert/strict";
import {chromium} from "playwright";
import {captureRenderedSnapshot} from "../lib/reconstruction/capture.mjs";
import {planReconstruction} from "../lib/reconstruction/model.mjs";
import {renderStandalone} from "../lib/reconstruction/runtime.mjs";
import {verifyStandalone} from "../lib/reconstruction/verify.mjs";
const sourceHashes={
"LICENSE":"3ede13e8f163994ec2bfbed701b679f44b33ea50ae1fef8b65ac57db86b6b312","chat.html":"77a5b43cf192ca3fa2c9e0ee837492867532d01c86e7043fe2c7ecd366671ef3","css/style.css":"ecc270efcc1541be671c3591bfd225e1c6140a03bc0bc14a27c97cdb1d2e6fc1","js/utils.js":"467155911d236f85180aa3bf1e8417add49c58aa57d9ba7a3cb4a5fb3a18b0c6","js/auth.js":"03a918b96cd0d521732a3719059ce2eeafd9c8a0d3a3bb6a19d5506de6b39b7a","js/api.js":"8d7768d520ff9bb049d54b40086147a93b6f28f885f6eb2c14db7ca7049f1208","js/app.js":"62675dba3140e6c2c2b68325da82a744de8bdc15e292839dae5e2f52c164f143","js/chat.js":"3363b9575c675752a39a6b15053cc75623ffc698326ddd0933fdfc03c796cbef"};
const depsHashes={
"bootstrap/package/LICENSE":"3d0b0c88216e4752b9afd3d24e36faaf27873b5a45a61458bb3c83e794c26832","bootstrap/package/dist/css/bootstrap.min.css":"7f1d37f0d90b6385354c2ac10e2bb91563c46bd7a266ed351222ebcac8496c2a","bootstrap/package/dist/js/bootstrap.bundle.min.js":"aa53d582f97eb594c2a5cc5824574707f9ba9837bce3046bfa5f3556860f4e04","fa/package/LICENSE.txt":"0aa8f86525273b2efa4f40f4272a188e187704252170e979dc06879adf68d43c","fa/package/css/all.min.css":"1edb1725a9ea8ca4dcf2f5508cee183218aa1685e47c1b23056717f754f58ebf","fa/package/webfonts/fa-solid-900.woff2":"7152a6933ee3d690ec2af3d09da9d701723d16aa3410a6d80f28ff8866f3b880"};
if(!process.argv[2]||!process.argv[3])throw Error("Supply reviewed CHATZ and dependency folders");
const data=new Map();
for(const [dir,hashes] of [[process.argv[2],sourceHashes],[process.argv[3],depsHashes]])for(const [path,hash] of Object.entries(hashes)){const b=await readFile(resolve(dir,path));assert.equal(createHash("sha256").update(b).digest("hex"),hash);data.set("/"+path,b);}
assert.match(data.get("/LICENSE").toString(),/MIT License/);
const css=data.get("/bootstrap/package/dist/css/bootstrap.min.css").toString()+"\n"+data.get("/css/style.css").toString();
const sourceHtml=data.get("/chat.html").toString().replaceAll("https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/","/bootstrap/package/dist/").replaceAll("https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css","/fa/package/css/all.min.css");
data.set("/chat.html",Buffer.from(sourceHtml));
const origin="https://independent-chatz.invalid",cloneOrigin="https://independent-chat-clone.invalid/",errors=[],blocked=[],cloneErrors=[],cloneBlocked=[];
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined});
let context,cloneContext;
const metrics=(page,main,side)=>page.evaluate(({main,side})=>{const a=document.querySelector(main),b=document.querySelector(side),r=a.getBoundingClientRect(),s=b.getBoundingClientRect();return {viewport:innerWidth,bodyWidth:document.documentElement.scrollWidth,mainX:Math.round(r.x),mainWidth:Math.round(r.width),mainBackground:getComputedStyle(a).backgroundColor,sidebarWidth:Math.round(s.width),sidebarVisible:s.right>0&&s.width>0,sidebarBackground:getComputedStyle(b).backgroundColor};},{main,side});
try{
 context=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:"block"});
 await context.route("**/*",r=>{const u=new URL(r.request().url());if(u.hostname==="via.placeholder.com")return r.abort();if(u.origin!==origin||u.search||!data.has(u.pathname)||u.pathname.includes("LICENSE")){blocked.push(u.origin+u.pathname);return r.abort();}const ext=u.pathname.split(".").pop();return r.fulfill({contentType:({html:"text/html",js:"application/javascript",css:"text/css",woff2:"font/woff2"})[ext]||"application/octet-stream",body:data.get(u.pathname),headers:{"Content-Security-Policy":"default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src 'none'; form-action 'none'; base-uri 'none'"}});});
 const source=await context.newPage();source.setDefaultTimeout(7000);source.on("pageerror",e=>errors.push(e.message));await source.goto(origin+"/chat.html");await source.locator("#channelsList .channel-item").first().waitFor();
 await source.waitForFunction(()=>document.querySelector("#currentUsername")?.textContent.startsWith("Guest_"));
 const desktop=await metrics(source,".main-content",".sidebar");
 // Blank initial chat; do not capture users, messages, fields or source JS.
 const markup=await source.evaluate(css=>{const copy=document.documentElement.cloneNode(true);copy.querySelectorAll("script,link[rel=stylesheet]").forEach(n=>n.remove());const style=document.createElement("style");style.textContent=css;copy.querySelector("head").append(style);return "<!doctype html>"+copy.outerHTML;},css);
 await source.setViewportSize({width:390,height:844});await source.waitForTimeout(350);const mobile=await metrics(source,".main-content",".sidebar");await source.setViewportSize({width:1440,height:900});await source.waitForTimeout(350);
 // The original app restricts channel creation to its local registered
 // profiles. Use its actual browser-local API with fake benchmark values.
 await source.evaluate(()=>api.register("Benchmark","synthetic@example.invalid","synthetic-only-password"));
 await source.reload();await source.waitForFunction(()=>document.querySelector("#currentUsername")?.textContent==="Benchmark");
 await source.locator('button[title="Create Channel"]').click();await source.locator("#channelName").fill("benchmark");await source.locator("#createChannelModal button.btn-primary").click();
 await source.locator("#channelsList .channel-item").filter({hasText:"benchmark"}).click();
 await source.locator("#messageInput").fill("Independent local message");await source.locator('.input-wrapper button.btn-primary').click();
 await source.locator("#messagesContainer").getByText("Independent local message",{exact:true}).waitFor();
 await source.locator("#channelsList .channel-item").filter({hasText:"general"}).click();assert.equal(await source.locator("#messagesContainer").getByText("Independent local message",{exact:true}).count(),0);
 await source.reload();await source.locator("#channelsList .channel-item").filter({hasText:"benchmark"}).click();await source.locator("#messagesContainer").getByText("Independent local message",{exact:true}).waitFor();
 source.once("dialog",d=>d.accept("Independent"));await source.locator('button[onclick="searchMessages()"]').click();await source.getByText("Found 1 matching message(s)",{exact:true}).waitFor();
 console.log(JSON.stringify({source:"CHATZ",commit:"2dae501057045078b146ffda532024769c96d502",desktop,mobile,sourceChecks:["create channel","send message","channel isolation","reload persistence","search count"],sourceErrors:errors,blocked}));
 assert.deepEqual(errors,[]);assert.deepEqual(blocked,[]);
 const evidence=await captureRenderedSnapshot(origin+"/chat.html",markup);
 console.log(JSON.stringify({observed:{chatComposerCount:evidence.chatComposerCount,chatChannelCount:evidence.chatChannelCount,chatNav:evidence.chatNav,chatGeometry:evidence.chatGeometry,title:evidence.title,headings:evidence.headings,controls:evidence.controls}}));
 const baseline=renderStandalone({...evidence,chatComposerCount:0,chatChannelCount:0,chatNav:false},await planReconstruction({...evidence,chatComposerCount:0,chatChannelCount:0,chatNav:false},{env:{}}));
 console.log(JSON.stringify({withStructuralChatFlagsDisabled:{profile:baseline.spec.profile,workflowOrder:baseline.spec.workflowOrder,hasChat:!!baseline.spec.extensions.chat,localStatus:(await verifyStandalone(baseline)).status}}));
 const spec=await planReconstruction(evidence,{env:{}}),result=renderStandalone(evidence,spec),report=await verifyStandalone(result);
 assert.equal(result.spec.extensions.chat,true);assert.equal(report.status,"local-checks-passed",JSON.stringify(report));
 cloneContext=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:"block"});
 await cloneContext.route("**/*",r=>r.request().url()===cloneOrigin?r.fulfill({contentType:"text/html",body:result.html}):(cloneBlocked.push(r.request().url()),r.abort()));
 const clone=await cloneContext.newPage();clone.on("pageerror",e=>cloneErrors.push(e.message));await clone.goto(cloneOrigin);
 const cloneDesktop=await metrics(clone,".chat-panel",".chat-navigation");await clone.setViewportSize({width:390,height:844});const cloneMobile=await metrics(clone,".chat-panel",".chat-navigation");await clone.setViewportSize({width:1440,height:900});
 assert.equal(cloneDesktop.mainX,desktop.mainX);assert.equal(cloneDesktop.mainWidth,desktop.mainWidth);assert.equal(cloneDesktop.mainBackground,desktop.mainBackground);assert.equal(cloneDesktop.sidebarBackground,desktop.sidebarBackground);assert.equal(cloneMobile.mainX,mobile.mainX);assert.equal(cloneMobile.mainWidth,mobile.mainWidth);assert.equal(cloneMobile.sidebarVisible,mobile.sidebarVisible);
 const chat=clone.getByRole("region",{name:"Local chat workspace"});
 await chat.getByLabel("Channel name").fill("benchmark");await chat.getByRole("button",{name:"Create channel",exact:true}).click();await chat.getByLabel("Type a message").fill("Independent local message");await chat.getByRole("button",{name:"Send",exact:true}).click();
 assert(await chat.getByRole("log").getByText("Independent local message",{exact:true}).isVisible());await chat.getByRole("button",{name:"# general",exact:true}).click();assert.equal(await chat.getByRole("log").getByText("Independent local message",{exact:true}).count(),0);
 await clone.reload();await chat.getByRole("button",{name:"# benchmark",exact:true}).click();assert(await chat.getByRole("log").getByText("Independent local message",{exact:true}).isVisible());
 await chat.getByLabel("Search messages").fill("Independent");assert(await chat.getByRole("log").getByText("Independent local message",{exact:true}).isVisible());await chat.getByLabel("Search messages").fill("absent");assert(await chat.getByRole("log").getByText("No matching messages",{exact:true}).isVisible());
 assert.deepEqual(cloneErrors,[]);assert.deepEqual(cloneBlocked,[]);
 console.log(JSON.stringify({generated:{profile:result.spec.profile,workflow:result.spec.workflowOrder,desktop:cloneDesktop,mobile:cloneMobile},cloneChecks:["create channel","send message","channel isolation","reload persistence","filter message search","main desktop/mobile geometry and surface colors"],notReconstructed:["source account/profile/login","direct messages","attachments","member presence","remote delivery","exact icons/spacing"],report}));
}finally{await cloneContext?.close();await context?.close();await browser.close();}
