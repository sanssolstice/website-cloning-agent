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
].map(([name,profile,title,headings,controls])=>({name,profile,primary:"collection",modules:["collection"],evidence:{title,headings,controls},provider:false}));
// Five additional mixed, synthetic examples. Only these are sent during the
// optional provider comparison, so the five-call budget is unchanged.
const mixed=[
 {name:"audio-help",profile:"music",primary:"collection",modules:["collection","help"],required:["faq"],evidence:{title:"Audio player",headings:["Albums","Music library","FAQ"],controls:["Play","Next","Create playlist"]}},
 {name:"store-checklist",profile:"commerce",primary:"collection",modules:["collection","checklist"],required:["checklist"],evidence:{title:"Outdoor gear shop",headings:["Products","Packing checklist"],controls:["Add to cart","Search","Checkout"],checklist:["Pack notebook","Fill water bottle"]}},
 {name:"launch-checklist",profile:"workspace",primary:"checklist",modules:["collection","checklist"],required:["checklist"],evidence:{title:"Project launch checklist",headings:["Tasks","Workspace","Release checklist"],controls:["Add task","Change status"],checklist:["Review notes","Run checks"]}},
 {name:"dashboard-helper",profile:"analytics",primary:"collection",modules:["collection","conversion"],required:["convert-distance"],evidence:{title:"Metrics dashboard",headings:["Monthly reports","Statistics","Distance converter","Kilometres to miles"],controls:["Chart","Date range","Convert"]}},
 {name:"converter-guide",profile:"content",primary:"conversion",modules:["collection","conversion","help"],required:["convert-temperature","faq"],evidence:{title:"Unit converter",headings:["Celsius to Fahrenheit","Frequently asked questions"],controls:["Convert"]}}
].map(x=>({...x,provider:true}));
// Newer structural capabilities have separate expected invariants; the
// default provider run is still exactly five mixed requests. Opt in to one
// of the additional model-eligible cases using --case=NAME.
const structural=[
 {name:"native-select",profile:"content",primary:"native-select",modules:["native-select"],required:["native-select"],evidence:{title:"Select",headings:["Select"],interfaceLimits:{selectionControls:1},nativeSelect:{label:"Example select",count:4,disabled:[1],width:1440,height:38}},localOnly:true},
 {name:"native-range",profile:"content",primary:"native-range",modules:["native-range"],required:["native-range"],evidence:{title:"Range",headings:["Range"],interfaceLimits:{rangeControls:1},nativeRange:{label:"Example range",min:0,max:5,step:.5,width:1440}},localOnly:true},
 {name:"local-ride-planner",profile:"content",primary:"ride",modules:["ride"],required:["ride-planner"],evidence:{title:"Find a trip",headings:["Find a trip"],rideForm:true},localOnly:true},
 {name:"standalone-local-audio",profile:"content",primary:"local-audio",modules:["local-audio"],required:["local-audio"],evidence:{title:"Local audio player",headings:["Local audio player"],localAudioImport:true}},
 {name:"standalone-block-editor",profile:"content",primary:"block-editor",modules:["block-editor"],required:["block-editor"],evidence:{title:"Document editor",headings:["Document editor"],blockEditorCount:3,blockToolMenu:true},localOnly:true},
 {name:"channel-chat",profile:"content",primary:"chat",modules:["chat"],required:["local-chat"],evidence:{title:"Chat workspace",headings:["Channels"],controls:["Create channel","Type a message"],chatComposerCount:1,chatChannelCount:1,chatNav:true},localOnly:true},
 {name:"block-documents",profile:"content",primary:"documents",modules:["documents"],required:["document-workspace"],evidence:{title:"Document editor",headings:["Document editor"],controls:["New page","Add block"],documentEditorCount:1}},
 {name:"native-video",profile:"content",primary:"video",modules:["video","collection"],required:["video-player"],evidence:{title:"Video player workshop",headings:["Video player"],videoPlayerCount:1}},
 {name:"custom-video",profile:"content",primary:"video",modules:["video"],required:["video-player"],evidence:{title:"Video player",headings:["Video player"],controls:["Play","Mute","Settings"],visibleVideoCount:1,videoSeekCount:1,videoGeometry:{desktop:{width:960,height:null,left:240,top:71,viewport:1440},mobile:{width:358,height:null,left:16,top:71,viewport:390}}}},
 {name:"native-calculator",profile:"content",primary:"calculator",modules:["calculator"],required:["calculator"],evidence:{title:"Basic calculator",headings:["Calculator"],controls:[...Array.from({length:10},(_,i)=>String(i)),"+","-","*","/","="]}},
 {name:"sortable-table",profile:"content",primary:"table",modules:["table"],required:["table"],evidence:{title:"Sortable data table",headings:["Data table"],tableColumns:[{label:"Item",sortable:true},{label:"Count",sortable:true},{label:"Notes",sortable:false}]}},
 {name:"tabbed-reference",profile:"content",primary:"tabs",modules:["tabs","collection"],required:["tabs"],evidence:{title:"Reference tabs",headings:["Guide"],tabs:["Overview","Examples","Resources"]}},
 {name:"observed-store",profile:"commerce",primary:"collection",modules:["collection"],required:["observed-catalog","record-detail"],evidence:{title:"Product catalog",controls:["Add to cart"],productRecords:[{label:"Desk tray"},{label:"Field notebook"}]}},
 {name:"empty-todo",profile:"workspace",primary:"collection",modules:["collection"],required:["task-list"],evidence:{title:"To-do tasks",headings:["Tasks"],taskEntry:true}},
 {name:"linked-library",profile:"content",primary:"collection",modules:["collection"],required:["group-filter","route-navigation","route-collection"],evidence:{title:"Reading library",records:[{label:"Intro",group:"Notes"},{label:"Field guide",group:"References"}],routes:[{status:"observed",label:"Topics",path:"/topics",title:"Topics",headings:["Topics"],records:[{label:"Example",group:"Public notes"}]}]}},
 {name:"explicit-kanban",profile:"workspace",primary:"collection",modules:["collection"],required:["kanban-board"],evidence:{title:"Kanban task board",headings:["To Do","In Progress","Done"],controls:["Add task"]},localOnly:true}
];
const cases=[...simple,...mixed,...structural];
const selectable=[...mixed,...structural.filter(x=>!x.localOnly)];
if(chosen!==undefined&&!selectable.some(x=>x.name===chosen)){
 console.error("Unknown provider fixture. Choose one of: "+selectable.map(x=>x.name).join(", "));process.exit(2);
}
const providerFixtures=useProvider?(chosen===undefined?mixed.length:1):0;
let baselineCorrect=0,baselinePrimaryCorrect=0,baselineCapabilitiesCorrect=0,providerCorrect=0,providerPrimaryCorrect=0,assisted=0,attempted=0,assistedCorrect=0,assistedPrimaryCorrect=0,assistedCapabilitiesCorrect=0;
const invariants=(result,item)=>{
 const modules=item.modules;
 return modules.length===result.workflowOrder.length&&modules.every(id=>result.workflowOrder.includes(id))&&(item.required??[]).every(id=>result.capabilities.some(c=>c.id===id&&c.implementation==="planned-local"));
};
const budget=createModelBudget();
for(const item of cases){
 const evidence={url:"https://fixture.example/",...item.evidence};
 const baseline=await planReconstruction(evidence,{env:{}});
 if(baseline.profile===item.profile)baselineCorrect++;
 if(baseline.workflowOrder[0]===item.primary)baselinePrimaryCorrect++;
 const baselineInvariants=invariants(baseline,item);if(baselineInvariants)baselineCapabilitiesCorrect++;
 const compare=useProvider&&(chosen===undefined?item.provider:item.name===chosen);
 const result=compare?await planReconstruction(evidence,{budget}):baseline;
 if(compare){
  if(result.profile===item.profile)providerCorrect++;
  if(result.workflowOrder[0]===item.primary)providerPrimaryCorrect++;
  if(result.planning.modelAttempted)attempted++;
  if(result.planning.mode==="model-assisted"){
   assisted++;if(invariants(result,item))assistedCapabilitiesCorrect++;if(result.profile===item.profile)assistedCorrect++;
   if(result.workflowOrder[0]===item.primary)assistedPrimaryCorrect++;
  }
 }
 console.log(JSON.stringify({case:item.name,expectedProfile:item.profile,expectedPrimary:item.primary,baseline:baseline.profile,baselineOrder:baseline.workflowOrder,actual:result.profile,actualOrder:result.workflowOrder,baselineInvariants,actualInvariants:invariants(result,item),mode:result.planning.mode,providerCompared:compare,reason:result.planning.reason,elapsedMs:result.planning.elapsedMs,usage:result.planning.usage}));
}
console.log(JSON.stringify({fixtures:cases.length,baselineCorrect,baselinePrimaryCorrect,baselineCapabilitiesCorrect,providerFixtures,providerCorrect,providerPrimaryCorrect,modelAssisted:assisted,assistedCorrect,assistedPrimaryCorrect,assistedCapabilitiesCorrect,attempted,providerRequested:useProvider}));
if(baselineCorrect!==cases.length||baselinePrimaryCorrect!==cases.length||baselineCapabilitiesCorrect!==cases.length)process.exitCode=1;
if(useProvider&&(assisted!==providerFixtures||assistedCorrect!==providerFixtures||assistedPrimaryCorrect!==providerFixtures||assistedCapabilitiesCorrect!==providerFixtures))process.exitCode=2;
