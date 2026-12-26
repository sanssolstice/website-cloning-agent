// No source/network/provider requests. This exercises the local capture -> planner
// -> standalone browser path using a tiny owned fixture; it never reads API keys.
const version=Number(process.versions.node.split(".")[0]);
if(version!==24){
  console.error("SETUP BLOCKED: Use Node.js 24 LTS (the version covered by CI), then rerun npm ci.");
  process.exitCode=1;
}else{
  console.log("PASS: Node.js 24");
  try{
    await import("next");
    await import("playwright");
    console.log("PASS: application and browser dependencies");
  }catch{
    console.error("SETUP BLOCKED: Install dependencies with npm ci --ignore-scripts --no-audit --no-fund.");
    process.exitCode=1;
  }
  if(!process.exitCode){
    try{
      const {captureRenderedSnapshot}=await import("../lib/reconstruction/capture.mjs");
      const {renderStandalone}=await import("../lib/reconstruction/runtime.mjs");
      const {verifyStandalone}=await import("../lib/reconstruction/verify.mjs");
      const markup='<title>Local setup check</title><main><h1>Reading guide</h1><article><h2>First note</h2></article><article><h2>Second note</h2></article></main>';
      const evidence=await captureRenderedSnapshot("https://setup.invalid/guide",markup);
      console.log("PASS: Chromium can observe a local fixture");
      const result=await verifyStandalone(renderStandalone(evidence));
      if(result.status!=="local-checks-passed")throw Error("Local browser verification failed");
      console.log("PASS: standalone export supports search, saving, mobile layout and no outbound requests");
      console.log("READY: npm run dev, then open http://127.0.0.1:3000");
      console.log("No model or source request was made. Live URL access is not tested by this check.");
    }catch{
      console.error("SETUP BLOCKED: Chromium capture or local verification failed.");
      console.error("Run npx playwright install chromium; on Linux with missing browser libraries use npx playwright install --with-deps chromium. If RECON_CHROMIUM_PATH is set, verify or unset it.");
      process.exitCode=1;
    }
  }
}
