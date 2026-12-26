// Synthetic, rights-cleared fixture set. No source pages or secrets are sent.
// Model inference is opt-in; default evaluates only the deterministic planner.
import {planReconstruction,createModelBudget} from "../lib/reconstruction/model.mjs";
const args=process.argv.slice(2),useProvider=args.includes("--provider"),selectors=args.filter(x=>x.startsWith("--case="));
if(args.some(x=>x!=="--provider"&&!x.startsWith("--case="))||selectors.length>1||selectors.length&&!useProvider){
 console.error("Usage: node scripts/evaluate-reconstruction-model.mjs [--provider [--case=converter-guide]]");process.exit(2);
}
const chosen=selectors[0]?.slice("--case=".length);
if(useProvider&&(process.env.RECON_MODEL_BENCHMARK_ALLOW!=="1"||process.env.RECON_MODEL_ENABLED!=="1")){
  console.error("Provider evaluation may consume credits. Set RECON_MODEL_BENCHMARK_ALLOW=1 and RECON_MODEL_ENABLED=1 first.");process.exit(2);
}
const simple=[
 ["audio","music","Audio player and playlists",["Music library","Album collection"],["Play","Next","Create playlist"]],
 ["store","commerce","Product catalog",["Shop products","Categories"],["Search","Add to cart","Checkout"]],
 ["board","workspace","Project task board",["Tasks","Kanban"],["Create task","Change status"]],
 ["metrics","analytics","Metrics dashboard",["Monthly reports","Statistics"],["Date range","Chart"]],
 ["reading","content","Reading library",["Essay collection","Reference notes"],["Search","Save reading list"]]
].map(([name,profile,title,headings,controls])=>({name,profile,primary:"collection",evidence:{title,headings,controls},provider:false}));
// Five additional mixed, synthetic examples. Only these are sent during the
// optional provider comparison, so the five-call budget is unchanged.
const mixed=[
 {name:"audio-help",profile:"music",primary:"collection",evidence:{title:"Audio player",headings:["Albums","Music library","FAQ"],controls:["Play","Next","Create playlist"]}},
 {name:"store-checklist",profile:"commerce",primary:"collection",evidence:{title:"Outdoor gear shop",headings:["Products","Packing checklist"],controls:["Add to cart","Search","Checkout"],checklist:["Pack notebook","Fill water bottle"]}},
 {name:"launch-checklist",profile:"workspace",primary:"checklist",evidence:{title:"Project launch checklist",headings:["Tasks","Workspace","Release checklist"],controls:["Add task","Change status"],checklist:["Review notes","Run checks"]}},
 {name:"dashboard-helper",profile:"analytics",primary:"collection",evidence:{title:"Metrics dashboard",headings:["Monthly reports","Statistics","Distance converter","Kilometres to miles"],controls:["Chart","Date range","Convert"]}},
 {name:"converter-guide",profile:"content",primary:"conversion",evidence:{title:"Unit converter",headings:["Celsius to Fahrenheit","Frequently asked questions"],controls:["Convert"]}}
].map(x=>({...x,provider:true}));
const cases=[...simple,...mixed];
if(chosen!==undefined&&!mixed.some(x=>x.name===chosen)){
 console.error("Unknown provider fixture. Choose one of: "+mixed.map(x=>x.name).join(", "));process.exit(2);
}
const providerFixtures=useProvider?(chosen===undefined?mixed.length:1):0;
let baselineCorrect=0,baselinePrimaryCorrect=0,providerCorrect=0,providerPrimaryCorrect=0,assisted=0,attempted=0,assistedCorrect=0,assistedPrimaryCorrect=0;
const budget=createModelBudget();
for(const item of cases){
 const evidence={url:"https://fixture.example/",...item.evidence};
 const baseline=await planReconstruction(evidence,{env:{}});
 if(baseline.profile===item.profile)baselineCorrect++;
 if(baseline.workflowOrder[0]===item.primary)baselinePrimaryCorrect++;
 const compare=useProvider&&item.provider&&(chosen===undefined||item.name===chosen);
 const result=compare?await planReconstruction(evidence,{budget}):baseline;
 if(compare){
  if(result.profile===item.profile)providerCorrect++;
  if(result.workflowOrder[0]===item.primary)providerPrimaryCorrect++;
  if(result.planning.modelAttempted)attempted++;
  if(result.planning.mode==="model-assisted"){
   assisted++;if(result.profile===item.profile)assistedCorrect++;
   if(result.workflowOrder[0]===item.primary)assistedPrimaryCorrect++;
  }
 }
 console.log(JSON.stringify({case:item.name,expectedProfile:item.profile,expectedPrimary:item.primary,baseline:baseline.profile,baselineOrder:baseline.workflowOrder,actual:result.profile,actualOrder:result.workflowOrder,mode:result.planning.mode,providerCompared:compare,reason:result.planning.reason,elapsedMs:result.planning.elapsedMs,usage:result.planning.usage}));
}
console.log(JSON.stringify({fixtures:cases.length,baselineCorrect,baselinePrimaryCorrect,providerFixtures,providerCorrect,providerPrimaryCorrect,modelAssisted:assisted,assistedCorrect,assistedPrimaryCorrect,attempted,providerRequested:useProvider}));
if(baselineCorrect!==cases.length||baselinePrimaryCorrect!==cases.length)process.exitCode=1;
if(useProvider&&assisted===0)process.exitCode=2;
