import {captureBenchmarkRoot} from "../lib/reconstruction/capture.mjs";
import {publicCaptureError} from "../lib/reconstruction/public-errors.mjs";
import {renderStandalone} from "../lib/reconstruction/runtime.mjs";
import {verifyStandalone} from "../lib/reconstruction/verify.mjs";
const targets=[
  ["YouTube","https://www.youtube.com/","Video playback, seeking, captions, search, queue"],
  ["Spotify","https://open.spotify.com/","Audio playback, search, playlist editing, queue"],
  ["Trello","https://trello.com/","Boards, cards, lists, drag/drop, persistence"],
  ["Notion","https://www.notion.com/","Nested pages, rich text blocks, editing, persistence"],
  ["Amazon","https://www.amazon.in/","Catalog, search, product detail, cart, simulated orders"],
  ["Uber","https://www.uber.com/","Pickup/dropoff, synthetic quotes, local trip status"],
  ["Discord","https://discord.com/","Servers, channels, local messaging, persistence"],
  ["Instagram","https://www.instagram.com/","Feed, local post, comments, likes, bookmarks"]
];
// Explicitly opt in; never runs in CI. Requires site permission in addition to
// robots. No model provider is called. Report counts, not copied content.
if(!process.argv.includes("--permission-confirmed")){
  console.error("Run only for public pages you are authorized to observe: node scripts/benchmark-public-apps.mjs --permission-confirmed");
  process.exitCode=2;
}else{
  const results=[];
  for(const [name,url,requiredWorkflows] of targets){
    const row={name,url,requiredWorkflows,sourceInteractionsVerified:false,exactCloneVerified:false};
    try{
      const e=await captureBenchmarkRoot(url);
      const out=renderStandalone(e);
      const verification=await verifyStandalone(out);
      Object.assign(row,{status:"observed-root-only",mode:e.coverage?.mode,headingCount:e.headings?.length??0,controlCount:e.controls?.length??0,recordCount:e.records?.length??0,profile:out.spec.profile,
        localVerification:verification.status,checks:verification.checks,visualAudit:verification.visualAudit,paletteAudit:verification.paletteAudit,collectionAudit:verification.collectionAudit});
    }catch(error){
      const dns=["ENOTFOUND","EAI_AGAIN","EAI_FAIL"].includes(error?.code)||error?.message==="Source DNS lookup timed out.";
      Object.assign(row,{status:error?.benchmarkStatus||(dns?"transport-dns-unavailable":"capture-failed"),reason:publicCaptureError(error),localVerification:"not-run"});
    }
    results.push(row);
    console.error(name+": "+row.status+" / "+row.localVerification);
  }
  console.log(JSON.stringify({date:new Date().toISOString(),scope:"Direct pinned unauthenticated root-only evidence; no assets, scripts, provider, secondary routes, or exact clone claim.",results},null,2));
}
