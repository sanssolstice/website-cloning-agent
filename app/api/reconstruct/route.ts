import { NextResponse } from "next/server";
import { capturePublicWebsite } from "../../../lib/reconstruction/capture.mjs";
import { renderStandalone } from "../../../lib/reconstruction/runtime.mjs";

export const runtime = "nodejs";
export async function POST(request: Request) {
  try {
    const origin=request.headers.get("origin");
    if(origin && origin!==new URL(request.url).origin) return NextResponse.json({error:"Cross-origin requests are not allowed."},{status:403});
    const {url}=await request.json();
    if(typeof url!=="string"||url.length>2048)return NextResponse.json({error:"Enter a valid public URL."},{status:400});
    const evidence=await capturePublicWebsite(url);
    const result=renderStandalone(evidence);
    return NextResponse.json({ ...result, evidence, status:"prototype", validation:"not-browser-verified" });
  } catch(error) {
    return NextResponse.json({error:error instanceof Error ? error.message : "Reconstruction failed."},{status:400});
  }
}
