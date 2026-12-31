// Use the same Next development env loader as the actual app. No network
// unless an operator explicitly requests the one-case synthetic comparison.
import nextEnv from "@next/env";
import {inspectModel} from "../lib/reconstruction/local-model-setup.mjs";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
const args=process.argv.slice(2),test=args.length===2&&args[0]==="--test-one"&&args[1]==="--allow-provider";
if(args.length&&!test){
  console.error("Usage: npm run model:check or npm run model:test -- --allow-provider (one potentially billable synthetic request).");
  process.exit(2);
}
if(process.env.NODE_ENV==="test"){
  console.error("BLOCKED: NODE_ENV=test ignores .env.local in Next. Use a development terminal.");
  process.exit(2);
}
let loadError=false;
try{nextEnv.loadEnvConfig(process.cwd(),true,{info(){},error(){loadError=true;}},true);}catch{loadError=true;}
if(loadError){console.error("BLOCKED: Could not load development environment settings. No request made.");process.exit(2);}
const report=inspectModel(process.env);
console.log(JSON.stringify(report));
if(report.status==="blocked"){
  console.error("BLOCKED: Check private model variables; no endpoint, model ID or key printed. No request made.");process.exit(2);
}
if(report.status==="disabled"){
  console.log("Deterministic planner active. Run npm run model:configure to create a new private configuration. No request made.");
  if(test)process.exitCode=2;
}else if(!test){
  console.log("Configuration syntax valid; no endpoint reachability, authentication, model quality or billing checked. No request made.");
  if(report.endpoint==="hosted-https"&&!report.credentialPresent)console.log("Hosted endpoint has no key configured. Confirm the provider permits keyless access before testing.");
  console.log("Optional one-request test: npm run model:test -- --allow-provider. A hosted provider may charge.");
}else{
  console.log("One synthetic fixture only; hosted inference may consume credits. No source website information is sent.");
  const result=spawnSync(process.execPath,[fileURLToPath(new URL("./evaluate-reconstruction-model.mjs",import.meta.url)),"--provider","--case=converter-guide"],{
    env:{...process.env,RECON_MODEL_BENCHMARK_ALLOW:"1"},stdio:"inherit",
  });
  process.exitCode=result.status===0?0:result.status===2?2:1;
}
