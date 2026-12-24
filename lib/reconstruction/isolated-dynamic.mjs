import {spawn} from "node:child_process";
import {randomUUID} from "node:crypto";
import {resolve} from "node:path";
import {validateBundle} from "./script-bundle.mjs";
const IMAGE="reconstruction-renderer:local";
// Resolve against the trusted server working directory (repository root), including Next builds.
const PROFILE=resolve(process.cwd(),"docker/playwright-seccomp.json");
const MAX_INPUT=2*1024*1024,MAX_OUTPUT=4*512*1024;
export function containerArguments(name,{debugStartup=false}={}){
  if(!/^recon-render-[a-f0-9-]{36}$/.test(name))throw Error("Invalid container name");
  return ["run","--rm","--name",name,"--pull","never","--network","none","--read-only","--cap-drop","ALL",
    "--security-opt","no-new-privileges","--security-opt","seccomp="+PROFILE,"--memory","768m","--memory-swap","768m","--cpus","1.5",
    "--pids-limit","128","--shm-size","128m","--tmpfs","/tmp:rw,noexec,nosuid,size=256m,mode=1777","--user","pwuser","--init",...(debugStartup?["--env","RECON_RENDER_DEBUG_STARTUP=1"]:[]),"-i",IMAGE];
}
export function classifyRendererFailure(code,diagnostics){
  const match=String(diagnostics||"").match(/(?:^|\n)RECON_RENDER_ERROR:(isolation|input|browser-startup|browser-sandbox|browser-missing|browser-filesystem|browser-context|render|snapshot)(?:\r?\n|$)/);
  if(match)return "Isolated renderer failed ("+match[1]+")";
  if(code===125)return "Isolated renderer could not start (Docker configuration)";
  if(code===126||code===127)return "Isolated renderer could not start (container entrypoint)";
  if(code===137)return "Isolated renderer was terminated (resource limit or external stop)";
  return "Isolated renderer exited without a recognized diagnostic";
}
/** No in-process or unsandboxed fallback. Docker must be explicitly installed and the local image already built. */
export async function isolatedRender(html,{debugStartup=false,bundle}={}){
  if(typeof html!=="string"||!html.trim())throw Error("Missing HTML");
  const raw=JSON.stringify({html,...(bundle?{bundle:validateBundle(bundle)}:{})});
  if(Buffer.byteLength(raw)>MAX_INPUT)throw Error("Renderer input limit");
  const name="recon-render-"+randomUUID();
  const args=containerArguments(name,{debugStartup});
  let child;
  try{
    return await new Promise((resolve,reject)=>{
      child=spawn("docker",args,{stdio:["pipe","pipe","pipe"],windowsHide:true});
      const outputs=[];let bytes=0,finished=false,diagnostics="";
      // Consume stderr without exporting its contents; retain a bounded
      // prefix for known phase codes only.
      child.stderr.on("data",chunk=>{if(diagnostics.length<4096)diagnostics=(diagnostics+chunk.toString("utf8")).slice(0,4096);});
      const stop=(err,value)=>{if(finished)return;finished=true;clearTimeout(timer);if(err)reject(err);else resolve(value);};
      const timer=setTimeout(()=>{child.kill();stop(Error("Isolated renderer deadline exceeded"));},16000);
      child.on("error",()=>stop(Error("Isolated renderer unavailable")));
      child.stdin.on("error",()=>stop(Error("Isolated renderer rejected its input")));
      child.stdout.on("data",chunk=>{bytes+=chunk.length;if(bytes>MAX_OUTPUT){child.kill();stop(Error("Isolated renderer output limit"));}else outputs.push(chunk);});
      child.on("close",code=>{
        if(code!==0){
          const reason=classifyRendererFailure(code,diagnostics);
          const detail=debugStartup?diagnostics.match(/(?:^|\n)RECON_STARTUP_DETAIL:([^\r\n]{1,3000})/)?.[1]:null;
          stop(Error(detail?reason+" · "+detail:reason));return;
        }
        try{const output=JSON.parse(Buffer.concat(outputs).toString("utf8"));if(typeof output.html!=="string"||!output.html.trim()||Buffer.byteLength(output.html)>512*1024)throw Error("invalid");stop(null,output.html);}catch{stop(Error("Invalid isolated renderer response"));}
      });
      child.stdin.end(raw);
    });
  }finally{
    // Killing the CLI alone does not necessarily stop its container. Remove
    // only the unique name assigned to this invocation, with a bounded wait.
    if(child)await new Promise(resolve=>{
      const cleanup=spawn("docker",["rm","--force",name],{stdio:"ignore",windowsHide:true});
      const timer=setTimeout(()=>{cleanup.kill();resolve();},4000);
      const done=()=>{clearTimeout(timer);resolve();};
      cleanup.on("error",done);cleanup.on("close",done);
    });
  }
}
