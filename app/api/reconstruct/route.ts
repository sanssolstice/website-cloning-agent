import { NextResponse } from "next/server";
import { capturePublicWebsite } from "../../../lib/reconstruction/capture.mjs";
import { renderStandalone } from "../../../lib/reconstruction/runtime.mjs";
import { verifyStandalone } from "../../../lib/reconstruction/verify.mjs";
import { planReconstruction } from "../../../lib/reconstruction/model.mjs";

export const runtime = "nodejs";
const MAX_REQUEST = 8192;
const WINDOW_MS=600_000;
const MAX_JOBS=20;
let active=0;
let jobs:number[]=[];
/** Small body, explicit JSON only; no user-supplied model endpoint or API key. */
async function readRequest(request:Request){
  if(!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))throw Error("JSON request required.");
  if(Number(request.headers.get("content-length")||0)>MAX_REQUEST)throw Error("Request too large.");
  if(!request.body)throw Error("Missing request body.");
  const reader=request.body.getReader(), decoder=new TextDecoder();let raw="",size=0;
  try {
    while(true){
      const chunk=await reader.read();if(chunk.done)break;
      size+=chunk.value.byteLength;
      if(size>MAX_REQUEST){await reader.cancel();throw Error("Request too large.");}
      raw+=decoder.decode(chunk.value,{stream:true});
    }
    return JSON.parse(raw+decoder.decode());
  }finally{reader.releaseLock();}
}
export async function POST(request: Request) {
  const origin=request.headers.get("origin");
  if(origin){
    // Next can canonicalize the internal URL to localhost, even when the client uses 127.0.0.1.
    const actual=new URL(request.url);
    const host=request.headers.get("host")||actual.host;
    if(origin!==actual.protocol+"//"+host)return NextResponse.json({error:"Cross-origin requests are not allowed."},{status:403});
  }
  let url:string;
  try {
    const body=await readRequest(request);
    if(!body||typeof body.url!=="string"||body.url.length>2048||Object.keys(body).some(k=>k!=="url"))throw Error("Enter a valid public URL.");
    url=body.url;
  }catch{
    return NextResponse.json({error:"Enter a valid public URL in a small JSON request."},{status:400});
  }
  // Process-local guardrails, not a replacement for authentication, infrastructure limits or an egress firewall.
  const now=Date.now();jobs=jobs.filter(t=>now-t<WINDOW_MS);
  if(active>=2||jobs.length>=MAX_JOBS)return NextResponse.json({error:"Reconstruction capacity reached. Try again later."},{status:429,headers:{"Retry-After":"60"}});
  active++;jobs.push(now);
  try {
    const evidence=await capturePublicWebsite(url);
    const plan=await planReconstruction(evidence);
    const result=renderStandalone(evidence, plan);
    const validation=await verifyStandalone(result);
    return NextResponse.json({ ...result, evidence, status:"prototype", validation });
  } catch(error) {
    return NextResponse.json({error:error instanceof Error ? error.message : "Reconstruction failed."},{status:400});
  }finally{active--;}
}
