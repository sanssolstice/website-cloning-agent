// Interactive, no network. New .env.local only; never print the credential.
import {lstat,writeFile} from "node:fs/promises";
import {createInterface} from "node:readline/promises";
import {stdin,stdout} from "node:process";
import {setupText,setupValues} from "../lib/reconstruction/local-model-setup.mjs";
const file=".env.local";
async function exists(path){try{await lstat(path);return true;}catch(error){if(error.code==="ENOENT")return false;throw error;}}
async function readSecret(){
  if(!stdin.isTTY||!stdout.isTTY||typeof stdin.setRawMode!=="function")throw Error("Use an interactive local terminal.");
  const oldRaw=stdin.isRaw;
  stdin.setRawMode(true);
  stdout.write("API key (hidden; Enter if your local server needs no key): ");
  stdin.resume();
  try{
    return await new Promise((resolve,reject)=>{
      let input="";
      const finish=(error,value)=>{stdin.off("data",onData);stdin.off("end",onEnd);stdin.off("error",onError);if(error)reject(error);else resolve(value);};
      const onEnd=()=>finish(Error("Input ended; no configuration written."));
      const onError=()=>finish(Error("Could not read the key."));
      const onData=chunk=>{
        for(const code of Buffer.from(chunk)){
          if(code===3||code===4||code===27){finish(Error("Cancelled; no configuration written."));return;}
          if(code===10||code===13){finish(null,input);return;}
          if(code===8||code===127){input=input.slice(0,-1);continue;}
          if(code<32||code>126||input.length>=4096){finish(Error("Unsupported key input; use private manual configuration."));return;}
          input+=String.fromCharCode(code);
        }
      };
      stdin.on("data",onData);stdin.once("end",onEnd);stdin.once("error",onError);
    });
  }finally{stdin.setRawMode(oldRaw);stdin.pause();stdout.write("\n");}
}
try{
  if(process.argv.length!==2||!stdin.isTTY||!stdout.isTTY)throw Error("Run npm run model:configure in an interactive local terminal (no arguments or piped keys).");
  if(await exists(file))throw Error(".env.local already exists; not overwritten. Use npm run model:check or edit it privately.");
  if(Object.keys(process.env).some(k=>k.startsWith("RECON_MODEL_")||k.startsWith("NEXT_PUBLIC_RECON_MODEL_")))throw Error("Existing terminal model settings detected. Open a clean terminal before configuring.");
  // Next development-specific files can take precedence over .env.local.
  if(await exists(".env.development.local"))throw Error(".env.development.local already exists; use private manual configuration to avoid conflicting settings.");
  const rl=createInterface({input:stdin,output:stdout});
  let baseUrl,model,dailyLimit,answer;
  try{
    console.log("This saves your model settings locally. Setup itself makes zero requests.");
    console.log("A configured hosted model may charge for later requests; set a provider budget first.");
    baseUrl=(await rl.question("OpenAI-compatible base URL [http://127.0.0.1:11434/v1]: ")).trim()||"http://127.0.0.1:11434/v1";
    model=(await rl.question("Exact installed/authorized model ID: ")).trim();
    dailyLimit=(await rl.question("Maximum attempts per UTC day in this process [5]: ")).trim()||"5";
    answer=(await rl.question("Create a new private .env.local and enable this model? [y/N]: ")).trim().toLowerCase();
  }finally{rl.close();stdin.pause();}
  if(answer!=="y")throw Error("Cancelled; no configuration written.");
  // Validate all non-secret answers before asking for the credential.
  setupValues({baseUrl,model,key:"validation-only",dailyLimit});
  const key=await readSecret();
  const values=setupValues({baseUrl,model,key,dailyLimit});
  await writeFile(file,setupText(values),{flag:"wx",mode:0o600});
  console.log("Created .env.local; credential not printed. On Windows keep this file in a private account folder.");
  console.log("Next: npm run model:check. Restart the app after configuration.");
}catch(error){
  // No Node errors (which may include environment values) are printed.
  const safe=new Set(["EEXIST","EACCES","EPERM","ENOENT"]);
  const friendly=error instanceof Error&&!error.code&&/^(Run npm|\.env|Existing terminal|Cancelled|Input ended|Could not read|Unsupported key input|Use an interactive|Enter |Credential has|A hosted|Use whole|Invalid model)/.test(error.message);
  console.error("SETUP BLOCKED: "+(friendly?error.message:safe.has(error?.code)?"Could not exclusively create the private file.":"Could not safely configure model."));
  process.exitCode=1;
}
