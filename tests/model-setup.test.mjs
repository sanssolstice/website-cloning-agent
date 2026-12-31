import {test} from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,writeFile,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {spawn} from "node:child_process";
import {createServer} from "node:http";
import {fileURLToPath} from "node:url";
import {setupText,setupValues,inspectModel} from "../lib/reconstruction/local-model-setup.mjs";
const check=fileURLToPath(new URL("../scripts/check-reconstruction-model.mjs",import.meta.url));
const configure=fileURLToPath(new URL("../scripts/configure-reconstruction-model.mjs",import.meta.url));
const secret="fake-key-DO-NOT-PRINT-123";
const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!(/^(?:NEXT_PUBLIC_)?RECON_MODEL_|^NODE_ENV$|^__NEXT_PROCESSED_ENV$|^NODE_OPTIONS$/.test(k))));
const invoke=(file,args,cwd,extra={})=>new Promise((resolve,reject)=>{
  const child=spawn(process.execPath,[file,...args],{cwd,env:{...env,...extra},stdio:["ignore","pipe","pipe"]});
  let output="";
  for(const stream of [child.stdout,child.stderr])stream.on("data",chunk=>output+=chunk);
  child.once("error",reject);
  child.once("close",code=>resolve({code,output}));
});
const temp=async t=>{const dir=await mkdtemp(join(tmpdir(),"recon-model-test-"));t.after(()=>rm(dir,{recursive:true,force:true}));return dir;};
test("setup generates only literal server settings, round-trips through actual Next development config without disclosure",async t=>{
  const dir=await temp(t);
  const vars=setupValues({baseUrl:"https://synthetic.invalid/team/v1",model:"provider/model:free",key:secret,dailyLimit:"5"});
  await writeFile(join(dir,".env.local"),setupText(vars),{mode:0o600});
  const result=await invoke(check,[],dir);
  assert.equal(result.code,0);
  assert.match(result.output,/"status":"configured"/);
  assert.match(result.output,/"endpoint":"hosted-https"/);
  assert.match(result.output,/"credentialPresent":true/);
  assert.match(result.output,/"dailyAttempts":5/);
  assert.match(result.output,/No request made/);
  for(const sensitive of [secret,"synthetic.invalid","provider/model:free"])assert(!result.output.includes(sensitive));
});
test("reject credentials in URLs, nonlocal HTTP, dotenv injections and invalid limits",()=>{
  const good={baseUrl:"https://synthetic.invalid/v1",model:"safe-model",key:secret};
  for(const bad of [
    {baseUrl:"https://user:pass@synthetic.invalid/v1"},
    {baseUrl:"https://synthetic.invalid/v1?key=abc"},
    {baseUrl:"https://synthetic.invalid/v1/chat/completions"},
    {baseUrl:"http://synthetic.invalid/v1"},
    {baseUrl:"https://synthetic.invalid/v1\nRECON_MODEL_ENABLED=0"},
    {model:"model\nRECON_MODEL_ENABLED=0"},{model:"$OTHER"},{key:"$EXPAND"},
    {key:"x\nRECON_MODEL_ENABLED=0"},{key:"x#secret"},{key:""},{dailyLimit:"0"},{dailyLimit:"501"},{maxTokens:"2049"}
  ])assert.throws(()=>setupValues({...good,...bad}));
  const local=setupValues({baseUrl:"http://[::1]:11434/v1",model:"local"});
  assert.equal(inspectModel(local).endpoint,"loopback");
  assert.equal(inspectModel(local).credentialPresent,false);
  assert(!Object.keys(local).some(k=>k.startsWith("NEXT_PUBLIC")));
});
test("disabled, invalid, public or overridden settings are distinguished without printing values",async t=>{
  const dir=await temp(t);
  assert.match((await invoke(check,[],dir)).output,/"status":"disabled"/);
  await writeFile(join(dir,".env.local"),setupText(setupValues({baseUrl:"http://127.0.0.1:11434/v1",model:"local",key:secret})));
  for(const [extra,expected] of [
    [{RECON_MODEL_ENABLED:"0"},/disabled/],
    [{RECON_MODEL_ENABLED:"yes"},/invalid-enable-flag/],
    [{RECON_MODEL_BASE_URL:"https://synthetic.invalid/v1/chat/completions"},/invalid-configuration/],
    [{NEXT_PUBLIC_RECON_MODEL_API_KEY:secret},/public-model-variable/],
    [{NODE_ENV:"test"},/NODE_ENV=test/]
  ]){
    const r=await invoke(check,[],dir,extra);
    assert.match(r.output,expected);
    assert(!r.output.includes(secret));
    assert.equal(r.code,extra.RECON_MODEL_ENABLED==="0"?0:2);
  }
});
test("non-interactive configure refuses piped use and preserves existing file",async t=>{
  const dir=await temp(t),file=join(dir,".env.local");
  await writeFile(file,secret);
  const r=await invoke(configure,[],dir);
  assert.equal(r.code,1);assert(!r.output.includes(secret));assert.equal(await readFile(file,"utf8"),secret);
});
test("one-case provider command requires explicit allow and uses exactly one local synthetic request, no secret output",async t=>{
  const dir=await temp(t);
  let hits=0,rateLimited=false;
  const server=createServer(async(req,res)=>{
    hits++;
    const body=JSON.parse(await Array.fromAsync(req).then(chunks=>Buffer.concat(chunks).toString()));
    assert.equal(req.url,"/v1/chat/completions");
    assert.equal(req.headers.authorization,"Bearer "+secret);
    assert.equal(body.model,"synthetic");
    assert(body.messages[1].content.includes("Unit converter"));
    if(rateLimited){res.writeHead(429,{"content-type":"text/plain"});res.end("redacted provider failure");return;}
    res.writeHead(200,{"content-type":"application/json"});
    res.end(JSON.stringify({choices:[{message:{content:JSON.stringify({profile:"content",layout:"list",evidenceIndices:[0],workflowOrder:["conversion","collection","help"]})}}],usage:{prompt_tokens:42,completion_tokens:18,total_tokens:60}}));
  });
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  await writeFile(join(dir,".env.local"),setupText(setupValues({baseUrl:"http://127.0.0.1:"+server.address().port+"/v1",model:"synthetic",key:secret})));
  const doctor=await invoke(check,[],dir);
  assert.equal(doctor.code,0);assert.equal(hits,0);
  const refused=await invoke(check,["--test-one"],dir);
  assert.equal(refused.code,2);assert.equal(hits,0);
  const accepted=await invoke(check,["--test-one","--allow-provider"],dir);
  assert.equal(accepted.code,0,accepted.output);
  assert.equal(hits,1);assert.match(accepted.output,/"modelAssisted":1/);assert.match(accepted.output,/"attempted":1/);
  assert(!accepted.output.includes(secret));
  rateLimited=true;
  const limited=await invoke(check,["--test-one","--allow-provider"],dir);
  assert.equal(limited.code,2);
  assert.equal(hits,2); // one additional request, no automatic retry
  assert.match(limited.output,/"reason":"rate-limited"/);
  assert.match(limited.output,/"modelAssisted":0/);
  assert.match(limited.output,/"attempted":1/);
  assert(!limited.output.includes(secret));
});
