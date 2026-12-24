/** Runs ONLY inside the disposable, networkless renderer container. */
import {chromium} from "playwright";
import {networkInterfaces} from "node:os";
const MAX_INPUT=2*1024*1024;
const MAX_OUTPUT=512*1024;
async function main(){
  // An accidental direct invocation on a networked host must fail closed.
  if(process.platform!=="linux"||!process.getuid||process.getuid()===0||Object.values(networkInterfaces()).flat().some(x=>x&&!x.internal))throw Error("Isolated non-root network namespace required");
  const chunks=[];let size=0;
  for await(const chunk of process.stdin){size+=chunk.length;if(size>MAX_INPUT)throw Error("Input limit");chunks.push(chunk);}
  const input=JSON.parse(Buffer.concat(chunks).toString("utf8"));
  if(!input||typeof input.html!=="string"||!input.html.trim()||Object.keys(input).some(x=>x!=="html"))throw Error("Invalid input");
  const browser=await chromium.launch({headless:true,chromiumSandbox:true,timeout:8000});
  try{
    const context=await browser.newContext({javaScriptEnabled:true,serviceWorkers:"block",acceptDownloads:false,viewport:{width:1440,height:900}});
    await context.route("**/*",route=>route.abort());
    const page=await context.newPage();
    // No origin credentials, source network navigation, scripts from remote
    // bundles, or third-party API requests. Only inline script can run.
    await page.setContent(input.html,{waitUntil:"domcontentloaded",timeout:5000});
    await page.waitForTimeout(750);
    if(page.url()!=="about:blank")throw Error("Unexpected navigation");
    const snapshot=await page.evaluate(()=>{
      const copy=document.documentElement.cloneNode(true);
      for(const node of copy.querySelectorAll("script,iframe,object,embed,meta[http-equiv],input[type=hidden]"))node.remove();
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
main().catch(()=>{process.stderr.write("Isolated rendering failed. No source content returned.\n");process.exitCode=1;});
