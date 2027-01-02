import test from "node:test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { inferSpec } from "../lib/reconstruction/spec.mjs";
import { renderStandalone } from "../lib/reconstruction/runtime.mjs";
test("classifies evidence without hardcoded domain",()=>{
  for(const [title,profile] of [["Music and playlists","music"],["Shop products","commerce"],["Tasks and boards","workspace"],["Welcome","content"]])assert.equal(inferSpec({url:"https://example.com",title}).profile,profile);
});
test("records unsupported private integrations and strips source query",()=>{
  const s=inferSpec({url:"https://example.com/music?secret=x",title:"Music",buttons:["Play"]});
  assert.equal(s.source,"https://example.com/music");
  assert.equal(s.capabilities.find(x=>x.id==="play").basis,"observed-signal");
  assert.equal(s.capabilities.find(x=>x.id==="external").implementation,"unavailable");
});
test("source injection is inert",()=>{
  const result=renderStandalone({url:"https://example.com",title:"</script><script>alert(1)</script>",colors:{accent:"red;bad"}});
  assert(!result.html.includes("</script><script>alert(1)</script>"));assert.equal(result.spec.theme.accent,"#5b6cf0");
  assert(result.html.includes("connect-src 'none'"));
});
test("rejects credentials and non-web schemes",()=>{
  for(const url of ["file:///etc/passwd","https://user:pass@example.com"])assert.throws(()=>inferSpec({url}));
});
import { publicIPv4, validateUrl } from "../lib/reconstruction/capture.mjs";
test("capture rejects internal/special routes",()=>{
 for(const ip of ["127.0.0.1","169.254.169.254","10.0.0.1","192.168.1.1","100.64.2.3","198.18.0.1","192.0.2.1","198.51.100.10","203.0.113.1","::1"])assert.equal(publicIPv4(ip),false);
 assert.equal(publicIPv4("8.8.8.8"),true);
 for(const u of ["http://127.0.0.1","http://localhost","http://[::1]","http://example.com:8080"])assert.throws(()=>validateUrl(u));
});
import { modelConfig, modelEvidence, planReconstruction, validateModelDecision } from "../lib/reconstruction/model.mjs";
import { createServer } from "node:http";
const modelInput={url:"https://sample.example/path?secret=secret-value",title:"Music playlists",headings:["Store products","Music library"],controls:["Play","Search"],links:[{label:"Catalog",href:"https://example.com/private?key=hidden"}]};
test("operator model config rejects unsafe endpoint and remote HTTP",()=>{
  assert.equal(modelConfig({}),null);
  for(const url of ["https://key:password@host/v1","https://host/v1?k=x","http://host/v1","file:///tmp/host"]){
    assert.throws(()=>modelConfig({RECON_MODEL_ENABLED:"1",RECON_MODEL_BASE_URL:url,RECON_MODEL_NAME:"model"}));
  }
  assert.equal(modelConfig({RECON_MODEL_ENABLED:"1",RECON_MODEL_BASE_URL:"http://localhost:11434/v1/",RECON_MODEL_NAME:"local"}).url,"http://localhost:11434/v1/chat/completions");
});
test("model input omits source URLs and output is schema-checked",()=>{
  const signals=modelEvidence(modelInput);
  assert(!JSON.stringify(signals).includes("secret-value")); assert(!JSON.stringify(signals).includes("hidden"));
  for(const decision of [{profile:"music",layout:"list",evidenceIndices:[99]},{profile:"other",layout:"list",evidenceIndices:[0]},{profile:["music"],layout:"list",evidenceIndices:[0]},{profile:"workspace",layout:"list",evidenceIndices:[0]},{profile:"music",layout:"list",evidenceIndices:[0],code:"alert(1)"}])assert.throws(()=>validateModelDecision(decision,signals));
});
test("mock HTTP model influences runtime through validated decision; no provider needed by default",async()=>{
  let observed=false;let mode="success";
  const server=createServer(async(req,res)=>{
    let raw="";for await(const chunk of req)raw+=chunk;
    const body=JSON.parse(raw);
    observed=req.url==="/v1/chat/completions"&&req.headers.authorization==="Bearer test-key"&&body.model==="mock"&&!raw.includes("secret-value")&&!raw.includes("hidden");
    if(mode==="error"){res.writeHead(503).end();return;}
    if(mode==="oversize"){res.end("x".repeat(66000));return;}
    if(mode==="redirect"){res.writeHead(302,{location:"http://127.0.0.1:1/"}).end();return;}
    res.setHeader("Content-Type","application/json");
    res.end(JSON.stringify({choices:[{message:{content:mode==="invalid"?"not-json":JSON.stringify({profile:"commerce",layout:"list",evidenceIndices:[1]})}}]}));
  });
  await new Promise(r=>server.listen(0,"127.0.0.1",r));
  const env={RECON_MODEL_ENABLED:"1",RECON_MODEL_BASE_URL:"http://127.0.0.1:"+server.address().port+"/v1",RECON_MODEL_NAME:"mock",RECON_MODEL_API_KEY:"test-key"};
  try{
    let p=await planReconstruction(modelInput,{env:{}});assert.equal(p.planning.mode,"deterministic");assert.equal(p.profile,"music");assert(!observed);
    p=await planReconstruction(modelInput,{env});assert(observed);assert.equal(p.planning.mode,"model-assisted");assert.equal(p.profile,"commerce");
    const r=renderStandalone(modelInput,p);assert.equal(r.spec.profile,"commerce");assert.equal(r.spec.layout,"list");assert.equal(r.spec.planning.mode,"model-assisted");
    for(const bad of ["error","oversize","invalid","redirect"]){mode=bad;p=await planReconstruction(modelInput,{env});assert.equal(p.planning.mode,"fallback");assert.equal(p.profile,"music");assert(!JSON.stringify(p).includes("test-key"));}
  }finally{await new Promise(r=>{server.closeAllConnections();server.close(r);});}
});

import {safeRoute,routeCandidates,discoverRoutes} from "../lib/reconstruction/capture.mjs";
test("route discovery limits links, rejects origin, actions, query, escaped paths",async()=>{
 const root="https://example.com/";
 for(const raw of ["https://evil.example/about","/about?session=secret","/docs#fragment","/catalog/delete/1","/catalog/%2e%2e/private","/login","/api/docs","/catalog/private%2Fdata","http://example.com/about","/docs/reset-password","/catalog/checkout"])assert.equal(safeRoute(raw,root),null,raw);
 assert.equal(safeRoute("/about",root),"https://example.com/about");
 const e={url:root,links:[{href:root+"about",label:"About",eligible:true,navigation:true},{href:root+"docs",label:"Docs",eligible:true},{href:root+"blog",label:"Blog",eligible:true},{href:root+"pricing",label:"Pricing",eligible:false}]};
 assert.deepEqual(routeCandidates(e).map(x=>x.label),["About","Docs"]);
 const result=await discoverRoutes(e,async url=>{if(url.endsWith("/docs"))throw Error("timeout");return {url,title:"About Demo",headings:["Intro"],records:[{label:"Alpha",group:"Public examples",body:"raw excluded"},{label:"Alpha",group:"Public examples"},{label:"private@example.com"}]};});
 assert.deepEqual(result.map(x=>x.status),["observed","unavailable"]);
 const s=inferSpec({...e,title:"Demo",routes:result});assert.equal(s.routes.length,1);assert.equal(s.routes[0].title,"About Demo");assert.deepEqual(s.routes[0].records,[{label:"Alpha",group:"Public examples"}]);assert(!JSON.stringify(result[0]).includes("raw excluded"));
 assert.equal((await discoverRoutes(e,async()=>({url:"https://evil.example/about",title:"evil",headings:[]})))[0].status,"unavailable");
});

import {safeStylesheet} from "../lib/reconstruction/capture.mjs";
import {visualTokens} from "../lib/reconstruction/spec.mjs";
test("visual adaptation accepts only bounded numeric / enum tokens and safe same-origin CSS",()=>{
 const root="https://example.com/catalog";
 for(const s of ["https://evil.example/a.css","/a.css?secret=1","/admin/a.css","/a.css#f","/a.js","/a%2fhidden.css","http://example.com/a.css"])assert.equal(safeStylesheet(s,root),null);
 assert.equal(safeStylesheet("/assets/site.css",root),"https://example.com/assets/site.css");
 const v=visualTokens({visual:{fontFamily:"Georgia;evil()",bodySize:999,headingSize:-2,radius:999,navMode:"top"},mobile:{headingSize:0}});
 assert.equal(v.font,"serif");assert.equal(v.bodySize,19);assert.equal(v.headingSize,27);assert.equal(v.radius,24);assert.equal(v.mobileHeading,24);
 const result=renderStandalone({url:root,title:"Sample",visual:{fontFamily:"evil-css();",navMode:"top",bodySize:17,headingSize:45}});
 assert(!result.html.includes("evil-css"));assert.equal(result.spec.visual.navMode,"top");assert(result.html.includes("--body-size:17px"));
});

test("low-contrast source text and accent receive readable local colors",()=>{
 const s=inferSpec({url:"https://example.com",title:"Demo",colors:{background:"#fff",text:"#fff",accent:"#000"}});
 assert.equal(s.theme.text,"#141414");assert.equal(s.theme.accentText,"#ffffff");
});

import {summarizeMetadata,metadataSignals,captureCoverage} from "../lib/reconstruction/metadata.mjs";
test("schema metadata uses type counts only, not arbitrary source payloads",()=>{
 const raw=JSON.stringify({"@graph":[{"@type":"Product","name":"secret product","offers":{"price":999,"token":"secret"}},{"@type":"FAQPage","mainEntity":[{"@type":"Question","name":"private text"}]},{"@type":"MusicPlaylist","track":[{"@type":"MusicRecording"}]},{"@type":"Ignored","unknown":{"@type":"Product"}}]});
 const m=summarizeMetadata([raw,"bad JSON","x".repeat(140000)]);
 assert.equal(m.parsed,1);assert.equal(m.malformed,2);assert.deepEqual(metadataSignals(m),["product catalog","FAQ","music playlist","music track"]);
 assert(!JSON.stringify(m).includes("secret"));assert.equal(m.types.find(x=>x.type==="Product").count,1);
 const coverage=captureCoverage(m,{executableScripts:3,visibleMainChars:20,emptyMount:true});assert.equal(coverage.mode,"metadata-assisted");assert.equal(coverage.sourceInteractionsObserved,false);
 assert.equal(captureCoverage({types:[]},{executableScripts:3,visibleMainChars:20}).mode,"possible-client-shell");
 assert.equal(captureCoverage(m,{executableScripts:1,visibleMainChars:900}).mode,"static-visible");
 const spec=inferSpec({url:"https://example.com",title:"Portal",metadata:summarizeMetadata(['{"@type":"FAQPage"}']),coverage,headings:[]});
 assert(spec.extensions.faq);assert(spec.content.metadataOnly);assert.equal(spec.content.headings[0],"Demo FAQ 1");
});
test("analytics signals select local dashboard, not source account services",()=>{
 const spec=inferSpec({url:"https://example.com",title:"Metrics dashboard",headings:["Analytics overview","Charts","Monthly reports"],controls:["Date range"]});
 assert.equal(spec.profile,"analytics");assert(spec.capabilities.some(x=>x.id==="range"));assert.equal(spec.capabilities.find(x=>x.id==="external").implementation,"unavailable");
});
test("semantic collection records enable independent composable navigation",()=>{
 const records=Array.from({length:9},(_,i)=>({label:"Sample "+i,group:i<4?"North":"South"}));
 const spec=inferSpec({url:"https://example.com/collections",title:"Reference",headings:["Heading"],records});
 assert.equal(spec.profile,"content");
 assert.deepEqual(spec.extensions,{ride:false,localAudio:false,videoPlayer:false,documents:false,blockEditor:false,chat:false,faq:false,disclosures:[],sortable:false,grouped:true,paginated:true,detailView:true,conversions:[],checklist:[],taskList:false,kanban:false,tabs:[],calculator:false,tableColumns:[]});
 assert.equal(spec.content.headings.length,9);
 assert(spec.capabilities.some(c=>c.id==="pagination"&&c.basis==="inferred"));
 assert.equal(inferSpec({url:"https://example.com",title:"Music playlists",records}).extensions.detailView,false);
});

