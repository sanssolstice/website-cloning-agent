// Independent ShopSphere (README MIT grant), pinned source. Review and run
// only six exact files in local browser; substitute all unlicensed images
// with a neutral original SVG, remove third-party font links.
import {readFile,writeFile,mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {pathToFileURL} from "node:url";
import {spawn} from "node:child_process";
import {createServer} from "node:net";
import {resolve} from "node:path";
import {createHash} from "node:crypto";
import assert from "node:assert/strict";
import {chromium} from "playwright";
import {captureRenderedSnapshot} from "../lib/reconstruction/capture.mjs";
import {planReconstruction} from "../lib/reconstruction/model.mjs";
import {renderStandalone} from "../lib/reconstruction/runtime.mjs";
import {verifyStandalone} from "../lib/reconstruction/verify.mjs";
const sourceDir=process.argv[2];if(!sourceDir)throw Error("Supply reviewed ShopSphere directory");
const hashes={
 "README.md":"7d485689a063af82a4197e353ddd2797fba241b6d639f427c3de847231eb2881",
 "index.html":"8a9da980a6f76a7dd4dae8ad5f2b27d1f0d426a6ce3279eeddca370e4927f3c7",
 "styles.css":"dd6110bb450f39086bb6f951a4121fb07f4cf6ed40c58d1747239ca2d0ea24c6",
 "products.js":"de693473091a1946e5112ce5f8eab6479c4a76b8505281d4029dd99d5cc0fee9",
 "cart.js":"4231306e47aa3a16e2cf0bff3d8dd1e1e0093b1d4d6a443c613cfbd1681256a5",
 "app.js":"03a4565cfa45bc442d6f80de2bef9768f31f14ad541468b6c23bec215e39dec6"};
const data={};for(const [name,hash] of Object.entries(hashes)){const bytes=await readFile(resolve(sourceDir,name));assert.equal(createHash("sha256").update(bytes).digest("hex"),hash,name);data[name]=bytes.toString();}
assert(data["README.md"].includes("This project is available under the MIT License."));
const origin="https://independent-catalog.invalid/",cloneOrigin="https://independent-catalog-clone.invalid/";
const replaceImages=s=>s.replace(/https:\/\/images\.unsplash\.com\/[^"'\s]+/g,"/placeholder.svg");
const html=replaceImages(data["index.html"]).replace(/<link[^>]+(?:fonts\.googleapis\.com|fonts\.gstatic\.com)[^>]*>/g,"");
const image='<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400"><rect width="600" height="400" fill="#d8dce3"/><rect x="180" y="100" width="240" height="200" rx="20" fill="#a8b2c2"/></svg>';
const assets=new Map([["/",[html,"text/html"]],["/css/styles.css",[data["styles.css"],"text/css"]],["/js/products.js",[replaceImages(data["products.js"]),"text/javascript"]],["/js/cart.js",[data["cart.js"],"text/javascript"]],["/js/app.js",[data["app.js"],"text/javascript"]],["/placeholder.svg",[image,"image/svg+xml"]]]);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true});
let ctx,cloneCtx;
const errors=[],blocked=[];
const metrics=(p,selector)=>p.locator(selector).evaluate(n=>{const r=n.getBoundingClientRect(),css=getComputedStyle(n);return {x:Math.round(r.x),y:Math.round(r.y+scrollY),width:Math.round(r.width),height:Math.round(r.height),bg:css.backgroundColor,viewport:innerWidth,scrollWidth:document.documentElement.scrollWidth};});
try{
 ctx=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:"block"});
 await ctx.route("**/*",r=>{const u=new URL(r.request().url()),file=u.origin===new URL(origin).origin&&assets.get(u.pathname);if(!file){blocked.push(u.origin+u.pathname);return r.abort();}return r.fulfill({body:file[0],contentType:file[1],headers:{"Content-Security-Policy":"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'none'; form-action 'none'; base-uri 'none'"}});});
 const page=await ctx.newPage();page.on("pageerror",e=>errors.push(e.message));await page.goto(origin);await page.locator(".product-card").first().waitFor();
 assert.equal(await page.locator(".product-card").count(),12);
 const desktop={grid:await metrics(page,".product-grid"),filter:await metrics(page,".filter-sidebar"),card:await metrics(page,".product-card >> nth=0"),hero:await metrics(page,".hero")};
 await page.setViewportSize({width:390,height:844});const mobile={grid:await metrics(page,".product-grid"),filter:await metrics(page,".filter-sidebar"),card:await metrics(page,".product-card >> nth=0"),hero:await metrics(page,".hero")};await page.setViewportSize({width:1440,height:900});
 const rendered=(await page.content()).replace(/<link[^>]+rel="stylesheet"[^>]*>/g,"").replace("</head>","<style>"+data["styles.css"]+"</style></head>");
 await page.getByRole("searchbox",{name:"Search products"}).fill("headphones");assert.equal(await page.locator(".product-card").count(),1);await page.locator("#clear-filters").click();
 await page.locator('input[name=category][value=electronics]').check();assert.equal(await page.locator(".product-card").count(),4);
 await page.locator("#price-filter").fill("120");assert.equal(await page.locator(".product-card").count(),2);
 await page.locator("#rating-filter").selectOption("4.5");assert.equal(await page.locator(".product-card").count(),2);
 await page.locator("#sort-select").selectOption("price-high");assert.deepEqual(await page.locator(".product-name").allTextContents().then(x=>x.map(z=>z.trim())),["Mechanical Gaming Keyboard","Premium Wireless Headphones"]);
 await page.locator("#clear-filters").click();await page.locator("#rating-filter").selectOption("4.5");assert.equal(await page.locator(".product-card").count(),9);await page.locator("#clear-filters").click();await page.getByRole("searchbox",{name:"Search products"}).fill("definitely-not-found");await page.getByRole("heading",{name:"No products found"}).waitFor();await page.locator("#reset-search").click();assert.equal(await page.locator(".product-card").count(),12);
 await page.locator(".product-card").first().getByRole("button",{name:"Add to Cart"}).click();await page.getByRole("button",{name:"Open shopping cart"}).click();assert.equal(await page.locator("#cart-subtotal").textContent(),"$89.99");
 await page.getByRole("button",{name:"Increase quantity"}).click();assert.equal(await page.locator("#cart-subtotal").textContent(),"$179.98");
 await page.reload();await page.getByRole("button",{name:"Open shopping cart"}).click();assert.equal(await page.locator("#cart-subtotal").textContent(),"$179.98");
 await page.getByRole("button",{name:"Decrease quantity"}).click();assert.equal(await page.locator("#cart-subtotal").textContent(),"$89.99");
 let notice="";page.once("dialog",d=>{notice=d.message();return d.accept();});await page.getByRole("button",{name:"Continue to Checkout"}).click();assert.match(notice,/demonstration/);
 await page.getByRole("button",{name:"Remove",exact:true}).click();assert.equal(await page.locator("#cart-subtotal").textContent(),"$0.00");await page.getByRole("button",{name:"Close cart"}).click();
 assert.deepEqual(errors,[]);assert.deepEqual(blocked,[]);
 console.log(JSON.stringify({source:"ShopSphere",commit:"73b91075aa914c19c90e6d0a5cda7582c927da89",desktop,mobile,checks:["search","category","price cap","rating","price sort","empty/reset","cart drawer","quantity","reload","demo checkout","remove"],errors,blocked}));
 const evidence=await captureRenderedSnapshot(origin,rendered);
 const selected=process.argv.includes("--baseline")?{...evidence,catalogControls:null,catalogGeometry:null,productRecords:evidence.productRecords.map(r=>({label:r.label,group:""}))}:evidence;
 const plan=await planReconstruction(selected,{env:{}}),result=renderStandalone(selected,plan);
 console.log(JSON.stringify({evidence:{productRecords:evidence.productRecords,controls:evidence.controls,landing:evidence.landing?.blocks.map(b=>({title:b.title,actions:b.actions})),collectionGeometry:evidence.collectionGeometry,catalogControls:evidence.catalogControls,catalogGeometry:evidence.catalogGeometry},profile:plan.profile,workflows:plan.workflowOrder,extensions:result.spec.extensions}));
 const v=await verifyStandalone(result);console.log(JSON.stringify({report:v}));
 if(process.argv.includes("--baseline")){assert(!result.spec.extensions.catalog);console.log("BASELINE ABLATION OBSERVED");}
 else{
  assert(result.spec.extensions.catalog);assert.equal(v.status,"local-checks-passed",JSON.stringify(v));assert.equal(plan.planning.modelAttempted,false);
  assert.equal(result.spec.content.records.length,12);assert.equal(result.spec.catalogCategories.length,4);
  cloneCtx=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:"block"});
  const cloneBlocked=[],cloneErrors=[];await cloneCtx.route("**/*",r=>r.request().url()===cloneOrigin?r.fulfill({body:result.html,contentType:"text/html"}):(cloneBlocked.push(r.request().url()),r.abort()));
  const p=await cloneCtx.newPage();p.on("pageerror",e=>cloneErrors.push(e.message));await p.goto(cloneOrigin);
  const bounds=async()=>({grid:await metrics(p,".catalog-grid"),filter:await metrics(p,".catalog-filters"),card:await metrics(p,".catalog-card >> nth=0"),hero:await metrics(p,".catalog-source-panel >> nth=0")});
  const d=await bounds();await p.setViewportSize({width:390,height:844});const m=await bounds();await p.setViewportSize({width:1440,height:900});
  for(const [a,b] of [[desktop,d],[mobile,m]])for(const k of ["grid","filter","card"]){assert(Math.abs(a[k].x-b[k].x)<=2,JSON.stringify({k,expected:a[k],got:b[k]}));assert(Math.abs(a[k].width-b[k].width)<=2,JSON.stringify({k,expected:a[k],got:b[k]}));assert(Math.abs(a[k].y-b[k].y)<=2,JSON.stringify({k,expected:a[k],got:b[k]}));assert(b[k].scrollWidth<=b[k].viewport);}
  assert.equal(d.card.bg,desktop.card.bg);assert.equal(m.card.bg,mobile.card.bg);
  for(const [a,b] of [[desktop,d],[mobile,m]]){for(const k of ["x","y","width","height"])assert(Math.abs(a.hero[k]-b.hero[k])<=2,JSON.stringify({part:"hero",key:k,expected:a.hero,got:b.hero}));assert(Math.abs(a.card.height-b.card.height)<=6);assert(Math.abs(a.filter.height-b.filter.height)<=2);}
  assert.equal(await p.locator(".catalog-card button").first().evaluate(e=>getComputedStyle(e).backgroundColor),await page.locator(".product-card button").first().evaluate(e=>getComputedStyle(e).backgroundColor));
  assert(await p.locator("main").evaluate(n=>{const a=[...n.children];return a.findIndex(x=>x.matches(".source-panel"))<a.findIndex(x=>x.matches(".catalog-section"))&&a.findIndex(x=>x.matches(".catalog-section"))<a.findLastIndex(x=>x.matches(".source-panel"));}));
  const screenshotArg=process.argv.find(a=>a.startsWith("--comparison="));
  if(screenshotArg){
   const shot=async(view,y)=>{await view.evaluate(y=>scrollTo(0,y),y);await view.waitForTimeout(200);return (await view.screenshot()).toString("base64");};
   const sourceHero=await shot(page,0),cloneHero=await shot(p,0),sourceCatalog=await shot(page,desktop.filter.y-60),cloneCatalog=await shot(p,d.filter.y-60);
   const comparison=await browser.newPage({viewport:{width:1800,height:1200}});try{
    await comparison.setContent(`<!doctype html><meta charset="utf-8"><style>body{margin:0;padding:22px;font:24px system-ui;background:#eef1f5;color:#172033}h1{font-size:30px;margin:0 0 10px}p{font-size:17px;margin:0 0 12px}.pair{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin:10px 0}figure{margin:0;background:white;border:1px solid #999;border-radius:8px;overflow:hidden}figcaption{font-size:19px;padding:8px}img{display:block;width:100%;height:auto}</style><h1>ShopSphere holdout — actual rendered source vs agent output</h1><p>Licensed local source runtime, external photos replaced with neutral media. Reconstruction uses observed labels, synthetic prices/ratings, no real checkout.</p><div class="pair"><figure><figcaption>Source: landing page</figcaption><img src="data:image/png;base64,${sourceHero}"></figure><figure><figcaption>Reconstructed: landing page</figcaption><img src="data:image/png;base64,${cloneHero}"></figure></div><div class="pair"><figure><figcaption>Source: category filters and product grid</figcaption><img src="data:image/png;base64,${sourceCatalog}"></figure><figure><figcaption>Reconstructed: functional filters and product grid</figcaption><img src="data:image/png;base64,${cloneCatalog}"></figure></div>`);
    await comparison.screenshot({path:resolve(screenshotArg.slice("--comparison=".length)),fullPage:true});
   }finally{await comparison.close();}
   await p.evaluate(()=>scrollTo(0,0));
  }
  await p.getByRole("button",{name:"Explore Collection",exact:true}).click();assert(await p.locator(".catalog-section").evaluate(e=>Math.abs(e.getBoundingClientRect().top)<=32));
  const grid=p.locator(".catalog-grid"),names=()=>grid.locator("article h3").allTextContents();
  await p.getByLabel("Search products").fill("headphones");assert.deepEqual(await names(),["Premium Wireless Headphones"]);await p.getByRole("button",{name:"Clear all",exact:true}).click();
  await p.getByLabel("Category: Electronics").check();assert.deepEqual(await names(),["Premium Wireless Headphones","Professional Digital Camera","Smart Wireless Speaker","Mechanical Gaming Keyboard"]);
  const electronics=result.spec.content.records.filter(r=>r.group==="Electronics"),max=Math.min(...electronics.map(r=>r.demoPrice));await p.getByLabel("Maximum demo price").fill(String(max));assert.deepEqual(await names(),electronics.filter(r=>r.demoPrice<=max).map(r=>r.label));
  await p.getByRole("button",{name:"Clear all",exact:true}).click();await p.getByLabel("Minimum demo rating").selectOption("45");assert.deepEqual(await names(),result.spec.content.records.filter(r=>r.demoRating>=45).map(r=>r.label));
  await p.getByRole("button",{name:"Clear all",exact:true}).click();await p.getByLabel("Sort products").selectOption("high");assert.deepEqual(await names(),[...result.spec.content.records].sort((a,b)=>b.demoPrice-a.demoPrice).map(r=>r.label));
  await p.getByRole("button",{name:"Clear all",exact:true}).click();await grid.getByRole("button",{name:"Add to cart",exact:true}).first().click();await p.getByRole("button",{name:"Cart (1)",exact:true}).click();await p.getByRole("button",{name:"Increase quantity"}).click();
  const price=result.spec.content.records[0].demoPrice;
  assert(await p.getByText("Cart subtotal · $"+(2*price).toFixed(2),{exact:true}).isVisible());await p.reload();await p.getByRole("button",{name:"Cart (2)",exact:true}).click();
  await p.getByRole("button",{name:"Decrease quantity"}).click();assert(await p.getByText("Cart subtotal · $"+price.toFixed(2),{exact:true}).isVisible());
  await p.getByRole("button",{name:"Preview simulated checkout"}).click();assert(await p.getByText("Demo checkout only. No order or payment sent.",{exact:true}).isVisible());
  await p.getByRole("button",{name:"Remove",exact:true}).click();assert(await p.getByText("Cart subtotal · $0.00",{exact:true}).isVisible());
  assert.deepEqual(cloneBlocked,[]);assert.deepEqual(cloneErrors,[]);
  if(process.argv.includes("--offline-export")){
   const temp=await mkdtemp(resolve(tmpdir(),"catalog-export-"));let server,serverStopped;
   try{
    const file=resolve(temp,"offline catalog.html");await writeFile(file,result.html);
    for(const [name,bytes] of Object.entries(result.projectFiles))await writeFile(resolve(temp,name),bytes);
    const reserve=createServer();await new Promise((ok,bad)=>{reserve.once("error",bad);reserve.listen(0,"127.0.0.1",ok);});const port=reserve.address().port;await new Promise(ok=>reserve.close(ok));
    const local="http://127.0.0.1:"+port;server=spawn(process.execPath,[resolve(temp,"server.mjs"),String(port)],{cwd:temp,stdio:["ignore","pipe","pipe"]});
    serverStopped=new Promise(ok=>server.once("close",ok));await new Promise((ok,bad)=>{const timer=setTimeout(()=>bad(Error("Editable catalog server startup timed out")),5000);server.once("error",bad);server.stdout.once("data",b=>{clearTimeout(timer);assert.match(String(b),/Open http/);ok();});server.once("exit",()=>{clearTimeout(timer);bad(Error("Editable server exited"));});});
    for(const [label,url] of [["standalone file",pathToFileURL(file).href],["editable source export",local]]){
     const exportCtx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:"block",offline:label==="standalone file"});const external=[];
     try{
      await exportCtx.route("**/*",r=>{const u=new URL(r.request().url());if(label==="editable source export"&&u.origin!==local){external.push(r.request().url());return r.abort();}if(label==="standalone file"&&u.protocol!=="file:"){external.push(r.request().url());return r.abort();}return r.continue();});
      const p=await exportCtx.newPage();await p.goto(url);await p.getByRole("button",{name:"Add to cart",exact:true}).first().click();
      await p.getByRole("button",{name:"Cart (1)",exact:true}).click();assert(await p.getByText("Cart subtotal · $"+result.spec.content.records[0].demoPrice.toFixed(2),{exact:true}).isVisible());
      await p.reload();await p.getByRole("button",{name:"Cart (1)",exact:true}).click();assert(await p.getByText("Cart subtotal · $"+result.spec.content.records[0].demoPrice.toFixed(2),{exact:true}).isVisible());
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.deepEqual(external,[]);
      console.log("PASS "+label+" actual offline cart and reload");
     }finally{await exportCtx.close();}
    }
   }finally{if(server){if(server.exitCode===null)server.kill("SIGTERM");await serverStopped;}await rm(temp,{recursive:true,force:true});}
  }
  console.log(JSON.stringify({generated:{desktop:d,mobile:m},limitations:["source prices, ratings, photos and payment not reproduced","whole header, gradient, typography details and exact overall grid height differ","no variant, delivery or real inventory backend"],cloneBlocked,cloneErrors}));
 }
}finally{await cloneCtx?.close();await ctx?.close();await browser.close();}
