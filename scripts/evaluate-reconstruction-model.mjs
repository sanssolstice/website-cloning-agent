// Synthetic, rights-cleared fixture set. No source pages or secrets are sent.
// Model inference is opt-in; default evaluates only the deterministic planner.
import {planReconstruction,createModelBudget} from "../lib/reconstruction/model.mjs";
const useProvider=process.argv.includes("--provider");
if(useProvider&&(process.env.RECON_MODEL_BENCHMARK_ALLOW!=="1"||process.env.RECON_MODEL_ENABLED!=="1")){
  console.error("Provider evaluation may consume credits. Set RECON_MODEL_BENCHMARK_ALLOW=1 and RECON_MODEL_ENABLED=1 first.");process.exit(2);
}
const cases=[
 ["audio","music","Audio player and playlists",["Music library","Album collection"],["Play","Next","Create playlist"]],
 ["store","commerce","Product catalog",["Shop products","Categories"],["Search","Add to cart","Checkout"]],
 ["board","workspace","Project task board",["Tasks","Kanban"],["Create task","Change status"]],
 ["metrics","analytics","Metrics dashboard",["Monthly reports","Statistics"],["Date range","Chart"]],
 ["reading","content","Reading library",["Essay collection","Reference notes"],["Search","Save reading list"]]
];
let baselineCorrect=0,providerCorrect=0,assisted=0,attempted=0;
const budget=createModelBudget();
for(const [name,expected,title,headings,controls] of cases){
 const evidence={url:"https://fixture.example/",title,headings,controls};
 const baseline=await planReconstruction(evidence,{env:{}});
 if(baseline.profile===expected)baselineCorrect++;
 const result=useProvider?await planReconstruction(evidence,{budget}):baseline;
 if(result.profile===expected)providerCorrect++;
 if(result.planning.modelAttempted)attempted++;
 if(result.planning.mode==="model-assisted")assisted++;
 console.log(JSON.stringify({case:name,expected,baseline:baseline.profile,actual:result.profile,mode:result.planning.mode,reason:result.planning.reason,elapsedMs:result.planning.elapsedMs,usage:result.planning.usage}));
}
console.log(JSON.stringify({fixtures:cases.length,baselineCorrect,resultCorrect:providerCorrect,modelAssisted:assisted,attempted,providerRequested:useProvider}));
if(baselineCorrect!==cases.length)process.exitCode=1;
if(useProvider&&assisted===0)process.exitCode=2;
