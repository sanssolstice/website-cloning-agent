/** Runs ONLY inside the disposable, networkless renderer container. */
import {chromium} from "playwright";
import {networkInterfaces} from "node:os";
import {mkdir,readFile} from "node:fs/promises";
import {validateBundle} from "./script-bundle.mjs";
const MAX_INPUT=2*1024*1024;
const MAX_OUTPUT=512*1024;
let phase="isolation";
async function main(){
  // An accidental direct invocation on a networked host must fail closed.
  if(process.platform!=="linux"||!process.getuid||process.getuid()===0||Object.values(networkInterfaces()).flat().some(x=>x&&!x.internal))throw Error("Isolated non-root network namespace required");
  // Verify privileges before processing any source. Allowing the chroot
  // syscall for Chromium's inner user namespace must not grant privileges
  // to the outer container.
  const status=await readFile("/proc/self/status","utf8");
  for(const field of ["CapEff","CapPrm","CapBnd","CapAmb"]){
    const value=status.match(new RegExp("^"+field+":\\s*([a-f0-9]+)$","mi"))?.[1];
    if(!value||!/^[0]+$/.test(value))throw Error("Unexpected outer capabilities");
  }
  if(!/^NoNewPrivs:\s*1$/m.test(status)||!/^Seccomp:\s*2$/m.test(status))throw Error("Required privilege and syscall filters absent");
  phase="input";
  const chunks=[];let size=0;
  for await(const chunk of process.stdin){size+=chunk.length;if(size>MAX_INPUT)throw Error("Input limit");chunks.push(chunk);}
  const input=JSON.parse(Buffer.concat(chunks).toString("utf8"));
  if(!input||typeof input.html!=="string"||!input.html.trim()||Object.keys(input).some(x=>!["html","bundle"].includes(x)))throw Error("Invalid input");
  const bundle=input.bundle?validateBundle(input.bundle):null;
  phase="browser-filesystem";
  for(const path of ["/tmp/recon-cache","/tmp/recon-config","/tmp/recon-runtime"])await mkdir(path,{recursive:true,mode:0o700});
  phase="browser-startup";
  const browser=await chromium.launch({headless:true,chromiumSandbox:true,timeout:8000});
  try{
    phase="browser-context";
    const context=await browser.newContext({javaScriptEnabled:true,serviceWorkers:"block",acceptDownloads:false,viewport:{width:1440,height:900}});
    const page=await context.newPage();
    const scriptMap=new Map(bundle?.scripts.map(s=>[s.url,s.body])||[]);
    let documentServed=false;
    await context.route("**/*",async route=>{
      const req=route.request();
      if(bundle&&req.method()==="GET"&&req.url()===bundle.url&&req.isNavigationRequest()&&!documentServed&&req.frame()===page.mainFrame()){
        documentServed=true;
        return route.fulfill({status:200,contentType:"text/html; charset=utf-8",body:input.html});
      }
      if(req.method()==="GET"&&req.resourceType()==="script"&&scriptMap.has(req.url()))return route.fulfill({status:200,contentType:"application/javascript; charset=utf-8",body:scriptMap.get(req.url())});
      return route.abort();
    });
    // No origin credentials, source network navigation, scripts from remote
    // bundles, or third-party API requests. Only inline and explicitly prefetched scripts can run.
    phase="render";
    if(bundle)await page.goto(bundle.url,{waitUntil:"domcontentloaded",timeout:5000});
    else await page.setContent(input.html,{waitUntil:"domcontentloaded",timeout:5000});
    await page.waitForTimeout(750);
    if(page.url()!==(bundle?bundle.url:"about:blank"))throw Error("Unexpected navigation");
    phase="snapshot";
    const snapshot=await page.evaluate(()=>{
      const copy=document.documentElement.cloneNode(true);
      for(const node of copy.querySelectorAll("script,iframe,object,embed,base,meta[http-equiv],input[type=hidden]"))node.remove();
      for(const node of copy.querySelectorAll("*")){
        for(const a of [...node.attributes]){
          if(/^on/i.test(a.name)||/^(value|srcdoc|nonce|integrity)$/i.test(a.name))node.removeAttribute(a.name);
        }
        if(node.tagName==="TEXTAREA")node.textContent="";
      }
      return copy.outerHTML;
    });
    if(Buffer.byteLength(snapshot)>MAX_OUTPUT)throw Error("Snapshot output limit");
    process.stdout.write(JSON.stringify({html:snapshot}));
  }finally{await browser.close();}
}
main().catch(error=>{
  // Classify only startup errors, before the page runs. Never echo a source
  // exception, markup, browser logs, URL or stack trace.
  if(phase==="browser-startup"){
    const description=String(error?.message||"");
    // Test-only diagnostic before any source script runs; disabled by default.
    if(process.env.RECON_RENDER_DEBUG_STARTUP==="1")process.stderr.write("RECON_STARTUP_DETAIL:"+description.replace(/[\r\n\u0000-\u001f]/g," ").slice(0,3000)+"\n");
    if(/no usable sandbox|operation not permitted|namespace|sandbox.*fail/i.test(description))phase="browser-sandbox";
    else if(/executable doesn't exist|executable not found|browser.*not installed/i.test(description))phase="browser-missing";
    else if(/permission denied|read-only file system/i.test(description))phase="browser-filesystem";
  }
  process.stderr.write("RECON_RENDER_ERROR:"+phase+"\n");process.exitCode=1;
});