import {captureRenderedSnapshot,MAX_SNAPSHOT_BYTES} from "../lib/reconstruction/capture.mjs";
test("rendered snapshots reject private source URLs, empty bodies and oversize markup before browser startup",async()=>{
 for(const [url,html] of [["http://127.0.0.1/","<h1>Private</h1>"],["file:///tmp/a.html","<h1>File</h1>"],["https://example.com"," "],["https://example.com","é".repeat(MAX_SNAPSHOT_BYTES/2+1)]]){
   await assert.rejects(captureRenderedSnapshot(url,html));
 }
});

test("unit conversion composes only on specific visible intent and unit pairs",()=>{
 const base={url:"https://example.com/tools",title:"Unit converter"};
 assert.deepEqual(inferSpec({...base,headings:["Celsius to Fahrenheit","Miles to Kilometres","KG to LBS"]}).extensions.conversions,["temperature","distance","mass"]);
 assert.deepEqual(inferSpec({...base,title:"Measurement reference",headings:["Celsius and Fahrenheit","Kilograms and Pounds"]}).extensions.conversions,[]);
 assert.deepEqual(inferSpec({...base,headings:["Foreign exchange converter", "USD and EUR"]}).extensions.conversions,[]);
 assert.deepEqual(inferSpec({...base,headings:["Celsius"],controls:["Convert"]}).extensions.conversions,[]);
 const spec=inferSpec({...base,headings:["Celsius","Fahrenheit"],controls:["Convert"],records:[{label:"A",group:"One"},{label:"B",group:"Two"}]});
 assert(spec.extensions.detailView);assert(spec.capabilities.some(c=>c.id==="convert-temperature"&&c.basis==="observed-signal"));
});

import {containerArguments,isolatedRender} from "../lib/reconstruction/isolated-dynamic.mjs";
test("isolated dynamic runner uses fixed image, no host mounts or network, and rejects unsafe inputs before Docker",async()=>{
 const args=containerArguments("recon-render-11111111-1111-4111-8111-111111111111");
 assert.equal(args[args.indexOf("--network")+1],"none");
 assert.equal(args[args.indexOf("--pull")+1],"never");
 assert.equal(args[args.indexOf("--user")+1],"pwuser");
 assert(args.includes("--read-only")&&args.includes("no-new-privileges")&&args.includes("--pids-limit"));
 assert.equal(args.at(-1),"reconstruction-renderer:local");
 assert(!args.includes("--privileged")&&!args.includes("--volume")&&!args.includes("--mount")&&!args.includes("seccomp=unconfined"));
 assert.throws(()=>containerArguments("--privileged"));
 await assert.rejects(isolatedRender(""));
 await assert.rejects(isolatedRender("x".repeat(2*1024*1024+1)));
});

import {classifyRendererFailure} from "../lib/reconstruction/isolated-dynamic.mjs";
test("renderer failure diagnostics are bounded phase codes, not raw logs",()=>{
 assert.equal(classifyRendererFailure(1,"RECON_RENDER_ERROR:browser-sandbox\n"),"Isolated renderer failed (browser-sandbox)");
 assert.equal(classifyRendererFailure(125,"private host information"),"Isolated renderer could not start (Docker configuration)");
 assert.equal(classifyRendererFailure(1,"RECON_RENDER_ERROR:private source text\n"),"Isolated renderer exited without a recognized diagnostic");
 assert(!classifyRendererFailure(1,"source secret").includes("secret"));
});

import {visualReference} from "../lib/reconstruction/spec.mjs";
import {compareTypography} from "../lib/reconstruction/verify.mjs";
test("visual comparison preserves observed sizes and explicitly reports deviations and missing evidence",()=>{
 const ref=visualReference({visual:{bodySize:17,headingSize:100},mobile:{bodySize:16,headingSize:14}});
 const audit=compareTypography(ref,{desktopBody:17,desktopHeading:64,mobileBody:17,mobileHeading:24});
 assert.deepEqual(audit.map(x=>x.status),["within-2px","different","within-2px","different"]);
 assert.equal(audit[1].delta,-36);assert.equal(audit[3].delta,10);
 const missing=visualReference({visual:{bodySize:0,headingSize:null},mobile:{headingSize:16}});
 assert(compareTypography(missing,{desktopBody:15}).every(x=>x.status==="unobserved"));
});

test("Chromium sandbox compatibility preserves outer capability drop and a restrictive seccomp default",async()=>{
 const {readFile}=await import("node:fs/promises");
 const config=JSON.parse(await readFile(new URL("../docker/playwright-seccomp.json",import.meta.url),"utf8"));
 assert.equal(config.defaultAction,"SCMP_ACT_ERRNO");
 const chroot=config.syscalls.filter(x=>x.names.includes("chroot"));
 assert.equal(chroot.length,1);assert.equal(chroot[0].action,"SCMP_ACT_ALLOW");
 assert.deepEqual(chroot[0].includes,{});
 const args=containerArguments("recon-render-11111111-1111-4111-8111-111111111111");
 assert.equal(args[args.indexOf("--cap-drop")+1],"ALL");
 assert(!args.includes("--cap-add")&&!args.includes("--privileged")&&!args.includes("seccomp=unconfined"));
});

import {improveShellEvidence} from "../lib/reconstruction/capture.mjs";
test("inline rendering requires both opt-ins, only on likely shells, and falls back without leaking errors",async()=>{
 const initial={headings:["Welcome"],controls:[],records:[],metadata:{types:[]},coverage:{possibleClientShell:true,mode:"possible-client-shell"},warnings:[]};
 let calls=0;
 const render=async()=>{calls++;return "<h1>Welcome</h1><h2>New</h2>";};
 const observe=async()=>({...initial,headings:["Welcome","New"]});
 const opts={render,observe};
 assert.equal(await improveShellEvidence(initial,"<main/>","https://example.com",{...opts,enabled:true}),initial);
 assert.equal((await improveShellEvidence(initial,"<main/>","https://example.com",{...opts,requested:true})).dynamicObservation,"disabled");
 assert.equal((await improveShellEvidence({...initial,coverage:{possibleClientShell:false}},"<main/>","https://example.com",{...opts,requested:true,enabled:true})).dynamicObservation,"not-needed");
 assert.equal(calls,0);
 const result=await improveShellEvidence(initial,"<main/>","https://example.com",{...opts,requested:true,enabled:true});
 assert.equal(calls,1);assert.equal(result.captureMode,"isolated-inline-render");assert.equal(result.coverage.sourceInteractionsObserved,false);assert.deepEqual(result.headings,["Welcome","New"]);
 const noGain=await improveShellEvidence(initial,"<main/>","https://example.com",{...opts,observe:async()=>initial,requested:true,enabled:true});
 assert.equal(noGain.dynamicObservation,"no-gain");assert.deepEqual(noGain.headings,initial.headings);
 const failure=await improveShellEvidence(initial,"<main/>","https://example.com",{...opts,render:async()=>{throw Error("secret host diagnostic");},requested:true,enabled:true});
 assert.equal(failure.dynamicObservation,"failed");assert(!JSON.stringify(failure).includes("secret host diagnostic"));assert.deepEqual(failure.headings,initial.headings);
});

import {safeScript,validateBundle,MAX_SCRIPT_BYTES} from "../lib/reconstruction/script-bundle.mjs";
test("linked script policy is same-origin, bounded, and rejects queries, credentials and sensitive paths",async()=>{
 const root="https://example.com/catalog/";
 assert.equal(safeScript("assets/app.mjs",root),"https://example.com/catalog/assets/app.mjs");
 for(const x of ["https://cdn.example.com/app.js","http://example.com/app.js","/app.js?token=1","/app.js#x","/api/app.js","/auth/app.js","/a%20b.js","/app.html","https://user:pass@example.com/app.js","file:///tmp/app.js"])assert.equal(safeScript(x,root),null,x);
 const valid={url:root,scripts:[{url:"https://example.com/app.js",body:"document.title='Owned'"}]};
 assert.deepEqual(validateBundle(valid),valid);
 for(const x of [{...valid,scripts:[...valid.scripts,...valid.scripts]},{...valid,scripts:[{url:valid.scripts[0].url,body:"é".repeat(MAX_SCRIPT_BYTES)}]},{...valid,url:"https://example.com/foo?secret=1"},{...valid,scripts:[{url:"https://cdn.example.com/app.js",body:"x"}]}])assert.throws(()=>validateBundle(x));
});
test("linked resources load only with explicit secondary consent and never enter reconstructed evidence",async()=>{
 const initial={headings:[],controls:[],records:[],metadata:{types:[]},coverage:{possibleClientShell:true,mode:"possible-client-shell"},warnings:[],scriptCandidates:["https://example.com/app.js","https://other.example/app.js","https://example.com/api/private.js"]};
 let loaded=[],provided;
 const opts={requested:true,enabled:true,loadScript:async url=>{loaded.push(url);return "/* private source script marker */";},render:async(html,options)=>{provided=options;return "<h1>Recovered</h1>";},observe:async()=>({...initial,scriptCandidates:undefined,headings:["Recovered"]})};
 await improveShellEvidence(initial,"<main/>","https://example.com/",opts);assert.equal(loaded.length,0);assert.equal(provided,undefined);
 const result=await improveShellEvidence(initial,"<main/>","https://example.com/",{...opts,bundlesRequested:true});
 assert.deepEqual(loaded,["https://example.com/app.js"]);assert.equal(provided.bundle.scripts.length,1);assert.equal(result.captureMode,"isolated-script-render");assert.equal(result.scriptResourcesPrepared,1);assert(!JSON.stringify(result).includes("private source script marker"));
});

test("dynamic no-gain reports resource counts without exposing source paths or code",async()=>{
 const initial={headings:[],controls:[],records:[],metadata:{types:[]},coverage:{possibleClientShell:true,mode:"possible-client-shell"},warnings:[],scriptCandidates:["https://example.com/a.js","https://example.com/b.js"]};
 const result=await improveShellEvidence(initial,"<main/>","https://example.com/",{requested:true,enabled:true,bundlesRequested:true,loadScript:async url=>{if(url.endsWith("b.js"))throw Error("private host error");return "/* source marker */";},render:async()=>"<main/>",observe:async()=>({...initial})});
 assert.equal(result.dynamicObservation,"no-gain");assert.equal(result.scriptResourcesEligible,2);assert.equal(result.scriptResourcesPrepared,1);
 assert(!JSON.stringify(result).includes("source marker"));assert(!JSON.stringify(result).includes("private host error"));assert(!Object.hasOwn(result,"scriptCandidates"));
});

