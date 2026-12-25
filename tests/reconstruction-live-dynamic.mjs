// Separate, explicit live smoke test for a site provided as a scraping sandbox.
// Requires a locally built restricted renderer; no model, secrets or host network for Chromium.
import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {createServer} from "node:net";
import {chromium} from "playwright";
import {mkdtemp,writeFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
const probe=createServer();
await new Promise(r=>probe.listen(0,"127.0.0.1",r));
const port=probe.address().port;await new Promise(r=>probe.close(r));
const base="http://127.0.0.1:"+port;
const server=spawn(process.execPath,["node_modules/next/dist/bin/next","start","--hostname","127.0.0.1","--port",String(port)],{env:{...process.env,RECON_MODEL_ENABLED:"0",RECON_DYNAMIC_ENABLED:"1",NEXT_TELEMETRY_DISABLED:"1"},stdio:["ignore","pipe","pipe"]});
server.stdout.resume();server.stderr.resume();
try {
  for(let i=0;;i++){
    if(server.exitCode!==null||i===100)throw Error("Production server startup failed");
    try{await fetch(base,{redirect:"manual",signal:AbortSignal.timeout(1000)});break;}catch{await new Promise(r=>setTimeout(r,100));}
  }
  const url="https://quotes.toscrape.com/js/";
  const reconstruct=async body=>{
    const response=await fetch(base+"/api/reconstruct",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({url,...body}),signal:AbortSignal.timeout(120000)});
    const result=await response.json();
    assert.equal(response.status,200,"Public sandbox API error: "+String(result.error||"").slice(0,200));return result;
  };
  const baseline=await reconstruct({});
  assert.equal(baseline.evidence.coverage.possibleClientShell,true,"Static capture no longer indicates a dynamic shell");
  const result=await reconstruct({isolatedInlineConfirmed:true,isolatedScriptsConfirmed:true});
  const e=result.evidence;
  console.log("Live observation status:",JSON.stringify({mode:e.captureMode,status:e.dynamicObservation,eligible:e.scriptResourcesEligible,prepared:e.scriptResourcesPrepared,records:e.records?.length,warnings:e.warnings}));
  assert(["isolated-script-render","isolated-inline-render"].includes(e.captureMode),"Live source did not recover additional evidence");
  assert.equal(e.dynamicObservation,"recovered");
  assert(e.records.length>=(baseline.evidence.records||[]).length+2,"Need at least two extra live semantic labels");
  assert(e.records.some(x=>x.group==="Quoted authors"),"No attributed quotation-card labels recovered");
  assert.equal(e.coverage.sourceInteractionsObserved,false);
  assert.equal(result.spec.planning.mode,"deterministic");
  assert.equal(result.spec.profile,"content");
  assert.equal(result.validation.status,"local-checks-passed",JSON.stringify(result.validation.checks));
  assert(!Object.hasOwn(e,"scriptCandidates"));
  const temp=await mkdtemp(join(tmpdir(),"reconstruction-live-"));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined});
  try{
    const file=join(temp,"standalone.html");await writeFile(file,result.html,"utf8");
    const context=await browser.newContext({offline:true});
    const page=await context.newPage();
    await page.goto(pathToFileURL(file).href);
    await page.getByRole("button",{name:"Save",exact:true}).first().click();
    await page.getByRole("button",{name:"Saved",exact:true}).click();
    assert.equal(await page.locator("article").count(),1);
    await page.reload();await page.getByRole("button",{name:"Saved",exact:true}).click();
    assert.equal(await page.locator("article").count(),1);
    await context.close();
  }finally{await browser.close();await rm(temp,{recursive:true,force:true});}
  console.log("PASS: live dynamic URL -> isolated render -> semantic evidence -> verified offline export and persistence");
}finally{
  server.kill("SIGTERM");await new Promise(r=>{if(server.exitCode!==null)r();else server.once("exit",r);});
}
