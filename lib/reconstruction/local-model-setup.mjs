// Operator-only configuration helper. No requests, credentials in URLs, or
// arbitrary dotenv expressions. Only a fresh file is ever created.
import {modelConfig} from "./model.mjs";
const LOOPBACK=new Set(["127.0.0.1","localhost","[::1]"]);
export function setupValues({baseUrl,model,key="",dailyLimit="5",maxTokens="400"}){
  // Dotenv expansion and shell syntax are deliberately not accepted here.
  // Users with unusual provider credential formats can configure manually.
  if(typeof baseUrl!=="string"||baseUrl.length>600||!/^https?:\/\/[a-zA-Z0-9.:[\]_%~/-]+$/.test(baseUrl))throw Error("Enter a literal HTTP(S) base URL, including the API version path.");
  const url=new URL(baseUrl);
  if(url.username||url.password||url.search||url.hash||/\/chat\/completions\/?$/i.test(url.pathname))throw Error("Enter the base URL, not the completions URL or a credential-bearing URL.");
  if(typeof model!=="string"||!/^[-a-zA-Z0-9._:/+@]{1,160}$/.test(model))throw Error("Enter the exact model ID (no spaces or dotenv expressions).");
  if(typeof key!=="string"||key.length>4096||!/^[-a-zA-Z0-9._~+/=:]*$/.test(key))throw Error("Credential has an unsupported literal format; use private manual configuration.");
  if(!LOOPBACK.has(url.hostname)&&!key)throw Error("A hosted endpoint requires an operator-supplied key in this setup flow.");
  const values={RECON_MODEL_ENABLED:"1",RECON_MODEL_BASE_URL:url.href.replace(/\/$/,""),RECON_MODEL_NAME:model,RECON_MODEL_API_KEY:key,
    RECON_MODEL_MAX_CALLS_PER_DAY:String(dailyLimit),RECON_MODEL_MAX_OUTPUT_TOKENS:String(maxTokens)};
  if(!/^\d+$/.test(values.RECON_MODEL_MAX_CALLS_PER_DAY)||!/^\d+$/.test(values.RECON_MODEL_MAX_OUTPUT_TOKENS))throw Error("Use whole numbers for limits.");
  try{modelConfig(values);}catch{throw Error("Invalid model endpoint or request limits.");}
  return values;
}
export function setupText(values){
  // Revalidate rather than treating arbitrary keys as dotenv statements.
  const safe=setupValues({baseUrl:values.RECON_MODEL_BASE_URL,model:values.RECON_MODEL_NAME,key:values.RECON_MODEL_API_KEY,dailyLimit:values.RECON_MODEL_MAX_CALLS_PER_DAY,maxTokens:values.RECON_MODEL_MAX_OUTPUT_TOKENS});
  return "# Private operator model settings. Never share or commit.\n"+Object.entries(safe).map(([k,v])=>k+"="+v).join("\n")+"\n";
}
export function inspectModel(env){
  if(Object.keys(env).some(k=>k.startsWith("NEXT_PUBLIC_RECON_MODEL_")))return {status:"blocked",reason:"public-model-variable"};
  if(env.RECON_MODEL_ENABLED===undefined||env.RECON_MODEL_ENABLED==="0"||env.RECON_MODEL_ENABLED==="")return {status:"disabled"};
  if(env.RECON_MODEL_ENABLED!=="1")return {status:"blocked",reason:"invalid-enable-flag"};
  try{
    const cfg=modelConfig(env),base=new URL(env.RECON_MODEL_BASE_URL);
    if(/\/chat\/completions\/?$/i.test(base.pathname)||!cfg.model||cfg.model!==env.RECON_MODEL_NAME)throw Error("Invalid configuration");
    if(cfg.key)new Headers({Authorization:"Bearer "+cfg.key});
    return {status:"configured",endpoint:LOOPBACK.has(base.hostname)?"loopback":"hosted-https",credentialPresent:!!cfg.key,
      timeoutMs:cfg.timeoutMs,outputTokens:cfg.maxTokens,dailyAttempts:cfg.dailyLimit};
  }catch{return {status:"blocked",reason:"invalid-configuration"};}
}