import {createModelBudget,parseModelContent,providerUsage} from "../lib/reconstruction/model.mjs";
test("model request limit resets by UTC day and counts failures",async()=>{
 let now=Date.parse("2026-12-25T23:59:59Z");
 const budget=createModelBudget(()=>now);
 assert(budget.reserve(2));assert(budget.reserve(2));assert(!budget.reserve(2));now+=2000;assert(budget.reserve(2));
 const env={RECON_MODEL_ENABLED:"1",RECON_MODEL_BASE_URL:"https://mock.example/v1",RECON_MODEL_NAME:"mock",RECON_MODEL_MAX_CALLS_PER_DAY:"1"};
 let calls=0;const fresh=createModelBudget();
 const opts={env,budget:fresh,fetchImpl:async()=>{calls++;return new Response("private diagnostic",{status:429});}};
 const first=await planReconstruction(modelInput,opts);const second=await planReconstruction(modelInput,opts);
 assert.equal(first.planning.reason,"rate-limited");assert.equal(first.planning.modelAttempted,true);assert.equal(second.planning.reason,"daily-limit");assert.equal(second.planning.modelAttempted,false);assert.equal(calls,1);
 assert(!JSON.stringify(first).includes("private diagnostic"));
});
test("provider compatibility accepts exactly one JSON fence and omits unsupported request fields by operator choice",async()=>{
 const decision={profile:"commerce",layout:"list",evidenceIndices:[1]};
 const text=JSON.stringify(decision);
 assert.deepEqual(parseModelContent("```json\n"+text+"\n```"),decision);
 assert.throws(()=>parseModelContent("prefix "+text));assert.throws(()=>parseModelContent("```json\n"+text+"\n``` suffix"));
 const env={RECON_MODEL_ENABLED:"1",RECON_MODEL_BASE_URL:"https://mock.example/v1",RECON_MODEL_NAME:"reasoning-model",RECON_MODEL_TOKEN_FIELD:"max_completion_tokens",RECON_MODEL_TEMPERATURE:"omit",RECON_MODEL_MAX_OUTPUT_TOKENS:"1000"};
 const p=await planReconstruction(modelInput,{env,budget:createModelBudget(),fetchImpl:async(_url,request)=>{
  const body=JSON.parse(request.body);assert.equal(body.max_completion_tokens,1000);assert(!Object.hasOwn(body,"temperature"));assert(!Object.hasOwn(body,"max_tokens"));assert(!Object.hasOwn(body,"response_format"));
  return Response.json({choices:[{message:{content:"```json\n"+text+"\n```"}}],usage:{prompt_tokens:123,completion_tokens:55,total_tokens:178,private:"omit"}});
 }});
 assert.equal(p.planning.mode,"model-assisted");assert.deepEqual(p.planning.usage,{inputTokens:123,outputTokens:55,totalTokens:178});assert(p.planning.elapsedMs>=0);
 assert.equal(providerUsage({total_tokens:-1}),undefined);
 assert.throws(()=>modelConfig({...env,RECON_MODEL_MAX_OUTPUT_TOKENS:"999999"}));assert.throws(()=>modelConfig({...env,RECON_MODEL_TOKEN_FIELD:"unsafe"}));
});
test("unambiguous interactive family cannot be downgraded by a plausible JSON plan",async()=>{
 const evidence={url:"https://fixture.example/",title:"Garden supply store",headings:["Seed products","Planters"],controls:["Add to basket","Checkout"]};
 const env={RECON_MODEL_ENABLED:"1",RECON_MODEL_BASE_URL:"https://mock.example/v1",RECON_MODEL_NAME:"mock"};
 const plan=await planReconstruction(evidence,{env,budget:createModelBudget(),fetchImpl:async(_url,request)=>{
  const input=JSON.parse(JSON.parse(request.body).messages[1].content);assert.equal(input.requiredProfile,"commerce");
  return Response.json({choices:[{message:{content:JSON.stringify({profile:"content",layout:"list",evidenceIndices:[0],workflowOrder:["collection"]})}}]});
 }});
 assert.equal(plan.planning.mode,"fallback");assert.equal(plan.planning.reason,"invalid-plan");
 assert.equal(plan.profile,"commerce");assert(plan.capabilities.some(c=>c.id==="cart"&&c.basis==="observed-signal"));
});
test("optional JSON response format is operator-selected, never trusted as validation",async()=>{
 const env={RECON_MODEL_ENABLED:"1",RECON_MODEL_BASE_URL:"https://mock.example/v1",RECON_MODEL_NAME:"mock",RECON_MODEL_RESPONSE_FORMAT:"json_object"};
 const result=await planReconstruction(modelInput,{env,budget:createModelBudget(),fetchImpl:async(_url,request)=>{
  assert.deepEqual(JSON.parse(request.body).response_format,{type:"json_object"});
  return Response.json({choices:[{message:{content:JSON.stringify({profile:"commerce",layout:"list",evidenceIndices:[999]})}}]});
 }});
 assert.equal(result.planning.mode,"fallback");assert.equal(result.planning.reason,"invalid-plan");
 assert.throws(()=>modelConfig({...env,RECON_MODEL_RESPONSE_FORMAT:"unsafe"}));
});
test("model failure reasons are bounded and obvious URL/email/credential labels are excluded",async()=>{
 const evidence={...modelInput,controls:[...modelInput.controls,"Contact person@example.com","https://example.com/private?key=x","Password: sample-secret"]};
 assert.deepEqual(modelEvidence(evidence),modelEvidence(modelInput));
 const env={RECON_MODEL_ENABLED:"1",RECON_MODEL_BASE_URL:"https://mock.example/v1",RECON_MODEL_NAME:"mock"};
 for(const [status,reason] of [[401,"access-denied"],[403,"access-denied"],[400,"request-rejected"],[429,"rate-limited"],[503,"provider-unavailable"]]){
  const p=await planReconstruction(evidence,{env,budget:createModelBudget(),fetchImpl:async()=>new Response("raw sensitive provider error",{status})});
  assert.equal(p.planning.reason,reason);assert(!JSON.stringify(p).includes("raw sensitive provider error"));assert.equal(p.planning.mode,"fallback");
 }
 const timed=await planReconstruction(evidence,{env,budget:createModelBudget(),fetchImpl:async()=>{throw new DOMException("private timeout details","TimeoutError")}});
 assert.equal(timed.planning.reason,"timeout");
});

test("checklist capability requires multiple bounded nonsensitive labels and ignores imported completion state",()=>{
 const base={url:"https://guide.example/checklist",title:"Field checklist",headings:["Field checklist"]};
 const spec=inferSpec({...base,checklist:["Pack notebook","Fill water bottle","Pack notebook","Accept terms","email@example.com","<script>alert(1)</script>"],checked:["Pack notebook"]});
 assert.deepEqual(spec.extensions.checklist,["Pack notebook","Fill water bottle"]);
 assert.equal(spec.capabilities.find(x=>x.id==="checklist").basis,"observed-signal");
 assert.deepEqual(inferSpec({...base,checklist:["Pack notebook"]}).extensions.checklist,[]);
 assert.deepEqual(inferSpec({...base,title:"Account checklist",checklist:["A","B"]}).extensions.checklist,[]);
 assert(!JSON.stringify(spec).includes("checked"));
});

test("model orders all grounded workflows without inventing or omitting modules",async()=>{
 const evidence={url:"https://fixture.example/tools",title:"Travel preparation checklist",headings:["Packing checklist","Distance converter","Kilometres to miles","FAQ"],controls:["Convert"],checklist:["Pack notebook","Fill water bottle"]};
 const base=await planReconstruction(evidence,{env:{}});
 assert.deepEqual(base.workflowOrder,["checklist","collection","conversion","help"]);
 const signals=modelEvidence(evidence),decision={profile:"content",layout:"list",evidenceIndices:[0],workflowOrder:["conversion","help","collection","checklist"]};
 assert.deepEqual(validateModelDecision(decision,signals,base.workflowOrder).workflowOrder,decision.workflowOrder);
 for(const order of [[],["collection"],["collection","conversion","help","login"],["collection","collection","help","checklist"],undefined]){
  assert.throws(()=>validateModelDecision({...decision,workflowOrder:order},signals,base.workflowOrder));
 }
 const env={RECON_MODEL_ENABLED:"1",RECON_MODEL_BASE_URL:"https://mock.example/v1",RECON_MODEL_NAME:"mock"};
 const fake=async(_url,request)=>{
  const input=JSON.parse(JSON.parse(request.body).messages[1].content);
  assert.deepEqual(input.availableWorkflows,[...base.workflowOrder].sort());
  assert(!JSON.stringify(input).includes("fixture.example"));
  return Response.json({choices:[{message:{content:JSON.stringify(decision)}}]});
 };
 const plan=await planReconstruction(evidence,{env,budget:createModelBudget(),fetchImpl:fake});
 assert.equal(plan.planning.mode,"model-assisted");
 assert.deepEqual(renderStandalone(evidence,plan).spec.workflowOrder,decision.workflowOrder);
 const rejected=await planReconstruction(evidence,{env,budget:createModelBudget(),fetchImpl:async()=>Response.json({choices:[{message:{content:JSON.stringify({...decision,workflowOrder:["login"]})}}]})});
 assert.equal(rejected.planning.reason,"invalid-plan");assert.deepEqual(rejected.workflowOrder,base.workflowOrder);
});

test("task-entry evidence selects an empty task list only for an observed workspace",()=>{
 const evidence={url:"https://fixture.example/whatever",title:"Personal todos",headings:["Todos"],taskEntry:true};
 const s=inferSpec(evidence);
 assert.equal(s.profile,"workspace");assert.equal(s.extensions.taskList,true);assert.equal(s.layout,"list");
 assert.equal(inferSpec({...evidence,taskEntry:false}).extensions.taskList,false);
 assert.equal(inferSpec({...evidence,title:"Reference",headings:["Welcome"]}).extensions.taskList,false);
 assert(modelEvidence(evidence).includes("New task entry"));
});

test("collection geometry accepts bounded observed counts only",()=>{
 const input={url:"https://example.com",title:"Reading",records:[{label:"A"},{label:"B"},{label:"C"}],collectionGeometry:{desktop:{columns:3,items:3},mobile:{columns:90,items:3}}};
 const spec=inferSpec(input);assert.equal(spec.layout,"grid");assert.deepEqual(spec.collectionColumns,{desktop:3,mobile:null});assert.deepEqual(spec.collectionReference,{desktop:3,mobile:null});
 const invalid=inferSpec({...input,collectionGeometry:{desktop:{columns:"3",items:3},mobile:{columns:1,items:2}}});
 assert.deepEqual(invalid.collectionReference,{desktop:null,mobile:null});
});

test("tab module accepts only bounded complete nonsensitive labels; limitations are fixed counts",()=>{
 const e={url:"https://example.com/tabs",title:"Public tabs",headings:["Guide"],tabs:["Overview","Examples"],interfaceLimits:{credentialFields:1,fileInputs:2,remoteForms:3,customCanvas:999,arbitrary:"secret"}};
 const spec=inferSpec({...e,links:[{label:"Project resources"},{label:"Task documentation"}]});
 assert.equal(spec.profile,"content");
 assert.deepEqual(spec.extensions.tabs,["Overview","Examples"]);assert.deepEqual(spec.workflowOrder,["tabs","collection"]);
 assert.deepEqual(spec.interfaceLimits.map(x=>[x.id,x.count]),[["credentialFields",1],["fileInputs",2],["remoteForms",3]]);
 for(const tabs of [["Overview","Overview"],["Overview","Account"],["Overview","<markup>"],["Overview","x@example.com"]])assert.deepEqual(inferSpec({...e,tabs}).extensions.tabs,[]);
});

