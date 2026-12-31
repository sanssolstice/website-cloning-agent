// Independent simulated ride planner. No source locations, private accounts,
// navigation/map API, payment or real dispatch. Only fixed demo IDs persist.
export function rideWorkspace(spec){
 const make=(tag,text="",cls="")=>{const n=document.createElement(tag);n.textContent=text;if(cls)n.className=cls;return n;};
 const button=(label,fn,cls="")=>{const n=make("button",label,cls);n.type="button";n.onclick=fn;return n;};
 const places=[{id:"north",name:"North Station",x:1,y:1},{id:"cedar",name:"Cedar Library",x:4,y:3},{id:"west",name:"West Market",x:1,y:5},{id:"river",name:"Riverside Park",x:6,y:5}];
 const vehicles=[{id:"car",name:"Car",base:45,rate:17},{id:"bike",name:"Bike",base:20,rate:8},{id:"auto",name:"Auto",base:30,rate:12}];
 const place=id=>places.find(p=>p.id===id),vehicle=id=>vehicles.find(v=>v.id===id);
 const initial=()=>({from:null,to:null,vehicle:null,stage:"route"});
 const key="recon-ride-v1:"+spec.source;
 let state=initial();
 function valid(s){
  if(!s||typeof s!=="object"||Object.keys(s).length!==4||!["route","quotes","confirm","searching","matched","moving","completed"].includes(s.stage)||!(s.from===null||place(s.from))||!(s.to===null||place(s.to))||!(s.vehicle===null||vehicle(s.vehicle)))return false;
  if(s.stage==="route")return s.vehicle===null;
  if(!s.from||!s.to||s.from===s.to)return false;
  if(s.stage==="quotes")return s.vehicle===null;
  return Boolean(vehicle(s.vehicle));
 }
 try{const stored=JSON.parse(localStorage.getItem(key)||"null");if(valid(stored))state=stored;}catch{}
 function persist(){try{localStorage.setItem(key,JSON.stringify(state));}catch{}}
 const root=document.querySelector("#app"),main=make("main"),section=make("section"),panel=make("div","","ride-panel"),map=make("div","","ride-map");
 root.className="focused-ride";section.dataset.workflow="ride";section.setAttribute("aria-label","Simulated ride planner");section.className="ride-workspace";
 for(const [name,b] of Object.entries(spec.rideGeometry||{})){if(!b)continue;section.style.setProperty("--ride-"+name+"-width",b.width+"px");section.style.setProperty("--ride-"+name+"-gutter",Math.min(b.left,160)+"px");section.style.setProperty("--ride-"+name+"-top",b.top+"px");if(b.background){panel.style.setProperty("--ride-bg",b.background);panel.style.setProperty("--ride-fg",b.text);}}
 const distance=()=>{const a=place(state.from),b=place(state.to);return a&&b?Math.abs(a.x-b.x)+Math.abs(a.y-b.y):0;};
 const fare=v=>v.base+v.rate*distance();
 function setStage(stage){state.stage=stage;persist();draw();}
 function reset(){state=initial();persist();draw();}
 function back(){state.vehicle=null;setStage("quotes");}
 function drawMap(){map.replaceChildren(make("p","Local schematic map · no geolocation"));if(state.from&&state.to&&state.from!==state.to)map.append(make("strong",place(state.from).name+" → "+place(state.to).name),make("p",distance()+" simulated km"));}
 function draw(){
  panel.replaceChildren();const header=make("header");header.append(make("h1","Find a trip"),make("p","Local simulation only. No real booking, driver, location or payment."));panel.append(header);
  const status=make("p","");status.setAttribute("role","status");
  if(state.stage==="route"){
   const fields=make("div","","ride-fields");
   const search=button("Search",()=>{if(state.from&&state.to&&state.from!==state.to){state.vehicle=null;setStage("quotes");}},"primary");
   const ready=()=>{search.disabled=!state.from||!state.to||state.from===state.to;status.textContent=state.from&&state.from===state.to?"Choose two different demo places.":"";drawMap();};
   function field(k,label){
    const box=make("div","","ride-field"),l=make("label",label),input=make("input"),list=make("div","","ride-suggestions");input.type="search";input.maxLength=80;input.autocomplete="off";input.placeholder=label;input.id="ride-"+k;l.htmlFor=input.id;input.value=place(state[k])?.name||"";
    function suggestions(){list.replaceChildren();const q=input.value.trim().toLowerCase();if(!q)return;for(const p of places.filter(p=>p.name.toLowerCase().includes(q))){list.append(button(p.name,()=>{state[k]=p.id;input.value=p.name;list.replaceChildren();persist();ready();}));}}
    input.oninput=()=>{state[k]=null;persist();suggestions();ready();};input.onfocus=()=>{if(!state[k])suggestions();};
    box.append(l,input,list);return box;
   }
   fields.append(field("from","Pickup location"),field("to","Drop-off location"));panel.append(fields,search,status);ready();
  }else{
   panel.append(make("p",place(state.from).name+" → "+place(state.to).name),make("p",distance()+" simulated km"));
   if(state.stage==="quotes"){
    panel.append(make("h2","Choose a vehicle"));const list=make("div","","ride-vehicles");
    for(const v of vehicles)list.append(button(v.name+" · ₹"+fare(v)+" demo fare",()=>{state.vehicle=v.id;setStage("confirm");}));
    panel.append(list,button("Edit locations",()=>{state.vehicle=null;setStage("route");}));
   }else{
    const v=vehicle(state.vehicle);panel.append(make("h2",v.name),make("p","Estimated demo fare: ₹"+fare(v)));
    if(state.stage==="confirm")panel.append(button("Confirm simulated ride",()=>setStage("searching"),"primary"),button("Change vehicle",back));
    if(state.stage==="searching")panel.append(make("h2","Looking for a simulated driver"),button("Simulate driver match",()=>setStage("matched"),"primary"));
    if(state.stage==="matched")panel.append(make("h2","Simulated driver matched"),button("Simulate trip start",()=>setStage("moving"),"primary"));
    if(state.stage==="moving")panel.append(make("h2","Simulated trip in progress"),button("Simulate trip completion",()=>setStage("completed"),"primary"));
    if(state.stage==="completed")panel.append(make("h2","Simulated trip completed"),button("Plan another trip",reset,"primary"));
    else if(state.stage!=="confirm")panel.append(button("Cancel simulated ride",reset));
   }
   drawMap();
  }
 }
 section.append(panel,map);main.append(section);root.replaceChildren(main);draw();
}
