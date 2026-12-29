// Client-safe decoding: the local API may have been interrupted, restarted
// or answered by a proxy. Never display raw transport errors or response bodies.
import {isPublicCaptureMessage} from "./public-errors.mjs";
const intakeErrors=new Set([
  "Use the local loopback address to access the reconstruction agent.",
  "Cross-origin requests are not allowed.",
  "Request capacity reached. Try again shortly.",
  "Reconstruction capacity reached. Try again later.",
  "Request body timed out. Retry using a complete local JSON request.",
  "Provide a public URL, permission confirmation and a nonempty HTML snapshot up to 512 KiB.",
  "Enter a valid public URL in a small JSON request.",
  "Snapshot could not be observed. Use public HTTP(S), nonempty rendered HTML and a working local Chromium installation."
]);
const record=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
const string=x=>typeof x==="string";
const number=x=>typeof x==="number"&&Number.isFinite(x);
const bool=x=>typeof x==="boolean";
const optional=(x,p)=>x===undefined||p(x);
const nullable=(x,p)=>x===null||p(x);
const list=(x,p)=>Array.isArray(x)&&x.every(p);
const statusEntry=x=>record(x)&&string(x.label)&&string(x.status);
export const connectionError="Could not reach the local reconstruction server. Check that it is running, then try again.";
export const invalidResponse="The local server returned an incomplete or unexpected reconstruction. Try again; if it continues, restart the local server.";
export function dashboardHttpError(status,data){
  const message=record(data)?data.error:undefined;
  if(string(message)&&(intakeErrors.has(message)||isPublicCaptureMessage(message)))return message;
  if(status===429)return "Reconstruction capacity reached. Wait a moment, then try again.";
  if(status===408||status===504)return "The request timed out. Check that the local server is running, then try again.";
  if(status===403)return "The local server denied the request. Open the app using its loopback address.";
  if(status>=500)return "The local reconstruction server could not complete the request. Check that it is running, then try again.";
  return "Reconstruction was rejected. Check the input and local setup, then try again.";
}
function projectFiles(x){
  const names=["LICENSE","README.md","app.js","data.js","index.html","server.mjs","styles.css"];
  return record(x)&&Object.keys(x).length===names.length&&names.every(key=>Object.hasOwn(x,key)&&string(x[key]));
}
export function isDashboardResult(data){
  if(!record(data)||data.status!=="prototype"||!string(data.html)||!data.html.trim()||!record(data.spec)||!record(data.evidence))return false;
  const s=data.spec,e=data.evidence,v=data.validation;
  return string(s.sourceTitle)&&string(s.profile)&&list(s.capabilities,c=>record(c)&&string(c.id)&&string(c.label)&&string(c.basis)&&string(c.implementation)&&list(c.evidence,string))&&
    optional(s.interfaceLimits,x=>list(x,i=>record(i)&&string(i.id)&&string(i.label)&&number(i.count)&&string(i.status)))&&
    optional(s.workflowOrder,x=>list(x,string))&&
    optional(s.coverage,x=>record(x)&&string(x.mode)&&bool(x.possibleClientShell))&&
    optional(s.visual,x=>record(x)&&string(x.font)&&string(x.navMode)&&number(x.bodySize)&&number(x.headingSize)&&number(x.mobileHeading)&&number(x.sourceStylesheets))&&
    optional(s.planning,x=>record(x)&&string(x.mode)&&optional(x.warning,string)&&optional(x.modelAttempted,bool)&&optional(x.elapsedMs,number)&&optional(x.usage,u=>record(u)&&optional(u.inputTokens,number)&&optional(u.outputTokens,number)&&optional(u.totalTokens,number)))&&
    list(e.warnings,string)&&list(e.images,i=>record(i)&&string(i.src)&&string(i.alt))&&
    optional(e.routes,x=>list(x,r=>record(r)&&string(r.label)&&string(r.path)&&string(r.status)))&&
    record(v)&&string(v.status)&&list(v.checks,x=>record(x)&&string(x.name)&&bool(x.passed))&&
    optional(v.paletteAudit,x=>list(x,i=>statusEntry(i)&&nullable(i.source,string)&&nullable(i.output,string)))&&
    optional(v.collectionAudit,x=>list(x,i=>statusEntry(i)&&nullable(i.source,number)&&nullable(i.output,number)))&&
    optional(v.visualAudit,x=>list(x,i=>statusEntry(i)&&nullable(i.source,number)&&nullable(i.output,number)&&nullable(i.delta,number)))&&
    optional(data.projectFiles,projectFiles);
}
export async function decodeDashboardResponse(response){
  let data;
  // A reverse proxy's HTML error is not an application error object.
  if((response.headers.get("content-type")||"").toLowerCase().includes("application/json")){
    try{data=await response.json();}catch{/* interrupted or malformed body */}
  }
  if(!response.ok)return {error:dashboardHttpError(response.status,data)};
  if(!isDashboardResult(data))return {error:invalidResponse};
  return {data};
}