test("vertical tab metadata is bounded and invalid disabled groups never become active",()=>{
 const e={url:"https://example.test/tabs",title:"Vertical tabs",tabs:["Start","Disabled item","Finish"],tabOrientation:"vertical",disabledTabIndices:[1],tabWidth:108};
 const spec=inferSpec(e);
 assert.deepEqual(spec.extensions.tabs,e.tabs);
 assert.equal(spec.extensions.tabOrientation,"vertical");assert.deepEqual(spec.extensions.disabledTabIndices,[1]);assert.equal(spec.extensions.tabWidth,108);
 assert.deepEqual(spec.workflowOrder,["tabs"]);assert.equal(spec.extensions.focusedTabs,true);
 for(const patch of [{disabledTabIndices:[-1]},{disabledTabIndices:[3]},{disabledTabIndices:[1,1]},{disabledTabIndices:[0,1]},{disabledTabIndices:["1"]},{disabledTabIndices:null},{tabOrientation:"diagonal"},{title:"Customer account"}]){
  const rejected=inferSpec({...e,...patch});assert.deepEqual(rejected.extensions.tabs,[]);assert.equal(rejected.extensions.disabledTabIndices,undefined);
 }
 for(const tabWidth of [0,321,"108",108.4])assert.equal(inferSpec({...e,tabWidth}).extensions.tabWidth,undefined);
});

test("standalone native range retains bounded structural constraints, no source selection or model call",async()=>{
 const e={url:"https://fixture.invalid/slider",title:"Range",headings:["Range"],interfaceLimits:{rangeControls:1},nativeRange:{label:"Example range",min:0,max:5,step:.5,width:1440,value:"PRIVATE_VALUE"}};
 const spec=inferSpec(e);
 assert.deepEqual(spec.workflowOrder,["native-range"]);assert.deepEqual(spec.extensions.nativeRange,{label:"Example range",min:0,max:5,step:.5,width:1440});
 assert.equal(spec.interfaceLimits.length,0);assert(!renderStandalone(e).html.includes("PRIVATE_VALUE"));
 const plan=await planReconstruction(e,{env:{RECON_MODEL_ENABLED:"1",RECON_MODEL_BASE_URL:"https://provider.invalid/v1",RECON_MODEL_NAME:"mock"},fetchImpl:()=>{throw Error("Provider must not be called")}});
 assert.equal(plan.planning.mode,"deterministic");assert.equal(plan.planning.modelAttempted,false);
 for(const bad of [{label:"Patient"},{label:"Range 4.5"},{label:"Salary"},{label:"<x>"},{step:0},{step:"0.5"},{step:.0001},{step:.7},{min:5},{max:1001},{width:0},{width:1441},{max:NaN}]){
  const rejected=inferSpec({...e,nativeRange:{...e.nativeRange,...bad}});assert.equal(rejected.extensions.nativeRange,undefined);assert.equal(rejected.interfaceLimits.find(x=>x.id==="rangeControls").count,1);
 }
 for(const patch of [{title:"Account range"},{headings:["Project dashboard"]},{controls:["Submit"]},{description:"FAQ"},{description:"Convert kilometers to miles"},{interfaceLimits:{rangeControls:2}},{interfaceLimits:{rangeControls:1,remoteForms:1}}])
  assert.equal(inferSpec({...e,...patch}).extensions.nativeRange,undefined);
});

test("standalone native select retains structural metadata with synthetic choices and no provider",async()=>{
 const e={url:"https://fixture.invalid/select",title:"Select",headings:["Select"],interfaceLimits:{selectionControls:1},nativeSelect:{label:"Example select",count:4,disabled:[1],width:1440,height:38,options:["PRIVATE_LABEL"],value:"PRIVATE_VALUE",selectedIndex:3}};
 const spec=inferSpec(e);
 assert.deepEqual(spec.workflowOrder,["native-select"]);assert.deepEqual(spec.extensions.nativeSelect,{label:"Example select",count:4,disabled:[1],width:1440,height:38});
 assert.deepEqual(spec.interfaceLimits.map(x=>x.id),["nativeSelectOriginal"]);assert(!renderStandalone(e).html.includes("PRIVATE_"));
 const plan=await planReconstruction(e,{env:{RECON_MODEL_ENABLED:"1",RECON_MODEL_BASE_URL:"https://provider.invalid/v1",RECON_MODEL_NAME:"mock"},fetchImpl:()=>{throw Error("Provider must not be called")}});
 assert.equal(plan.planning.mode,"deterministic");assert.equal(plan.planning.modelAttempted,false);
 for(const bad of [{label:"Patient select"},{label:"Account select"},{label:"Select 4"},{label:"<select>"},{count:1},{count:21},{count:4.1},{disabled:[-1]},{disabled:[1,1]},{disabled:[0,1,2]},{disabled:[4]},{disabled:"1"},{width:0},{width:1441},{height:15},{height:65}]){
  const rejected=inferSpec({...e,nativeSelect:{...e.nativeSelect,...bad}});assert.equal(rejected.extensions.nativeSelect,undefined);assert.equal(rejected.interfaceLimits.find(x=>x.id==="selectionControls").count,1);
 }
 for(const patch of [{title:"Account select"},{headings:["Project dashboard"]},{controls:["Submit"]},{description:"FAQ"},{interfaceLimits:{selectionControls:2}},{interfaceLimits:{selectionControls:1,remoteForms:1}},{interfaceLimits:{selectionControls:1,rangeControls:1}}])
  assert.equal(inferSpec({...e,...patch}).extensions.nativeSelect,undefined);
});

test("setup check reports missing Chromium without exposing configured provider keys",async()=>{
 const {spawnSync}=await import("node:child_process");
 const {mkdtempSync,rmSync}=await import("node:fs");
 const {tmpdir}=await import("node:os");
 const {join}=await import("node:path");
 const dir=mkdtempSync(join(tmpdir(),"recon-missing-browser-"));
 try {
  const result=spawnSync(process.execPath,["scripts/check-reconstruction-setup.mjs"],{
    cwd:process.cwd(),env:{...process.env,RECON_CHROMIUM_PATH:join(dir,"missing-chromium"),RECON_MODEL_ENABLED:"1",RECON_MODEL_API_KEY:"not-a-real-secret-test"},encoding:"utf8",timeout:20000
  });
  assert.equal(result.status,1,result.error?.message);
  assert.match(result.stderr,/SETUP BLOCKED: Chromium capture or local verification failed/);
  assert.match(result.stderr,/npx playwright install chromium/);
  assert.doesNotMatch(result.stderr+result.stdout,/not-a-real-secret-test/);
  assert.doesNotMatch(result.stdout,/READY:/);
 } finally {rmSync(dir,{recursive:true,force:true});}
});

