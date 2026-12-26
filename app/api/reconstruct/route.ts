import { NextResponse } from "next/server";
import { publicCaptureError } from "../../../lib/reconstruction/public-errors.mjs";
import { capturePublicWebsite, captureRenderedSnapshot, MAX_SNAPSHOT_BYTES } from "../../../lib/reconstruction/capture.mjs";
import { renderStandalone } from "../../../lib/reconstruction/runtime.mjs";
import { verifyStandalone } from "../../../lib/reconstruction/verify.mjs";
import { planReconstruction } from "../../../lib/reconstruction/model.mjs";

export const runtime = "nodejs";
const MAX_REQUEST = 8192;
const MAX_SNAPSHOT_REQUEST=4*MAX_SNAPSHOT_BYTES+8192;
const WINDOW_MS=600_000;
const MAX_JOBS=20;
let active=0;
let jobs:number[]=[];
/** Small body, explicit JSON only; no user-supplied model endpoint or API key. */
async function readRequest(request:Request,maxBytes:number){
  if(!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))throw Error("JSON request required.");
  if(Number(request.headers.get("content-length")||0)>maxBytes)throw Error("Request too large.");
  if(!request.body)throw Error("Missing request body.");
  const reader=request.body.getReader(), decoder=new TextDecoder();let raw="",size=0;
  try {
    while(true){
      const chunk=await reader.read();if(chunk.done)break;
      size+=chunk.value.byteLength;
      if(size>maxBytes){await reader.cancel();throw Error("Request too large.");}
      raw+=decoder.decode(chunk.value,{stream:true});
    }
    return JSON.parse(raw+decoder.decode());
  }finally{reader.releaseLock();}
}
export async function POST(request: Request) {
  // Local beta only: reject unexpected Host values before reading any request
  // or making source/model requests. This mitigates browser DNS rebinding;
  // it is not authentication or protection against a direct, exposed server.
  const actual=new URL(request.url),host=request.headers.get("host")||actual.host;
  if(!/^(?:localhost|127\.0\.0\.1|\[::1\])(?::[0-9]{1,5})?$/i.test(host))return NextResponse.json({error:"Use the local loopback address to access the reconstruction agent."},{status:403});
  const origin=request.headers.get("origin");
  if(origin&&origin!==actual.protocol+"//"+host)return NextResponse.json({error:"Cross-origin requests are not allowed."},{status:403});
  let url:string, snapshot:string|undefined, dynamicRequested=false,bundlesRequested=false;
  const snapshotMode=request.headers.get("x-recon-input")==="snapshot";
  try {
    const body=await readRequest(request,snapshotMode?MAX_SNAPSHOT_REQUEST:MAX_REQUEST);
    if(!body||typeof body.url!=="string"||body.url.length>2048||Object.keys(body).some(k=>!(snapshotMode?["url","snapshot","permissionConfirmed"]:["url","isolatedInlineConfirmed","isolatedScriptsConfirmed"]).includes(k)))throw Error("Enter a valid public URL.");
    url=body.url;
    if(!snapshotMode&&Object.hasOwn(body,"isolatedInlineConfirmed")){
      if(body.isolatedInlineConfirmed!==true)throw Error("Invalid rendering consent.");
      dynamicRequested=true;
    }
    if(!snapshotMode&&Object.hasOwn(body,"isolatedScriptsConfirmed")){
      if(body.isolatedScriptsConfirmed!==true||!dynamicRequested)throw Error("Invalid script resource consent.");
      bundlesRequested=true;
    }
    if(snapshotMode){
      if(body.permissionConfirmed!==true||typeof body.snapshot!=="string"||!body.snapshot.trim()||Buffer.byteLength(body.snapshot,"utf8")>MAX_SNAPSHOT_BYTES)throw Error("Invalid snapshot.");
      snapshot=body.snapshot;
    }
  }catch{
    return NextResponse.json({error:snapshotMode?"Provide a public URL, permission confirmation and a nonempty HTML snapshot up to 512 KiB.":"Enter a valid public URL in a small JSON request."},{status:400});
  }
  // Process-local guardrails, not a replacement for authentication, infrastructure limits or an egress firewall.
  const now=Date.now();jobs=jobs.filter(t=>now-t<WINDOW_MS);
  if(active>=2||jobs.length>=MAX_JOBS)return NextResponse.json({error:"Reconstruction capacity reached. Try again later."},{status:429,headers:{"Retry-After":"60"}});
  active++;jobs.push(now);
  try {
    const evidence=snapshot!==undefined?await captureRenderedSnapshot(url,snapshot):await capturePublicWebsite(url,{dynamicRequested,dynamicEnabled:process.env.RECON_DYNAMIC_ENABLED==="1",bundlesRequested});
    const plan=await planReconstruction(evidence,snapshot!==undefined||dynamicRequested?{env:{NODE_ENV:process.env.NODE_ENV,RECON_MODEL_ENABLED:"0"}}:undefined);
    const result=renderStandalone(evidence, plan);
    const validation=await verifyStandalone(result);
    return NextResponse.json({ ...result, evidence, status:"prototype", validation });
  } catch(error) {
    return NextResponse.json({error:snapshotMode?"Snapshot could not be observed. Use public HTTP(S), nonempty rendered HTML and a working local Chromium installation.":publicCaptureError(error)},{status:400});
  }finally{active--;}
}
