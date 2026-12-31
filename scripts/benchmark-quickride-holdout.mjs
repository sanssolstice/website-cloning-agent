// MIT QuickRide 5b334534080c9d1635066840e82f8e378cffd507 passenger screen.
// Use only the output of prepare-quickride-holdout.mjs and reviewed Vite
// build; all requests are fulfilled locally, no actual maps or ride service.
import {readFile,readdir} from "node:fs/promises";
import {resolve,extname} from "node:path";
import assert from "node:assert/strict";
import {chromium} from "playwright";
import {captureRenderedSnapshot} from "../lib/reconstruction/capture.mjs";
import {planReconstruction} from "../lib/reconstruction/model.mjs";
import {renderStandalone} from "../lib/reconstruction/runtime.mjs";
import {verifyStandalone} from "../lib/reconstruction/verify.mjs";
const dist=process.argv[2];if(!dist)throw Error("Supply reviewed fixture dist directory");
const origin="https://independent-ride.invalid/",cloneOrigin="https://independent-ride-clone.invalid/";
const files=new Map();
for(const name of await readdir(resolve(dist,"assets")))if(/^[\w.-]+\.(?:js|css)$/.test(name))files.set("/assets/"+name,await readFile(resolve(dist,"assets",name)));
for(const name of ["index.html","mock-map.html","map.svg","car.png","auto.webp","bike.webp"])files.set(name==="index.html"?"/":"/"+name,await readFile(resolve(dist,name)));
const css=[...files].filter(([name])=>name.endsWith(".css")).map(([,b])=>b.toString()).join("\n");
assert(css.length>1000);
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined});
const errors=[],blocked=[];
let ctx,cloneCtx;
const metrics=(p,selector)=>p.locator(selector).evaluate(n=>{const r=n.getBoundingClientRect();return {viewport:innerWidth,left:Math.round(r.x),width:Math.round(r.width),top:Math.round(r.y+scrollY),height:Math.round(r.height),background:getComputedStyle(n).backgroundColor,heading:parseFloat(getComputedStyle(n.querySelector("h1")).fontSize),bodyWidth:document.documentElement.scrollWidth};});
try{
 ctx=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:"block"});
 await ctx.route("**/*",r=>{const u=new URL(r.request().url()),b=u.origin===new URL(origin).origin&&files.get(u.pathname);if(!b){blocked.push(u.origin+u.pathname);return r.abort();}const ext=extname(u.pathname);return r.fulfill({body:b,contentType:ext===".js"?"text/javascript":ext===".css"?"text/css":ext===".svg"?"image/svg+xml":/\.(png|webp)$/.test(ext)?"image/png":"text/html",headers:{"Content-Security-Policy":"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-src 'self'; connect-src 'none'; base-uri 'none'; form-action 'none'"}});});
 const source=await ctx.newPage();source.on("pageerror",e=>errors.push(e.message));await source.goto(origin);await source.getByRole("heading",{name:"Find a trip"}).waitFor();
 const panel=source.getByRole("heading",{name:"Find a trip"}).locator("..");
 await panel.locator("#pickup").fill("North");
 await source.getByRole("heading",{name:"North Station",exact:true}).click();
 await panel.locator("#destination").fill("Cedar");
 await source.getByRole("heading",{name:"Cedar Library",exact:true}).click();
 assert.equal(await panel.locator("#pickup").inputValue(),"North Station");
 assert.equal(await panel.locator("#destination").inputValue(),"Cedar Library");
 const desktop=await metrics(source,"h1:text-is('Find a trip') >> ..");
 await source.setViewportSize({width:390,height:844});const mobile=await metrics(source,"h1:text-is('Find a trip') >> ..");await source.setViewportSize({width:1440,height:900});
 // Inline only the reviewed compiled local stylesheet into the inert capture;
 // source scripts and mocked route data are not passed to the agent.
 const markup=(await source.content()).replace(/<link[^>]+rel="stylesheet"[^>]*>/g,"").replace("</head>","<style>"+css+"</style></head>");
 await source.getByRole("button",{name:"Search",exact:true}).click();
 await source.getByRole("heading",{name:"Car",exact:true}).click();
 const confirm=source.getByRole("button",{name:"Confirm Ride",exact:true});await confirm.waitFor();
 const details=confirm.locator("..").locator("..");
 assert(await details.getByText("₹ 200",{exact:true}).isVisible());
 await confirm.click();await source.getByRole("heading",{name:"Looking for nearby drivers",exact:true}).waitFor();
 await source.getByRole("button",{name:"Cancel Ride",exact:true}).click();
 await source.getByRole("heading",{name:"Find a trip"}).waitFor();
 assert.equal(await source.locator("#pickup").inputValue(),"");
 assert.deepEqual(await source.evaluate(()=>globalThis.fixtureCalls),["quote","create:car","cancel"]);
 assert.deepEqual(errors,[]);assert.deepEqual(blocked,[]);
 console.log(JSON.stringify({source:"QuickRide passenger screen",commit:"5b334534080c9d1635066840e82f8e378cffd507",desktop,mobile,sourceChecks:["two synthetic suggestions","selected endpoints","exact source fare via mocked distance/time","vehicle selection","confirm","looking for drivers","cancel/reset"],errors,blocked}));
 const evidence=await captureRenderedSnapshot(origin,markup);
 const selected=process.argv.includes("--baseline")?{...evidence,rideForm:false}:evidence;
 const full=await planReconstruction(selected,{env:{}}),result=renderStandalone(selected,full);
 console.log(JSON.stringify({evidence:{title:evidence.title,headings:evidence.headings,controls:evidence.controls,rideForm:evidence.rideForm,rideGeometry:evidence.rideGeometry},profile:full.profile,workflows:full.workflowOrder}));
 if(process.argv.includes("--baseline")){assert(!full.extensions.ride);const v=await verifyStandalone(result);console.log(JSON.stringify({baselineStatus:v.status,rideModule:false}));}
 else{
  assert(full.extensions.ride);assert.deepEqual(full.workflowOrder,["ride"]);assert(!JSON.stringify(evidence).includes("North Station")&&!JSON.stringify(evidence).includes("Cedar Library"));
  const v=await verifyStandalone(result);assert.equal(v.status,"local-checks-passed",JSON.stringify(v));console.log(JSON.stringify({report:v}));
  cloneCtx=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:"block"});
  const cloneBlocked=[],cloneErrors=[];await cloneCtx.route("**/*",r=>r.request().url()===cloneOrigin?r.fulfill({body:result.html,contentType:"text/html"}):(cloneBlocked.push(r.request().url()),r.abort()));
  const p=await cloneCtx.newPage();p.on("pageerror",e=>cloneErrors.push(e.message));await p.goto(cloneOrigin);
  const a=await metrics(p,".ride-panel");await p.setViewportSize({width:390,height:844});const b=await metrics(p,".ride-panel");await p.setViewportSize({width:1440,height:900});
  for(const [s,c] of [[desktop,a],[mobile,b]]){assert(Math.abs(s.left-c.left)<=2);assert(Math.abs(s.width-c.width)<=2);assert(Math.abs(s.top-c.top)<=2);assert.equal(s.background,c.background);assert(c.bodyWidth<=c.viewport);}
  await p.getByLabel("Pickup location").fill("North");await p.getByRole("button",{name:"North Station",exact:true}).click();
  await p.getByLabel("Drop-off location").fill("Cedar");await p.getByRole("button",{name:"Cedar Library",exact:true}).click();
  await p.getByRole("button",{name:"Search",exact:true}).click();await p.getByRole("button",{name:/^Car ·/}).click();
  await p.getByRole("button",{name:"Confirm simulated ride",exact:true}).click();await p.getByText("Looking for a simulated driver",{exact:true}).waitFor();
  await p.getByRole("button",{name:"Cancel simulated ride",exact:true}).click();assert.equal(await p.getByLabel("Pickup location").inputValue(),"");
  assert.deepEqual(cloneBlocked,[]);assert.deepEqual(cloneErrors,[]);
  console.log(JSON.stringify({generated:{desktop:a,mobile:b},notReconstructed:["real routing or geolocation","exact fare rules","source accounts/OTP/driver details","live dispatch and payments","source map/vehicle artwork","source exact panel height"]}));
 }
}finally{await cloneCtx?.close();await ctx?.close();await browser.close();}