test("public capture failures preserve actionable categories without raw diagnostics",async()=>{
 const {publicCaptureError}=await import("../lib/reconstruction/public-errors.mjs");
 assert.equal(publicCaptureError(Object.assign(Error("getaddrinfo ENOTFOUND private-host"),{code:"ENOTFOUND"})),"The source hostname could not be resolved. Check the URL or try again later.");
 assert.match(publicCaptureError(Error("browserType.launch: /private/path/token")),/check:setup/);
 for(const value of [Error("https://example.com/?key=secret"),Error("private path /home/foo"),Error("Source read timed out. extra provider secret")]){
  assert.doesNotMatch(publicCaptureError(value),/secret|private path|https:\/\//i);
 }
 assert.equal(publicCaptureError(Error("Private or special-use addresses are not allowed.")),"Private or special-use addresses are not allowed.");
});

test("local model timeout defaults differ from remote, and operator limits are bounded",()=>{
 const env={RECON_MODEL_ENABLED:"1",RECON_MODEL_NAME:"mock"};
 assert.equal(modelConfig({...env,RECON_MODEL_BASE_URL:"http://127.0.0.1:11434/v1"}).timeoutMs,60000);
 assert.equal(modelConfig({...env,RECON_MODEL_BASE_URL:"https://mock.example/v1"}).timeoutMs,20000);
 assert.equal(modelConfig({...env,RECON_MODEL_BASE_URL:"https://mock.example/v1",RECON_MODEL_TIMEOUT_MS:"90000"}).timeoutMs,90000);
 for(const value of ["4999","90001","NaN","5000.1"])assert.throws(()=>modelConfig({...env,RECON_MODEL_BASE_URL:"https://mock.example/v1",RECON_MODEL_TIMEOUT_MS:value}));
});
test("single-case model benchmark calls only the selected synthetic fixture",async()=>{
 const {execFile}=await import("node:child_process"),{promisify}=await import("node:util"),run=promisify(execFile);
 const requests=[];let invalid=false;
 const server=createServer(async(req,res)=>{
  let raw="";for await(const chunk of req)raw+=chunk;
  requests.push(JSON.parse(raw));
  res.setHeader("Content-Type","application/json");
  res.end(JSON.stringify({choices:[{message:{content:invalid?"not JSON":JSON.stringify({profile:"content",layout:"list",evidenceIndices:[0],workflowOrder:["conversion","collection","help"]})}}]}));
 });
 await new Promise(r=>server.listen(0,"127.0.0.1",r));
 const env={...process.env,RECON_MODEL_ENABLED:"1",RECON_MODEL_BENCHMARK_ALLOW:"1",RECON_MODEL_BASE_URL:"http://127.0.0.1:"+server.address().port+"/v1",RECON_MODEL_NAME:"mock",RECON_MODEL_API_KEY:"",RECON_MODEL_MAX_CALLS_PER_DAY:"5",RECON_MODEL_TIMEOUT_MS:"5000"};
 const script="scripts/evaluate-reconstruction-model.mjs";
 try{
  const {stdout}=await run(process.execPath,[script,"--provider","--case=converter-guide"],{env,timeout:15000});
  const result=JSON.parse(stdout.trim().split(/\n/).at(-1));
  assert.equal(result.fixtures,26);assert.equal(result.baselineCapabilitiesCorrect,26);assert.equal(result.providerFixtures,1);assert.equal(result.attempted,1);assert.equal(result.modelAssisted,1);assert.equal(requests.length,1);
  assert.match(requests[0].messages[1].content,/Unit converter/);
  await assert.rejects(run(process.execPath,[script,"--provider","--case=unknown"],{env,timeout:15000}));
  const baseline=await run(process.execPath,[script],{env,timeout:15000});
  assert.equal(JSON.parse(baseline.stdout.trim().split(/\n/).at(-1)).attempted,0);assert.equal(requests.length,1);
  invalid=true;
  await assert.rejects(run(process.execPath,[script,"--provider","--case=converter-guide"],{env,timeout:15000}),error=>{
    assert.equal(error.code,2);const summary=JSON.parse(error.stdout.trim().split(/\n/).at(-1));
    assert.equal(summary.attempted,1);assert.equal(summary.modelAssisted,0);assert.equal(summary.assistedCapabilitiesCorrect,0);return true;
  });assert.equal(requests.length,2);
 }finally{await new Promise(r=>{server.closeAllConnections();server.close(r);});}
});

test("commerce imports only explicitly observed product labels with stable synthetic prices",()=>{
 const e={url:"https://shop.example/",title:"Product catalog",records:[{label:"Unrelated article"}],productRecords:[{label:"Field journal",group:"Paper",price:987},{label:"Desk clock",group:"Objects",price:654}]};
 const s=inferSpec(e);
 assert.equal(s.profile,"commerce");assert.equal(s.extensions.detailView,true);
 assert.deepEqual(s.content.records.map(r=>r.label),["Field journal","Desk clock"]);
 assert(s.content.records.every(r=>r.demoPrice>=10&&r.demoPrice<=90&&!Object.hasOwn(r,"price")));
 const reordered=inferSpec({...e,productRecords:[...e.productRecords].reverse()});
 assert.equal(reordered.content.records[1].demoPrice,s.content.records[0].demoPrice);
 assert.equal(inferSpec({...e,productRecords:[]}).content.records.length,0);
});

test("editable project uses fixed safe filenames and controlled runtime without copying source markup",()=>{
 const source={url:"https://sample.example/page?key=SECRET",title:"Reference",headings:["<script>alert(99)</script>","Alpha"],rawHtml:"PRIVATE_SOURCE_HTML",rawScript:"PRIVATE_SOURCE_SCRIPT"};
 const r=renderStandalone(source);
 assert.deepEqual(Object.keys(r.projectFiles).sort(),["LICENSE","README.md","app.js","data.js","index.html","server.mjs","styles.css"]);
 const notice=readFileSync(new URL("../LICENSE",import.meta.url),"utf8").replace(/\r\n/g,"\n");
 assert.equal(r.projectFiles["LICENSE"],notice);
 assert(r.html.includes("<!--\n"+notice+"-->"));
 const files=JSON.stringify(r.projectFiles);
 assert(!files.includes("PRIVATE_SOURCE_HTML"));assert(!files.includes("PRIVATE_SOURCE_SCRIPT"));assert(!files.includes("key=SECRET"));
 assert(!r.projectFiles["data.js"].includes("<script>"));
 assert(r.projectFiles["index.html"].includes("script-src 'self'"));assert(r.projectFiles["index.html"].includes("connect-src 'none'"));
 assert(r.projectFiles["server.mjs"].includes('server.listen(port,"127.0.0.1"'));
});

test("calculator recognition needs a complete observed keypad and supports utility-only output",()=>{
 const controls=[...Array.from({length:10},(_,i)=>String(i)),"+","-","×","÷","=","Clear"];
 const e={url:"https://utility.example/",title:"Calculator",controls};
 const s=inferSpec(e);
 assert.equal(s.extensions.calculator,true);assert.deepEqual(s.workflowOrder,["calculator"]);
 assert(!s.capabilities.some(c=>c.id==="search"));
 assert.equal(inferSpec({...e,controls:controls.slice(0,5)}).extensions.calculator,false);
 assert.equal(inferSpec({...e,title:"Reference"}).extensions.calculator,false);
 assert.deepEqual(inferSpec({...e,headings:["Calculator","How to use arithmetic"]}).workflowOrder,["calculator","collection"]);
});
test("arithmetic parser handles precedence, decimal values, errors and rejects code",async()=>{
 const {calculateArithmetic}=await import("../lib/reconstruction/arithmetic.mjs");
 for(const [expr,value] of [["2+3*4","14"],["10/4-1.5","1"],["-2*3","-6"],[".1+.2","0.3"],["1e-5+1","1.00001"]])assert.deepEqual(calculateArithmetic(expr),{ok:true,value});
 assert.deepEqual(calculateArithmetic("1/0"),{ok:false,error:"Cannot divide by zero"});
 for(const expr of ["alert(1)","1+","Infinity","2**3","1".repeat(101),"1e999"])assert.equal(calculateArithmetic(expr).ok,false);
});

import {readJsonBody,BodyReadError} from "../lib/reconstruction/request-body.mjs";
test("bounded request body rejects slow streams, aborts and oversize bodies",async()=>{
 const make=(stream,signal)=>new Request("http://localhost",{method:"POST",headers:{"Content-Type":"application/json"},body:stream,duplex:"half",signal});
 const partial=new TextEncoder().encode('{"url":');
 let cancelled=false;
 const hanging=new ReadableStream({start(c){c.enqueue(partial)},cancel(){cancelled=true;return new Promise(()=>{});}});
 await assert.rejects(readJsonBody(make(hanging),8192,30),e=>e instanceof BodyReadError&&e.code==="timeout");
 assert(cancelled,"Cancellation should be requested even if underlying cancel never finishes");
 const abort=new AbortController();let aborted=false;
 const interrupted=new ReadableStream({cancel(){aborted=true;}});
 const result=readJsonBody(make(interrupted,abort.signal),8192,1000);
 abort.abort();await assert.rejects(result,e=>e.code==="timeout");assert(aborted);
 const large=new ReadableStream({start(c){c.enqueue(new Uint8Array(9));c.close();}});
 await assert.rejects(readJsonBody(make(large),8,100),e=>e.code==="size");
 const complete=new TextEncoder().encode('{"url":"https://example.com/café"}');
 const fragmented=new ReadableStream({start(c){for(const byte of complete)c.enqueue(Uint8Array.of(byte));c.close();}});
 assert.deepEqual(await readJsonBody(make(fragmented),8192,100),{url:"https://example.com/café"});
});
test("public URL intake denies query and fragment links before source access",()=>{
 for(const url of ["https://example.com/?token=TEST_SECRET","https://example.com/#access_token=TEST_SECRET","https://example.com/?q=ordinary"])assert.throws(()=>validateUrl(url),/without a query string or fragment/);
 assert.equal(validateUrl("https://example.com/public").href,"https://example.com/public");
});


test("sortable table planner validates complete nonsensitive schema and preserves sortable columns",()=>{
 const e={url:"https://example.com/table",title:"Sortable table",headings:["Sortable table"],tableColumns:[{label:"Item",sortable:true},{label:"Score",sortable:true},{label:"Category",sortable:false}]};
 const spec=inferSpec(e);
 assert.deepEqual(spec.extensions.tableColumns,e.tableColumns);
 assert.deepEqual(spec.workflowOrder,["table"]);
 assert.equal(inferSpec({...e,headings:["Sortable table","Example"],links:[{label:"Workspace tasks"}]}).profile,"content");
 for(const bad of [[{label:"Item",sortable:true},{label:"Password",sortable:true}],[{label:"Item",sortable:true},{label:"Item",sortable:true}],[{label:"Item",sortable:true},{label:"Score",sortable:false}]]){
  assert.deepEqual(inferSpec({...e,tableColumns:bad}).extensions.tableColumns,[]);
 }
 assert.deepEqual(inferSpec({...e,title:"Patient table"}).extensions.tableColumns,[]);
});


test("Kanban requires visible status lanes and task creation evidence",()=>{
 const e={url:"https://example.com/board",title:"Kanban Board",headings:["My board","To Do","In Progress","Done"],controls:["+ Add New Task"]};
 const spec=inferSpec(e);assert.equal(spec.profile,"workspace");assert(spec.extensions.kanban);assert.equal(spec.extensions.taskList,false);
 assert.equal(inferSpec({...e,controls:[]}).extensions.kanban,false);
 assert(inferSpec({...e,controls:["+ Add card"]}).extensions.kanban);
 assert.equal(inferSpec({...e,headings:["My board","To Do","Done"]}).extensions.kanban,false);
 assert.equal(inferSpec({...e,title:"Generic dashboard",headings:["To Do","In Progress","Done"]}).extensions.kanban,false);
 assert.equal(inferSpec(e,{profile:"content",layout:"list"}).profile,"workspace");
});

test("known Kanban stays local and omits source task labels from export",async()=>{
 const e={url:"https://example.com/board",title:"Kanban Board",headings:["To Do","In Progress","Done","Secret task marker"],controls:["Add New Task"],description:"Secret task marker",records:[{label:"Secret task marker"}]};
 const plan=await planReconstruction(e,{env:{RECON_MODEL_ENABLED:"1",RECON_MODEL_NAME:"fake",RECON_MODEL_BASE_URL:"https://example.com/v1"},fetchImpl:async()=>{throw Error("No provider call expected")}});
 assert.equal(plan.planning.modelAttempted,false);assert(!renderStandalone(e,plan).html.includes("Secret task marker"));
});


import {colorHex,paletteReference} from "../lib/reconstruction/spec.mjs";
import {comparePalette} from "../lib/reconstruction/verify.mjs";
test("opaque palette tokens are bounded, preserve contrast and report mismatch",()=>{
 assert.equal(colorHex("rgb(12, 34, 56)"),"#0c2238");assert.equal(colorHex("#abc"),"#aabbcc");
 for(const bad of ["rgb(999,0,0)","rgba(1,2,3,0.3)","red;url(https://example.com/x)","linear-gradient(red, blue)"])assert.equal(colorHex(bad),null);
 const evidence={url:"https://example.com/catalog",title:"Reference",colors:{background:"#fafafa",text:"#111111",surface:"#202030",surfaceText:"#202030",navigation:"#334455",navigationText:"#fff",accent:"#ddeeaa",accentText:"#222"}};
 const result=renderStandalone(evidence);
 assert.equal(result.spec.theme.surface,"#202030");assert.equal(result.spec.theme.surfaceText,"#ffffff");
 assert.equal(result.spec.theme.navigation,"#334455");assert.equal(result.spec.theme.navigationText,"#ffffff");
 const audit=comparePalette(paletteReference(evidence),result.spec.theme);
 assert.equal(audit.find(x=>x.label==="Card surface").status,"match");
 assert.equal(audit.find(x=>x.label==="Card text").status,"different");
 assert(!renderStandalone({...evidence,colors:{surface:"red;url(https://evil.example)"}}).html.includes("evil.example"));
});

import {withSourceBudget,checkSourceBudget,SOURCE_BUDGET_ERROR} from "../lib/reconstruction/source-budget.mjs";
test("shared network budget refuses any new DNS work and discards late answers",async()=>{
 const controller=new AbortController();let starts=0,finish;
 const first=withSourceBudget(()=>{starts++;return new Promise(r=>{finish=r;});},controller.signal);
 await Promise.resolve();controller.abort();
 await assert.rejects(first,{message:SOURCE_BUDGET_ERROR});
 finish([{address:"8.8.8.8"}]);
 assert.throws(()=>checkSourceBudget(controller.signal),{message:SOURCE_BUDGET_ERROR});
 await assert.rejects(withSourceBudget(()=>{starts++;return [];},controller.signal),{message:SOURCE_BUDGET_ERROR});
 assert.equal(starts,1);
});
test("individual DNS timeout and shared deadline are independently bounded",async()=>{
 const controller=new AbortController();
 await assert.rejects(withSourceBudget(()=>new Promise(()=>{}),controller.signal,10),{message:"Source DNS lookup timed out."});
 assert.deepEqual(await withSourceBudget(()=>Promise.resolve(["test"]),controller.signal),["test"]);
 const next=withSourceBudget(()=>new Promise(()=>{}),controller.signal);controller.abort();
 await assert.rejects(next,{message:SOURCE_BUDGET_ERROR});
});

import {requestPinnedResource} from "../lib/reconstruction/capture.mjs";
test("source transport aborts a stalled response and closes unused redirect/error bodies",async()=>{
 let closed=[],seen=[];
 const server=createServer((req,res)=>{
   seen.push(req.url);res.on("close",()=>closed.push(req.url));
   if(req.url==="/redirect")res.writeHead(302,{location:"/not-followed"});
   else if(req.url==="/invalid")res.writeHead(503,{"Content-Type":"text/html"});
   else if(req.url==="/ok"){res.writeHead(200,{"Content-Type":"text/html"});res.end("<h1>OK</h1>");return;}
   else res.writeHead(200,{"Content-Type":"text/html"});
   res.write("partial response"); // deliberately never ends
 });
 await new Promise(r=>server.listen(0,"127.0.0.1",r));
 const url=path=>new URL(`http://127.0.0.1:${server.address().port}${path}`);
 const request=(path,signal)=>requestPinnedResource(url(path),"127.0.0.1","html",signal);
 try{
   const redirect=await request("/redirect",AbortSignal.timeout(1000));assert.equal(redirect.redirect,url("/not-followed").href);
   await assert.rejects(request("/invalid",AbortSignal.timeout(1000)),{message:"Source did not return accessible HTML."});
   await assert.rejects(request("/slow",AbortSignal.timeout(150)),{message:SOURCE_BUDGET_ERROR});
   assert.equal((await request("/ok",AbortSignal.timeout(1000))).html,"<h1>OK</h1>");
   for(let n=0;n<20&&closed.length<4;n++)await new Promise(r=>setTimeout(r,20));
   assert.deepEqual(seen,["/redirect","/invalid","/slow","/ok"]);
   assert.deepEqual(closed.sort(),["/invalid","/ok","/redirect","/slow"]);
 }finally{await new Promise(r=>{server.closeAllConnections();server.close(r);});}
});

test("model cannot erase structurally observed task, catalog or grouped collection workflows",async()=>{
 const env={RECON_MODEL_ENABLED:"1",RECON_MODEL_BASE_URL:"https://mock.example/v1",RECON_MODEL_NAME:"mock"};
 const cases=[
  [{title:"Tasks",headings:["Tasks","Store"],taskEntry:true},"commerce","task-list"],
  [{title:"Product catalog",controls:["Add to cart"],headings:["Product catalog","Music albums"],productRecords:[{label:"Notebook"},{label:"Desk tray"}]},"music","observed-catalog"],
  [{title:"Reference tabs",headings:["Tasks"],tabs:["Overview","Examples"],records:[{label:"Alpha",group:"Class A"},{label:"Beta",group:"Class B"}]},"workspace","group-filter"],
 ];
 for(const [input,proposed,required] of cases){
  const evidence={url:"https://fixture.example/",...input};
  const signals=modelEvidence(evidence);const idx=proposed==="commerce"?signals.indexOf("Store"):proposed==="music"?signals.indexOf("Music albums"):signals.indexOf("Tasks");
  let request;
  const mock=async(_url,options)=>{request=JSON.parse(JSON.parse(options.body).messages[1].content);return new Response(JSON.stringify({choices:[{message:{content:JSON.stringify({profile:proposed,layout:"list",evidenceIndices:[idx],workflowOrder:input.tabs?["tabs","collection"]:["collection"]})}}]}));};
  const result=await planReconstruction(evidence,{env,fetchImpl:mock});
  assert.equal(request.requiredProfile,inferSpec(evidence).profile);assert(request.requiredCapabilities.includes(required));
  assert(result.capabilities.some(c=>c.id===required));
  assert.equal(result.planning.mode,"fallback");assert.equal(result.planning.reason,"invalid-plan");
 }
});

test("FAQ disclosure plans require distinct safe short labels and explicit FAQ intent",()=>{
 const base={url:"https://example.com/faq",title:"Frequently asked questions",disclosures:["How to start?","How to stop?"]};
 const plan=inferSpec(base);assert.deepEqual(plan.extensions.disclosures,base.disclosures);assert.equal(plan.workflowOrder[0],"help");
 assert(plan.capabilities.some(c=>c.id==="disclosure-labels"));
 assert.equal(inferSpec({...base,headings:["Project tasks","Workspace"],links:[{label:"Project boards"}]}).profile,"content");
 for(const bad of [["Only one"],["Duplicate","Duplicate"],["How to start?","Password"],["How to start?","<markup>"],["How to start?","x@example.com"]])assert.deepEqual(inferSpec({...base,disclosures:bad}).extensions.disclosures,[]);
 assert.deepEqual(inferSpec({...base,title:"General information"}).extensions.disclosures,[]);
});

import {inertObservationMarkup} from "../lib/reconstruction/inert-markup.mjs";
test("explicit standalone disclosure topics select a dedicated local renderer without a generic collection",()=>{
 const e={url:"https://example.com/accordion",title:"Accordion",headings:["Accordion","Topic A","Topic B"],disclosures:["Topic A","Topic B"]};
 const plan=inferSpec(e);
 assert.equal(plan.extensions.disclosureKind,"standalone");assert.equal(plan.extensions.focusedDisclosure,true);
 assert.deepEqual(plan.workflowOrder,["help"]);assert.equal(plan.profile,"content");
 assert.equal(inferSpec({...e,title:"General information"}).extensions.disclosures.length,0);
 assert.equal(inferSpec({...e,disclosures:["Topic A","Password"]}).extensions.disclosures.length,0);
 assert.equal(inferSpec({...e,disclosureExclusive:true}).extensions.disclosureExclusive,true);
 assert.equal(inferSpec({...e,disclosureExclusive:"true"}).extensions.disclosureExclusive,undefined);
 assert.equal(inferSpec({...e,title:"General information",disclosureExclusive:true}).extensions.disclosureExclusive,undefined);
});
test("source markup is prepared before browser observation: remove speculative hints, refresh and base",()=>{
 const raw='<HTML><HEAD><LINK REL="PrEconnect" href="https://hint.example/"><link rel="dns-prefetch" href="https://dns.example/"><link rel="stylesheet prefetch" href="/local.css"><meta http-equiv=" ReFrEsH " content="0; url=https://refresh.example/"><base href="https://base.example/"><script type="application/ld+json">{"@type":"ItemList"}</script></HEAD><BODY><noscript><h1>Readable</h1></noscript></BODY></HTML>';
 const result=inertObservationMarkup(raw);assert.match(result,/Content-Security-Policy/i);assert.match(result,/default-src 'none'/);assert.doesNotMatch(result,/hint\.example|dns\.example|refresh\.example|base\.example|rel="stylesheet prefetch"/i);
 assert.match(result,/rel="stylesheet" href="\/local.css"/);assert.match(result,/ItemList/);assert.match(result,/<noscript><h1>Readable<\/h1><\/noscript>/);
});

test("one-shot source transport connects to the supplied validated IP, retaining the requested host",async()=>{
 // Own the loopback endpoint; .invalid is only a synthetic Host header.
 let observedHost="";const server=createServer((req,res)=>{observedHost=req.headers.host;res.writeHead(200,{"Content-Type":"text/html"});res.end("owned fixture");});
 await new Promise(r=>server.listen(0,"127.0.0.1",r));
 try{
  const url=new URL(`http://fixture.invalid:${server.address().port}/`);
  const result=await requestPinnedResource(url,"127.0.0.1","html",AbortSignal.timeout(1000));
  assert.equal(result.html,"owned fixture");assert.equal(observedHost,url.host);
 }finally{await new Promise(r=>{server.closeAllConnections();server.close(r);});}
});

import {dashboardHttpError,decodeDashboardResponse,isDashboardResult,invalidResponse} from "../lib/reconstruction/dashboard-response.mjs";
test("dashboard decodes only complete result envelopes and safe public errors",async()=>{
  const source={url:"https://fixture.invalid",title:"Library",warnings:[],images:[],routes:[]};
  const output={...renderStandalone(source),status:"prototype",evidence:source,validation:{status:"local-checks-passed",checks:[{name:"Synthetic check",passed:true}]}};
  assert(isDashboardResult(output));
  for(const broken of [
    {...output,html:""}, {...output,status:"error"},
    {...output,evidence:{...source,warnings:{private:"bad"}}},
    {...output,projectFiles:{"../escape":"bad"}},
    {...output,spec:{...output.spec,capabilities:[{label:"Missing fields"}]}},
    {...output,validation:{status:"local-checks-passed",checks:[null]}}
  ])assert(!isDashboardResult(broken));
  assert.equal((await decodeDashboardResponse(new Response(JSON.stringify(output),{headers:{"content-type":"application/json"}}))).data.html,output.html);
  assert.equal((await decodeDashboardResponse(new Response('{"bad"',{headers:{"content-type":"application/json"}}))).error,invalidResponse);
  assert.equal(dashboardHttpError(400,{error:"Private or special-use addresses are not allowed."}),"Private or special-use addresses are not allowed.");
  assert(!dashboardHttpError(502,{error:"PRIVATE_KEY_SENTINEL"}).includes("PRIVATE_KEY_SENTINEL"));
  assert(!(await decodeDashboardResponse(new Response("<html>PRIVATE_PROXY_SENTINEL</html>",{status:502}))).error.includes("PRIVATE_PROXY_SENTINEL"));
});

import {withVerificationBrowser,VerificationLifecycleError,VERIFICATION_CLEANUP_MS} from "../lib/reconstruction/verification-lifetime.mjs";
test("verification closes a late browser without executing expired work",async()=>{
  let release,executed=0,closed=0,closedResolve;
  const launched=new Promise(resolve=>{release=resolve;});
  const closedSignal=new Promise(resolve=>{closedResolve=resolve;});
  await assert.rejects(withVerificationBrowser({launch:()=>launched,execute:()=>{executed++;},timeoutMs:10}),/deadline exceeded/);
  release({close:async()=>{closed++;closedResolve();}});
  await closedSignal;
  assert.equal(executed,0);assert.equal(closed,1);
});
test("active expired verification closes once and completes even when work hangs",async()=>{
  let closed=0;
  await assert.rejects(withVerificationBrowser({launch:async()=>({close:async()=>{closed++;}}),execute:()=>new Promise(()=>{}),timeoutMs:10}),/deadline exceeded/);
  assert.equal(closed,1);
});
test("normal verification and thrown work close exactly once, broken close is bounded",async()=>{
  let closed=0;
  const launch=async()=>({close:async()=>{closed++;}});
  assert.equal(await withVerificationBrowser({launch,execute:async()=>42}),42);
  await assert.rejects(withVerificationBrowser({launch,execute:async()=>{throw Error("test failure");}}),/test failure/);
  assert.equal(closed,2);
  await assert.rejects(withVerificationBrowser({launch:async()=>({close:()=>new Promise(()=>{})}),execute:async()=>42,cleanupMs:10}),/cleanup deadline exceeded/);
});

test("completed verification waits for slower browser cleanup without passing a broken close",async()=>{
  let closed=0;
  const start=Date.now();
  const result=await withVerificationBrowser({launch:async()=>({close:async()=>{await new Promise(resolve=>setTimeout(resolve,2200));closed++;}}),execute:async()=>42});
  assert.equal(result,42);assert.equal(closed,1);
  assert(Date.now()-start>=2100);assert.equal(VERIFICATION_CLEANUP_MS,6000);
  const fail=(code)=>error=>error instanceof VerificationLifecycleError&&error.code===code&&!error.message.includes("PRIVATE_SENTINEL");
  await assert.rejects(withVerificationBrowser({launch:async()=>{throw Error("PRIVATE_SENTINEL");},execute:async()=>42}),fail("launch-failed"));
  await assert.rejects(withVerificationBrowser({launch:async()=>({close:async()=>{throw Error("PRIVATE_SENTINEL");}}),execute:async()=>42}),fail("cleanup-failed"));
  await assert.rejects(withVerificationBrowser({launch:async()=>({close:()=>new Promise(()=>{})}),execute:async()=>42,cleanupMs:10}),fail("cleanup-deadline"));
  await assert.rejects(withVerificationBrowser({launch:async()=>({close:async()=>{}}),execute:()=>new Promise(()=>{}),timeoutMs:10}),fail("execution-deadline"));
});

test("real browser launch failure stays incomplete with a fixed redacted diagnostic",async()=>{
  const {spawnSync}=await import("node:child_process");
  const {mkdtempSync,rmSync}=await import("node:fs");
  const {tmpdir}=await import("node:os");
  const {join}=await import("node:path");
  const dir=mkdtempSync(join(tmpdir(),"recon-verification-"));
  try{
    const result=spawnSync(process.execPath,["--input-type=module","-e",`
      import {verifyStandalone} from "./lib/reconstruction/verify.mjs";
      import {renderStandalone} from "./lib/reconstruction/runtime.mjs";
      console.log(JSON.stringify(await verifyStandalone(renderStandalone({url:"https://fixture.invalid",title:"Public demo",headings:["Alpha","Beta","Gamma"]}))));
    `],{cwd:process.cwd(),env:{...process.env,RECON_CHROMIUM_PATH:join(dir,"PRIVATE_SENTINEL_missing")},encoding:"utf8",timeout:20000});
    assert.equal(result.status,0,result.error?.message);
    const report=JSON.parse(result.stdout);
    assert.equal(report.status,"local-checks-incomplete");
    assert(report.checks.some(x=>x.name==="Browser could not launch"&&!x.passed));
    assert(!JSON.stringify(report).includes("PRIVATE_SENTINEL"));
  }finally{rmSync(dir,{recursive:true,force:true});}
});

test("unmapped selection and range controls retain only bounded category counts",()=>{
  const spec=inferSpec({url:"https://fixture.invalid/settings",title:"Public settings",interfaceLimits:{selectionControls:3,rangeControls:2,unknownChoice:"PRIVATE_OPTION"}});
  assert.deepEqual(spec.interfaceLimits.map(x=>[x.id,x.count,x.status]),[["selectionControls",3,"source-behavior-not-reconstructed"],["rangeControls",2,"source-behavior-not-reconstructed"]]);
  assert(!JSON.stringify(spec).includes("PRIVATE_OPTION"));
  assert.equal(inferSpec({url:"https://fixture.invalid",interfaceLimits:{selectionControls:-1,rangeControls:81}}).interfaceLimits.length,0);
});

import {rasterType,rasterData,MAX_RASTER_BYTES} from "../lib/reconstruction/raster.mjs";
import {safeRaster} from "../lib/reconstruction/capture.mjs";
test("permissioned raster paths and byte limits",()=>{
 const root="https://owned.example/gallery";
 assert.equal(safeRaster("/assets/hero.png",root),"https://owned.example/assets/hero.png");
 for(const target of ["https://other.example/hero.png","/assets/hero.png?token=abc","/assets/hero.png#x","/private/photo.jpg","/users/photo.jpg","/assets/v.svg","/assets/music.mp3","/assets/%68ero.png","http://127.0.0.1/hero.png"])assert.equal(safeRaster(target,root),null,target);
 assert.equal(rasterType(Buffer.alloc(MAX_RASTER_BYTES+1)),null);
 assert.equal(rasterType(Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'></svg>")),null);
 const tiny=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X6cQAAAAASUVORK5CYII=","base64");
 assert.equal(rasterType(tiny)?.width,1);
 const large=Buffer.from(tiny);large.writeUInt32BE(10000,16);assert.equal(rasterType(large),null);
 assert.equal(rasterData("data:image/jpeg;base64,"+tiny.toString("base64")),null);
 assert.equal(rasterData("data:image/png;base64,"+tiny.toString("base64")),"data:image/png;base64,"+tiny.toString("base64"));
});

test("raster transport returns only bounded JPEG or PNG bytes; rejects redirects and oversized data",async()=>{
 const payload=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X6cQAAAAASUVORK5CYII=","base64");
 const server=createServer((req,res)=>{
   assert.equal(req.headers.accept,"image/png,image/jpeg");
   if(req.url==="/redirect"){res.writeHead(302,{location:"/other.png"}).end();return;}
   if(req.url==="/wrong"){res.writeHead(200,{"Content-Type":"image/svg+xml"}).end("<svg/>");return;}
   res.writeHead(200,{"Content-Type":"image/png"}).end(req.url==="/large"?Buffer.alloc(MAX_RASTER_BYTES+1):payload);
 });
 await new Promise(r=>server.listen(0,"127.0.0.1",r));
 const request=path=>requestPinnedResource(new URL("http://127.0.0.1:"+server.address().port+path),"127.0.0.1","raster",AbortSignal.timeout(2000));
 try{
   const good=await request("/image.png");assert.deepEqual(good.bytes,payload);assert.equal(good.type,"image/png");assert.equal(good.html,undefined);
   await assert.rejects(request("/redirect"),/Image redirects are not allowed/);
   await assert.rejects(request("/wrong"),/Source did not return accessible HTML/);
   await assert.rejects(request("/large"),/Source resource exceeds size limit/);
 }finally{await new Promise(r=>server.close(r));}
});

import {pageGeometry} from "../lib/reconstruction/page-geometry.mjs";
test("page geometry supports measured asymmetric rows and rejects overlap or out-of-bounds input",()=>{
 const nav={x:0,y:0,width:1440,height:60},b=(x,y,width,height)=>({box:{x,y,width,height}});
 const measured=pageGeometry({nav,align:"center"},[b(0,60,1440,300),b(60,380,620,240),b(700,380,680,240)]);
 assert.deepEqual(measured.positions,[{start:1,span:100,row:1,gap:0},{start:5,span:43,row:2,gap:20},{start:50,span:47,row:2,gap:20}]);
 assert.equal(pageGeometry({nav},[b(0,60,1000,100),b(500,60,600,100)]),null);
 assert.equal(pageGeometry({nav},[b(0,60,1000,100),b(0,1000,2000,100)]),null);
 const flyout=pageGeometry({nav:{x:0,y:0,width:279,height:867},align:"left"},[b(0,69,1440,692),b(0,800,1440,300)]);
 assert.equal(flyout.sidebar,false);assert.equal(flyout.nav.uncertain,true);assert.equal(flyout.nav.span,100);assert.equal(flyout.positions[0].gap,25);
});

import {rootRobotsDecision} from "../lib/reconstruction/benchmark-policy.mjs";
import {captureBenchmarkRoot} from "../lib/reconstruction/capture.mjs";
test("benchmark root respects explicit automated-access restrictions",async()=>{
  assert.equal(rootRobotsDecision("User-agent: *\nDisallow: /\n"),"disallowed");
  assert.equal(rootRobotsDecision("User-agent: *\nAllow: /\nUser-agent: ChatGPT-User\nDisallow: /"),"disallowed");
  assert.equal(rootRobotsDecision("User-agent: *\nDisallow: /private\nDisallow: /api/"),"allowed");
  assert.equal(rootRobotsDecision("User-agent: *\nDisallow: /\nAllow: /$"),"allowed");
  assert.equal(rootRobotsDecision("User-agent: *\nDisallow: /*"),"disallowed");
  assert.equal(rootRobotsDecision("<html>Unauthorized</html>"),"unknown");
  for(const url of ["http://public.example/","https://public.example/private","https://127.0.0.1/","https://public.example/?session=secret"])await assert.rejects(()=>captureBenchmarkRoot(url));
});
test("native video UI requires structural evidence and uses only original silent samples",()=>{
  const video={url:"https://example.com/",title:"Video player",headings:["Video player"],videoPlayerCount:1};
  const spec=inferSpec(video);
  assert(spec.extensions.videoPlayer);
  assert.equal(spec.workflowOrder[0],"video");
  assert(spec.capabilities.some(c=>c.id==="video-player"));
  assert(!inferSpec({url:video.url,title:"Video marketing",headings:["Videos"]}).extensions.videoPlayer);
  const result=renderStandalone({...video,controls:["https://source.example/protected.webm"]});
  assert(!result.html.includes("https://source.example/protected.webm"));
  assert(result.html.includes("Silent original test patterns"));
  assert(result.html.includes("media-src blob:"));
});
test("custom video player requires visible video and seek evidence, bounded geometry",()=>{
 const e={url:"https://example.com/",title:"Video player",headings:["Video player"],visibleVideoCount:1,videoSeekCount:1,controls:["Play","Mute","Settings"],videoGeometry:{desktop:{width:960,height:null,left:240,top:71,viewport:1440},mobile:{width:358,height:null,left:16,top:71,viewport:390}}};
 const spec=inferSpec(e);assert(spec.extensions.videoPlayer);assert(spec.focusedVideo);assert.deepEqual(spec.workflowOrder,["video"]);
 assert(!inferSpec({...e,visibleVideoCount:0}).extensions.videoPlayer);
 assert(!inferSpec({...e,videoSeekCount:0}).extensions.videoPlayer);
 assert(!inferSpec({...e,controls:["Settings","Mute"]}).extensions.videoPlayer);
 assert(!inferSpec({...e,videoGeometry:{desktop:{...e.videoGeometry.desktop,left:-1},mobile:e.videoGeometry.mobile}}).focusedVideo);
 assert(inferSpec({...e,headings:["Video player","Browse videos","New uploads"]}).workflowOrder.includes("collection"));
 const output=renderStandalone(e);assert(output.html.includes("Independent playable sample"));assert(output.html.includes("media-src blob:"));
});
test("root policy transport accepts bounded plain text and denies HTML or access restriction",async()=>{
  const {requestPinnedResource}=await import("../lib/reconstruction/capture.mjs");
  const server=createServer((req,res)=>{
    if(req.url==="/plain")res.writeHead(200,{"Content-Type":"text/plain; charset=utf-8"}).end("User-agent: *\nDisallow: /");
    else if(req.url==="/denied")res.writeHead(403,{"Content-Type":"text/plain"}).end("Denied");
    else res.writeHead(200,{"Content-Type":"text/html"}).end("<html>Not robots</html>");
  });
  await new Promise(r=>server.listen(0,"127.0.0.1",r));
  try{
    const origin="http://127.0.0.1:"+server.address().port;
    const get=path=>requestPinnedResource(new URL(path,origin),"127.0.0.1","robots",AbortSignal.timeout(3000));
    assert.equal(rootRobotsDecision((await get("/plain")).html),"disallowed");
    await assert.rejects(get("/denied"),e=>e.httpStatus===403);
    await assert.rejects(get("/html"),e=>e.httpStatus===200);
  }finally{await new Promise(r=>{server.closeAllConnections();server.close(r);});}
});

test("document workspace requires visible editor plus explicit page and block actions",async()=>{
 const e={url:"https://example.com/",title:"Document editor",headings:["Document editor"],controls:["New page","Add block"],documentEditorCount:1};
 const spec=inferSpec(e);
 assert(spec.extensions.documents);assert.deepEqual(spec.workflowOrder,["documents"]);assert.equal(spec.profile,"content");
 const mixed=inferSpec({...e,records:Array.from({length:8},(_,i)=>({label:"Existing "+i,group:"Folder "+i%2}))});
 assert.deepEqual(mixed.workflowOrder,["documents"]);assert(!mixed.extensions.grouped&&!mixed.extensions.paginated&&!mixed.extensions.detailView);assert.deepEqual(mixed.content.records,[]);
 for(const patch of [{documentEditorCount:0},{documentEditorCount:81},{controls:["New page"]},{title:"Login document editor"},{title:"Notion",headings:["Welcome"]}])assert(!inferSpec({...e,...patch}).extensions.documents);
 let calls=0;const plan=await planReconstruction(e,{env:{RECON_MODEL_ENABLED:"1",RECON_MODEL_BASE_URL:"https://mock.example/v1",RECON_MODEL_NAME:"mock"},fetchImpl:async()=>{calls++;throw Error("unexpected");}});
 assert.equal(calls,0);assert.deepEqual(plan.workflowOrder,["documents"]);
 assert(renderStandalone(e).html.includes("Local document workspace"));
});

test("Kanban card controls preserve bounded lane geometry and report unsupported board actions",()=>{
 const evidence={url:"https://example.com/board",title:"Kanban board",headings:["To Do","In Progress","Done"],controls:["+ Add card","Add column","New board","Undo","Redo","Import","Export"],boardGeometry:{desktop:{width:300,gap:16,left:20,mode:"row"},mobile:{width:332,gap:16,left:20,mode:"scroll"}}};
 const spec=inferSpec(evidence);assert(spec.extensions.kanban);assert.deepEqual(spec.boardGeometry,evidence.boardGeometry);
 assert(spec.interfaceLimits.some(x=>x.id==="boardManagement"&&x.count===6));
 const bad=inferSpec({...evidence,boardGeometry:{desktop:{width:20000,gap:16,left:20,mode:"row"},mobile:{width:332,gap:-10,left:20,mode:"scroll"}}});
 assert.deepEqual(bad.boardGeometry,{desktop:null,mobile:null});
});

test("chat requires explicit composer and channel creation signals, never imports message records",()=>{const e={url:"https://example.test/chat",title:"Chat workspace",headings:["Channels"],controls:["Create channel"],chatComposerCount:1,chatChannelCount:1,chatNav:true,records:[{label:"Synthetic private message"}]};const s=inferSpec(e);assert.equal(s.extensions.chat,true);assert.deepEqual(s.workflowOrder,["chat"]);assert.deepEqual(s.content.records,[]);assert.deepEqual(s.content.headings,[]);assert.equal(inferSpec({...e,chatChannelCount:0}).extensions.chat,false);assert.equal(inferSpec({...e,title:"Login to chat"}).extensions.chat,false);});

test("standalone block editor requires multi-region and toolbox signals, strips document content and bypasses model",async()=>{
 const e={url:"https://example.test/editor",title:"Block editor",headings:["Source document heading"],records:[{label:"Private-looking document text",group:"Notes"}],description:"Document body not exported",blockEditorCount:3,blockToolMenu:true,blockEditorGeometry:{desktop:{viewport:1440,left:395,width:650,top:81},mobile:{viewport:390,left:20,width:350,top:81}}};
 const s=inferSpec(e);assert(s.extensions.blockEditor&&!s.extensions.documents);assert.deepEqual(s.workflowOrder,["block-editor"]);assert.deepEqual(s.blockEditorGeometry,e.blockEditorGeometry);
 assert.deepEqual(s.content.headings,[]);assert.deepEqual(s.content.records,[]);assert.equal(s.content.description,"");
 for(const p of [{blockEditorCount:1},{blockToolMenu:false},{title:"Account editor"},{title:"Welcome"}])assert(!inferSpec({...e,...p}).extensions.blockEditor);
 const invalid=inferSpec({...e,blockEditorGeometry:{desktop:{viewport:1440,left:-1,width:650,top:81},mobile:{viewport:390,left:20,width:900,top:81}}});assert.deepEqual(invalid.blockEditorGeometry,{desktop:null,mobile:null});
 let calls=0;const plan=await planReconstruction(e,{env:{RECON_MODEL_ENABLED:"1",RECON_MODEL_BASE_URL:"https://mock.example/v1",RECON_MODEL_NAME:"mock"},fetchImpl:async()=>{calls++;throw Error("unexpected");}});
 assert.equal(calls,0);
 const result=renderStandalone(e,plan);assert(result.html.includes("Local block editor"));assert(!result.html.includes("Private-looking document text"));assert(!result.html.includes("Source document heading"));assert(!result.html.includes("Document body not exported"));
});

test("local audio import requires structural evidence and excludes source files and provider",async()=>{
 const e={url:"https://example.test/player",title:"Music player",headings:["Private-looking song"],description:"Private-looking description",records:[{label:"Private-looking file"}],localAudioImport:true,audioGeometry:{desktop:{viewport:1440,left:340,width:760,top:88,background:"rgb(26, 26, 26)",text:"rgb(255, 255, 255)"},mobile:{viewport:390,left:10,width:370,top:130}}};
 const s=inferSpec(e);assert(s.extensions.localAudio);assert.equal(s.profile,"content");assert.deepEqual(s.workflowOrder,["local-audio"]);assert.deepEqual(s.content.records,[]);assert.equal(s.content.description,"");assert.deepEqual(s.content.headings,[]);assert.equal(s.audioGeometry.desktop.background,"#1a1a1a");
 for(const patch of [{localAudioImport:false},{title:"Account music player"},{title:"General file upload"},{visibleVideoCount:1,videoPlayerCount:1}])assert(!inferSpec({...e,...patch}).extensions.localAudio);
 assert.equal(inferSpec({...e,audioGeometry:{desktop:{...e.audioGeometry.desktop,width:9000}}}).audioGeometry.desktop,null);
 let calls=0;const plan=await planReconstruction(e,{env:{RECON_MODEL_ENABLED:"1",RECON_MODEL_BASE_URL:"https://mock.example/v1",RECON_MODEL_NAME:"mock"},fetchImpl:async()=>{calls++;throw Error("unexpected");}});
 assert.equal(calls,0);const result=renderStandalone(e,plan);assert(!result.html.includes("Private-looking"));assert(result.html.includes("Local audio files"));assert(result.html.includes("media-src blob:"));
});

test("ride planner requires structural pair, redacts captured private-looking location data and bypasses model",async()=>{
 const e={url:"https://example.test/trips?location=secret",title:"Find a trip",rideForm:true,headings:["Find a trip","PRIVATE_ROUTE_SENTINEL"],description:"PRIVATE_ROUTE_SENTINEL",records:[{label:"PRIVATE_ROUTE_SENTINEL"}],checklist:["PRIVATE_ROUTE_SENTINEL","Another value"],tabs:["PRIVATE_ROUTE_SENTINEL","Other"],rideGeometry:{desktop:{viewport:1440,left:0,width:1440,top:0,background:"rgb(255, 255, 255)",text:"rgb(0, 0, 0)"},mobile:{viewport:390,left:0,width:390,top:0}}};
 const s=inferSpec(e);assert(s.extensions.ride);assert.deepEqual(s.workflowOrder,["ride"]);assert.deepEqual(s.content.records,[]);assert.equal(s.content.description,"");assert.deepEqual(s.content.headings,[]);assert(!JSON.stringify(s).includes("PRIVATE_ROUTE_SENTINEL"));
 assert.equal(s.rideGeometry.desktop.background,"#ffffff");
 for(const patch of [{rideForm:false},{title:"Account ride planner"},{title:"Welcome"},{interfaceLimits:{credentialFields:1}},{visibleVideoCount:1,videoPlayerCount:1}])assert(!inferSpec({...e,...patch}).extensions.ride);
 assert.equal(inferSpec({...e,rideGeometry:{desktop:{...e.rideGeometry.desktop,width:20000}}}).rideGeometry.desktop,null);
 let calls=0;const plan=await planReconstruction(e,{env:{RECON_MODEL_ENABLED:"1",RECON_MODEL_BASE_URL:"https://mock.example/v1",RECON_MODEL_NAME:"mock"},fetchImpl:async()=>{calls++;throw Error("unexpected");}});
 assert.equal(calls,0);assert(!renderStandalone(e,plan).html.includes("PRIVATE_ROUTE_SENTINEL"));
 assert(renderStandalone(e,plan).html.includes("Local schematic map"));
});

test("rich catalog requires public controls, matched categories and bounded geometry; no provider call",async()=>{
 const e={url:"https://example.test/catalog",title:"Shop products",controls:["Search products","Add to cart"],productRecords:[{label:"Field journal",group:"Paper",price:987.65,rating:1},{label:"Desk pad",group:"Paper"},{label:"Metal ruler",group:"Tools"}],catalogControls:{categories:["Paper","Tools"],priceCap:true,rating:true,sort:true},catalogGeometry:{desktop:{viewport:1440,left:130,width:1180,top:900,sidebar:230,gap:35,columns:3,cardGap:22,imageHeight:210,surface:"#fff",accent:"#3157d5"},mobile:{viewport:390,left:16,width:358,top:1000,sidebar:0,gap:0,columns:2,cardGap:12,imageHeight:155}}};
 const s=inferSpec(e);assert.equal(s.extensions.catalog,true);assert.equal(s.extensions.paginated,false);assert.equal(s.extensions.detailView,false);assert.equal(s.content.records.length,3);assert(s.content.records.every(r=>Number.isInteger(r.demoRating)&&r.demoRating>=30&&r.demoRating<=50&&!Object.hasOwn(r,"rating")&&!Object.hasOwn(r,"price")));
 for(const patch of [{catalogControls:null},{catalogControls:{...e.catalogControls,rating:false}},{catalogControls:{...e.catalogControls,categories:["Paper","Password"]}},{catalogGeometry:{...e.catalogGeometry,desktop:{...e.catalogGeometry.desktop,width:9999}}},{interfaceLimits:{credentialFields:2}},{routes:[{status:"observed",label:"About",title:"About"}]},{productRecords:e.productRecords.map(r=>({...r,group:"Paper"}))}])assert(!inferSpec({...e,...patch}).extensions.catalog);
 let calls=0;const plan=await planReconstruction(e,{env:{RECON_MODEL_ENABLED:"1",RECON_MODEL_BASE_URL:"https://mock.example/v1",RECON_MODEL_NAME:"mock"},fetchImpl:async()=>{calls++;throw Error("unexpected");}});
 assert.equal(calls,0);const output=renderStandalone(e,plan);assert(output.html.includes("Preview simulated checkout"));assert(!output.html.includes("987.65"));assert.equal(output.spec.planning.modelAttempted,false);
});
test("social evidence selects local-only feed, never source posts or identities",async()=>{
 const e={url:"https://example.com",title:"Private author names",headings:["Secret post"],records:[{label:"Do not export this post"}],links:[{label:"Private profile",href:"/profile/source-user"}],socialSignals:{postCount:3,like:true,bookmark:true,reply:true,compose:true,repost:true}};
 const plan=await planReconstruction(e,{env:{RECON_MODEL_ENABLED:"1"},fetchImpl:()=>{throw Error("Unexpected provider");}});
 assert.equal(plan.planning.modelAttempted,false);assert.equal(plan.extensions.social,true);assert.deepEqual(plan.workflowOrder,["social"]);assert.deepEqual(plan.content.records,[]);assert.deepEqual(plan.routes,[]);
 const result=renderStandalone(e,plan);assert(!result.html.includes("Secret post"));assert(!result.html.includes("Do not export this post"));assert(!result.html.includes("Private profile"));assert(!result.html.includes("source-user"));
 assert.equal(inferSpec({...e,socialSignals:{...e.socialSignals,postCount:1}}).extensions.social,undefined);
 assert.equal(inferSpec({...e,socialSignals:{...e.socialSignals,bookmark:false}}).extensions.social,undefined);
 assert.equal(inferSpec({...e,interfaceLimits:{credentialFields:1}}).extensions.social,undefined);
});
