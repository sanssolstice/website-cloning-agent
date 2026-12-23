import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chromium } from "playwright";
import { createServer } from "node:net";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
const probe=createServer();
await new Promise(r=>probe.listen(0,"127.0.0.1",r));
const port=probe.address().port;await new Promise(r=>probe.close(r));
const base="http://127.0.0.1:"+port;
const server=spawn(process.execPath,["node_modules/next/dist/bin/next","start","--hostname","127.0.0.1","--port",String(port)],{env:{...process.env,RECON_MODEL_ENABLED:"0",RECON_CHROMIUM_PATH:process.env.CHROMIUM_PATH||process.env.RECON_CHROMIUM_PATH||""},stdio:["ignore","pipe","pipe"]});
let log="";
server.stdout.on("data",x=>log+=x);server.stderr.on("data",x=>log+=x);
try {
 for(let i=0;;i++){
   if(server.exitCode!==null||i===100)throw Error("Server startup failed: "+log);
   try{await fetch(base,{redirect:"manual"});break;}catch{await new Promise(r=>setTimeout(r,100));}
 }
 for(const path of ["analyze","generate","modify"]){
  const res=await fetch(base+"/api/"+path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({url:"http://127.0.0.1",projectDirectory:"/tmp"})});assert.equal(res.status,410);
 }
 for(const [body,extra,status] of [[{url:"http://127.0.0.1"}, {},400],[{url:"https://example.com",modelEndpoint:"http://localhost"}, {},400],[{url:"https://example.com"},{Origin:"https://foreign.example"},403],[{url:"x".repeat(9000)}, {},400]]){
  const res=await fetch(base+"/api/reconstruct",{method:"POST",headers:{"Content-Type":"application/json",...extra},body:JSON.stringify(body)});assert.equal(res.status,status);
 }
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true});
 try{
  const page=await browser.newPage();
  await page.goto(base);await page.waitForURL("**/reconstruct");
  await page.getByLabel("Public website URL").fill("http://127.0.0.1");
  await page.getByRole("button",{name:"Reconstruct",exact:true}).click();
  await page.locator("p[role=alert]").waitFor();assert((await page.locator("p[role=alert]").textContent()).includes("Private"));
  console.log("PASS: production dashboard redirect, retired endpoints, private address, invalid JSON shape, oversized request, origin restriction, UI error");
  // Optional separate real-world smoke test; no model usage or automated arbitrary crawling.
  if(process.env.RECON_SMOKE_URL){
   await page.getByLabel("Public website URL").fill(process.env.RECON_SMOKE_URL);
   await page.getByRole("button",{name:"Reconstruct",exact:true}).click();
   const download=page.getByRole("button",{name:"Download standalone HTML"});
   await Promise.race([page.locator("p[role=alert]").waitFor({timeout:60000}),download.waitFor({timeout:60000})]);
   if(await page.locator("p[role=alert]").isVisible())throw Error("Public URL smoke failed: "+await page.locator("p[role=alert]").textContent());
   assert.equal(await page.locator("iframe").count(),1);
   const verification=page.getByRole("heading",{name:/Local verification:/});
   const detail=await verification.locator("..").innerText();
   if(process.env.RECON_EXPECT_SHELL==="1"){
    assert(await page.getByText(/Limited source coverage: possible client-rendered interface/).isVisible(),"Possible client shell not reported");
    console.log("PASS: partial dynamic source reported separately from local browser checks");
   }else assert(await page.getByRole("heading",{name:"Local verification: local-checks-passed",exact:true}).isVisible(),detail);
   if(process.env.RECON_REQUIRE_STYLES==="1")assert(await page.getByText(/Visual adaptation:.*[12] linked source stylesheet/).isVisible(),"No stylesheet observed");
   if(process.env.RECON_REQUIRE_ROUTES==="1"){assert(await page.getByText("Observed page navigation",{exact:false}).isVisible(),"No observed-route verification");assert(await page.getByText("Return from observed page",{exact:false}).isVisible());}
   if(process.env.RECON_SMOKE_PROFILE)assert(await page.getByRole("heading",{name:new RegExp(" · "+process.env.RECON_SMOKE_PROFILE+" prototype$")}).isVisible(),"Incorrect profile for smoke site");
   if(process.env.RECON_EXPECT_SHELL!=="1"){
    const temp=await mkdtemp(join(tmpdir(),"reconstruction-export-"));
    const context=await browser.newContext({offline:true});
    try{
     const transferred=page.waitForEvent("download");await download.click();
     const file=join(temp,"standalone.html");await (await transferred).saveAs(file);
     const local=await context.newPage();await local.goto(pathToFileURL(file).href);
     await local.getByRole("button",{name:"Save",exact:true}).first().click();
     await local.getByRole("button",{name:"Saved",exact:true}).click();
     assert.equal(await local.locator("article").count(),1);
     await local.reload();await local.getByRole("button",{name:"Saved",exact:true}).click();
     assert.equal(await local.locator("article").count(),1);
     console.log("PASS: downloaded HTML runs offline and saved items persist across reload");
    }finally{await context.close();await rm(temp,{recursive:true,force:true});}
   }
   console.log("PASS: public URL returned preview; source parity requires separate verification");
  }
 }finally{await browser.close();}
}finally{
 server.kill("SIGTERM");await new Promise(r=>{if(server.exitCode!==null)r();else server.once("exit",r);});
}
