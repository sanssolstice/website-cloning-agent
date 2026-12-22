import test from "node:test";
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
