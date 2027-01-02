import {socialWorkspace,socialCss} from "./social-feed.mjs";
import {catalogWorkspace,catalogCss} from "./catalog.mjs";
import {rideWorkspace} from "./ride-planner.mjs";
import {localAudioWorkspace} from "./local-audio.mjs";
import { blockEditorWorkspace } from "./block-editor.mjs";
import { chatWorkspace } from "./chat-workspace.mjs";
/** Safe standalone renderer; model output and source web content are inert data. */
import { inferSpec } from "./spec.mjs";
import { editableProjectFiles } from "./project-export.mjs";
import { exportLicense } from "./export-license.mjs";
import { videoSamples } from "./video-samples.mjs";
import { calculateArithmetic } from "./arithmetic.mjs";
import { documentWorkspace } from "./documents.mjs";
function app(calculate,videoSamples,documentWorkspace,chatWorkspace,blockEditorWorkspace,localAudioWorkspace,rideWorkspace,catalogWorkspace,socialWorkspace) {
  const spec = globalThis.RECON_SPEC ?? JSON.parse(document.querySelector("#spec").textContent);
  if(spec.extensions?.social){socialWorkspace(spec);return;}
  if(spec.extensions?.catalog){catalogWorkspace(spec);return;}
  if(spec.extensions?.ride){rideWorkspace(spec);return;}
  if(spec.extensions?.localAudio){localAudioWorkspace(spec);return;}
  const seeds = {
    music: [["Late night","Studio demo",220],["First light","Studio demo",293.66],["Quiet orbit","Studio demo",329.63],["Blue hour","Studio demo",261.63]],
    commerce: spec.content.records?.length?spec.content.records.map(r=>[r.label,r.group||"Observed catalog",r.demoPrice]):spec.landing?[]:[["Everyday bag","Accessories",24],["Studio lamp","Home",39],["Desk notebook","Stationery",12]],
    analytics: [["Visits","Synthetic traffic",120],["Active sessions","Synthetic engagement",78],["Completed actions","Synthetic activity",34],["Returning visitors","Synthetic retention",26]],
    workspace: spec.extensions?.taskList||spec.extensions?.kanban?[]:[["Plan first milestone","To do"],["Review design","In progress"],["Explore requirements","Done"]],
    content: spec.content.records?.length?spec.content.records.map(r=>[r.label,r.group||"Captured heading"]):spec.content.headings.map(heading => [heading,spec.content.metadataOnly?"Synthetic metadata-based example":"Captured heading"])
  };
  const initial = {items:seeds[spec.profile].map(([title,detail,value],index)=>({id:spec.content.records?.length?JSON.stringify([title,detail]):index+1,title,detail,value})), saved:[], playlists:[],cart:{},orders:0};
  const key = "reconstruction:"+(spec.extensions?.kanban?"v5:kanban:":spec.extensions?.taskList?"v4:task-list:":spec.content.records?.length?"v3:":"v2:")+spec.profile+":"+spec.source;
  let state = initial, query="", view="all", selected=0, filter="All",sortMode="default",range="7",group="",pageIndex=0,detailId=null,statusFilter="all",activeTab=0,calcExpression="",calcError="",calcFinished=false,draggedTask=null,routeQuery="",routeSavedOnly=false;
  try {const saved=JSON.parse(localStorage.getItem(key));if(saved && Array.isArray(saved.items) && Array.isArray(saved.saved) && Array.isArray(saved.playlists) && saved.cart){state=saved;if(spec.content.records?.length){state.items=initial.items;state.saved=state.saved.filter(id=>state.items.some(item=>item.id===id));if(spec.profile==="commerce")state.cart=Object.fromEntries(state.items.filter(item=>Number.isInteger(state.cart[item.id])&&state.cart[item.id]>0).map(item=>[item.id,Math.min(99,state.cart[item.id])]));}}}catch{}
  const boardFields=item=>({description:typeof item.description==="string"?item.description.slice(0,1000):"",priority:["low","medium","high"].includes(item.priority)?item.priority:"medium",labels:Array.isArray(item.labels)?item.labels.filter(x=>typeof x==="string").slice(0,10).map(x=>x.slice(0,40)):[]});
  if(spec.extensions?.kanban)state.items=state.items.map(item=>({...item,...boardFields(item)}));
  const checklist=spec.extensions?.checklist||[];
  state.completedChecklist=Array.isArray(state.completedChecklist)?state.completedChecklist.filter(x=>checklist.includes(x)):[];
  const routeKey=(route,record)=>JSON.stringify([route.path||route.label,record.label,record.group]);
  const validRouteKeys=new Set((spec.routes||[]).flatMap(route=>(route.records||[]).map(record=>routeKey(route,record))));
  state.routeSaved=Array.isArray(state.routeSaved)?state.routeSaved.filter(id=>validRouteKeys.has(id)):[];
  const persist=()=>{try{localStorage.setItem(key,JSON.stringify(state));}catch{}};
  const root=document.querySelector("#app"),notice=document.querySelector("#notice");
  const e=(tag,text="",cls="")=>{let n=document.createElement(tag);n.textContent=text;n.className=cls;return n};
  const button=(text,fn,cls="")=>{let b=e("button",text,cls);b.type="button";b.onclick=fn;return b};
  const input=(label,value,fn)=>{let n=e("input");n.setAttribute("aria-label",label);n.placeholder=label;n.value=value;n.oninput=()=>fn(n.value);return n};
  const pick=id=>state.items.find(item=>item.id===id);
  const message=text=>notice.textContent=text;
  function save(id){state.saved=state.saved.includes(id)?state.saved.filter(x=>x!==id):[...state.saved,id];persist();render();}
  function addToCart(id){const quantity=state.cart[id]||0;if(quantity>=99){message("Maximum demo quantity is 99.");return;}state.cart[id]=quantity+1;persist();render();}
  const audio=e("audio");audio.controls=true;audio.volume=.3;audio.preload="metadata";
  let audioUrl="",queueIds=[],shuffle=false;
  function wav(freq) {
    const rate=16000, length=rate*12, b=new ArrayBuffer(44+length*2),d=new DataView(b);
    const str=(o,s)=>{for(let i=0;i<s.length;i++)d.setUint8(o+i,s.charCodeAt(i));};
    str(0,"RIFF");d.setUint32(4,b.byteLength-8,true);str(8,"WAVE");str(12,"fmt ");d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,1,true);d.setUint32(24,rate,true);d.setUint32(28,rate*2,true);d.setUint16(32,2,true);d.setUint16(34,16,true);str(36,"data");d.setUint32(40,length*2,true);
    for(let i=0;i<length;i++){const t=i/rate,env=Math.min(1,t*5,(12-t)*3);d.setInt16(44+i*2,Math.round(2600*env*(Math.sin(t*freq*2*Math.PI))),true);}
    return URL.createObjectURL(new Blob([b],{type:"audio/wav"}));
  }
  async function play(id,queue=null){if(Array.isArray(queue))queueIds=queue.filter(x=>!!pick(x));const item=pick(id);if(!item?.value)return;selected=id;if(audioUrl)URL.revokeObjectURL(audioUrl);audioUrl=wav(item.value);audio.src=audioUrl;render();try{await audio.play();}catch{message("Playback blocked. Press play in the audio controls.");}updatePlayer();}
  function next(delta=1){const ids=queueIds.length?queueIds.filter(id=>!!pick(id)):state.items.map(x=>x.id);if(!ids.length)return;const i=ids.indexOf(selected);if(shuffle&&ids.length>1&&delta===1){const others=ids.filter(x=>x!==selected);play(others[Math.floor(Math.random()*others.length)]);return;}play(ids[(i+delta+ids.length)%ids.length]);}
  function updatePlayer(){const p=document.querySelector("#playing");if(p)p.textContent=pick(selected)?.title||"Choose a track";const t=document.querySelector("#toggle");if(t)t.textContent=audio.paused?"Play":"Pause";}
  audio.onended=()=>next();audio.onplay=updatePlayer;audio.onpause=updatePlayer;
  let activeVideo=null,clipUrl="",videoIndex=0;
  function render(){
    if(activeVideo){activeVideo.pause();activeVideo=null;}
    if(clipUrl){URL.revokeObjectURL(clipUrl);clipUrl="";}
    const hasCollection=spec.workflowOrder.includes("collection");
    root.replaceChildren();root.className=spec.extensions?.nativeSelect?"utility-only focused-select":spec.extensions?.nativeRange?"utility-only focused-range":spec.extensions?.focusedDisclosure?"utility-only focused-disclosure":spec.extensions?.focusedTabs?"utility-only focused-tabs":spec.extensions?.blockEditor?"utility-only focused-block-editor":spec.extensions?.chat?"utility-only focused-chat":spec.focusedVideo?'utility-only focused-video':spec.landing?"source-first":hasCollection?(spec.visual.navMode==="top"?"topnav":""):"utility-only";const side=e("aside"), main=e("main"),list=e("section","",spec.layout==="list"?"grid list":"grid");
    side.append(e("p","RECON / LAB","eyebrow"),e("h2",({music:"Soundroom",commerce:"Market Studio",workspace:"Workroom",analytics:"Metrics Studio",content:hasCollection?"Reading Room":spec.extensions?.documents||spec.extensions?.blockEditor?"Documents":spec.extensions?.calculator?"Calculator":"Data Table"})[spec.profile]));
    const menu=hasCollection?[["all",spec.profile==="music"?"Explore":"Browse"],["saved","Saved"]]:[];
    if(spec.profile==="commerce")menu.push(["cart","Cart ("+Object.values(state.cart).reduce((a,b)=>a+b,0)+")"]);
    if(spec.profile==="music")menu.push(...state.playlists.map((p,i)=>["playlist:"+i,p.name]));
    for(const [id,label] of menu)side.append(button(label,()=>{view=id;query="";group="";filter="All";pageIndex=0;detailId=null;render();},view===id?"active":""));
    if(spec.routes?.length){
      side.append(e("p","Observed public pages","eyebrow"));
      for(const route of spec.routes){const b=button(route.label,()=>{view=route.id;query="";routeQuery="";routeSavedOnly=false;render();},view===route.id?"active":"");b.dataset.route=route.id;side.append(b);}
    }
    const localRoute=spec.routes?.find(route=>route.id===view);
    if(localRoute){
      const hasRecords=!!localRoute.records?.length;
      const header=e("header");header.append(e("p",hasRecords?"OBSERVED PAGE · LOCAL COLLECTION":"OBSERVED PAGE · LOCAL OUTLINE","eyebrow"),e("h1",localRoute.title),e("p",hasRecords?"Captured record labels only. Search and saving work locally; original content and source actions are not imported.":"Captured headings only. No live services or source actions."));
      main.append(header);
      if(hasRecords){
        const records=e("section","","grid list route-records");records.setAttribute("aria-label","Observed page records");
        const count=e("p");count.setAttribute("aria-live","polite");
        const filters=e("div","","filters");
        const savedFilter=button("Saved route items",()=>{routeSavedOnly=!routeSavedOnly;drawRoute();});
        const searchRoute=input("Search this page",routeQuery,x=>{routeQuery=x;drawRoute();});
        const drawRoute=()=>{
          const filtered=localRoute.records.filter(record=>(record.label+" "+record.group).toLowerCase().includes(routeQuery.toLowerCase())&&(!routeSavedOnly||state.routeSaved.includes(routeKey(localRoute,record))));
          savedFilter.setAttribute("aria-pressed",String(routeSavedOnly));count.textContent=filtered.length+" of "+localRoute.records.length+" observed labels";
          records.replaceChildren();for(const record of filtered){
            const key=routeKey(localRoute,record),saved=state.routeSaved.includes(key),card=e("article","","card"),saveButton=button(saved?"Remove saved label":"Save label",()=>{state.routeSaved=saved?state.routeSaved.filter(id=>id!==key):[...state.routeSaved,key];persist();drawRoute();});
            saveButton.setAttribute("aria-label",(saved?"Remove saved label: ":"Save label: ")+record.label);
            card.append(e("h3",record.label),e("p",record.group||"Observed label"),saveButton);records.append(card);
          }
          if(!filtered.length)records.append(e("p","No matching observed labels."));
        };
        filters.append(searchRoute,savedFilter);main.append(filters,count,records);drawRoute();
      }else{
        for(const heading of localRoute.headings)main.append(e("h2",heading));
        if(!localRoute.headings.length)main.append(e("p","No headings were visible during static observation."));
      }
      main.append(button("Return to prototype",()=>{view="all";query="";render();},"primary"));
      root.append(side,main);return;
    }
    if(spec.profile==="music"){
      let name="";const form=e("form"),submit=e("button","Create playlist","primary");submit.type="submit";
      form.append(input("New playlist","",x=>name=x),submit);form.onsubmit=ev=>{ev.preventDefault();if(!name.trim())return;if(state.playlists.some(p=>p.name.toLowerCase()===name.trim().toLowerCase())){message("A playlist with that name exists.");return;}state.playlists.push({name:name.trim().slice(0,80),ids:[]});persist();render();};side.append(form);
    }
    const header=e("header");header.append(e("p","FUNCTIONAL RECONSTRUCTION · LOCAL DEMO","eyebrow"),e("h1",view==="saved"?"Saved":view==="cart"?"Your cart":view.startsWith("playlist:")?state.playlists[Number(view.split(":")[1])].name:({music:"Your listening space",commerce:"Explore the catalog",workspace:"Your task board",analytics:"Your analytics overview",content:hasCollection?"Explore the reference":spec.extensions?.documents||spec.extensions?.blockEditor?"Document editor":spec.extensions?.calculator?"Local calculator":"Local data table"})[spec.profile]),e("p",spec.profile==="content"?spec.content.description:"Independent prototype with sample data. No connection to source accounts."));
    if(spec.profile==="commerce"&&spec.content.records?.length)header.append(e("p","Observed public product labels only. All prices are synthetic demo prices, not source prices, stock or checkout."));
    if(spec.interfaceLimits?.length)header.append(e("p","Source behavior not reconstructed: "+spec.interfaceLimits.map(x=>x.label+" ("+x.count+")").join(" · ")));
    if(spec.focusedVideo){
      const d=spec.videoGeometry.desktop,m=spec.videoGeometry.mobile;
      main.style.setProperty('--video-width',d.width+'px');
      main.style.setProperty('--video-gutter',Math.min(60,Math.max(0,m.left))+'px');
      // Top spacing is bounded, not arbitrary source CSS. Header remains in
      // normal document flow, and the local-media disclosure stays visible.
      header.replaceChildren(e("h1","Video player"));
      const headingHeight=spec.visual.headingSize*1.25;
      main.style.setProperty('--video-heading-gap',Math.max(0,Math.min(90,d.top-16-headingHeight))+'px');
    }
    const search=input("Search",query,x=>{query=x;pageIndex=0;detailId=null;draw();});
    search.dataset.workflow="collection";
    const modules=new Map();
    main.append(header,search);
    if(spec.extensions?.grouped){
      const select=e("select");select.setAttribute("aria-label","Collection section");
      for(const label of ["",...new Set(state.items.map(x=>x.detail))]){const o=e("option",label||"All sections");o.value=label;select.append(o);}
      select.value=group;select.onchange=()=>{group=select.value;pageIndex=0;detailId=null;draw();};main.append(select);
    }
    if(spec.profile==="music"&&view.startsWith("playlist:")){
      const i=Number(view.split(":")[1]),playlist=state.playlists[i];let name=playlist.name;
      const form=e("form"),submit=e("button","Rename playlist","primary");submit.type="submit";
      form.append(input("Playlist name",name,x=>name=x),submit);form.onsubmit=ev=>{ev.preventDefault();const n=name.trim().slice(0,80);if(!n||state.playlists.some((p,j)=>j!==i&&p.name.toLowerCase()===n.toLowerCase())){message("Choose a unique playlist name.");return;}playlist.name=n;persist();render();};main.append(form);
      main.append(button("Delete playlist",()=>{if(confirm("Delete this local playlist?")){state.playlists.splice(i,1);view="all";persist();render();}}));
    }
    if(spec.profile==="analytics"){
      const controls=e("div","","filters"), select=e("select");select.setAttribute("aria-label","Metric time range");
      for(const [id,label] of [["7","Last 7 days"],["30","Last 30 days"]]){const opt=e("option",label);opt.value=id;select.append(opt);}
      select.value=range;select.onchange=()=>{range=select.value;draw();};controls.append(select,e("p","Synthetic sample measurements only; no source analytics account."));
      main.append(controls);
    }
    if(spec.extensions?.sortable){
      const select=e("select");select.setAttribute("aria-label","Sort items");
      for(const [id,label] of [["default","Default order"],["asc","Title A–Z"],["desc","Title Z–A"]]){const option=e("option",label);option.value=id;select.append(option);}
      select.value=sortMode;select.onchange=()=>{sortMode=select.value;pageIndex=0;detailId=null;draw();};main.append(select);
    }
    if(spec.profile==="commerce"&&view==="all"){const c=e("div","","filters");for(const cat of ["All",...new Set(state.items.map(x=>x.detail))])c.append(button(cat,()=>{filter=cat;pageIndex=0;detailId=null;render()},filter===cat?"active":""));main.append(c);}
    if(spec.profile==="workspace"&&spec.extensions?.taskList){
      main.append(e("p","Start with your own tasks. No original task data or accounts were imported."));
      const filters=e("div","","filters");filters.setAttribute("aria-label","Task filters");
      for(const [id,label] of [["all","All tasks"],["active","Active tasks"],["completed","Completed tasks"]])filters.append(button(label,()=>{statusFilter=id;render();},statusFilter===id?"active":""));
      const count=e("p",state.items.filter(x=>x.detail!=="Done").length+" active · "+state.items.filter(x=>x.detail==="Done").length+" completed");count.setAttribute("aria-label","Task progress");
      filters.append(button("Mark all complete",()=>{for(const item of state.items)item.detail="Done";persist();render();}),button("Clear completed",()=>{state.items=state.items.filter(x=>x.detail!=="Done");state.saved=state.saved.filter(id=>state.items.some(x=>x.id===id));persist();render();}));
      main.append(filters,count);
    }
    let taskLane=null,taskTitle=null;
    if(spec.profile==="workspace"){
      const form=e("form","","task-entry"),submit=e("button","Add task","primary");submit.type="submit";
      taskTitle=input("New task","",()=>{});taskTitle.maxLength=160;form.append(taskTitle);
      const selectField=(label,options,initial)=>{const select=e("select");select.setAttribute("aria-label",label);for(const value of options){const option=e("option",value);option.value=value;select.append(option);}select.value=initial;return select;};
      let description,priority,tags;
      if(spec.extensions?.kanban){
        taskLane=selectField("Choose task lane",["To do","In progress","Done"],"To do");
        description=input("Task description","",()=>{});description.maxLength=1000;
        priority=selectField("Task priority",["low","medium","high"],"medium");
        tags=input("Task labels (comma separated)","",()=>{});tags.maxLength=410;
        form.append(taskLane);
        if(spec.boardGeometry?.desktop&&spec.visual.navMode==="top"){
          const fields=e("details","","task-fields");fields.append(e("summary","Card fields"),description,priority,tags);form.append(fields);
        }else form.append(description,priority,tags);
      }
      form.append(submit);form.onsubmit=ev=>{ev.preventDefault();if(taskTitle.value.trim()){const item={id:state.items.reduce((id,item)=>Math.max(id,Number(item.id)||0),Date.now())+1,title:taskTitle.value.trim().slice(0,160),detail:taskLane?.value||"To do"};if(spec.extensions?.kanban)Object.assign(item,boardFields({description:description.value,priority:priority.value,labels:tags.value.split(",").map(x=>x.trim()).filter(Boolean)}));state.items.push(item);persist();render();}};main.append(form);
    }
    if(spec.extensions?.kanban){
      list.className="grid kanban-grid";list.setAttribute("aria-label","Local Kanban board");
      const desktop=spec.boardGeometry?.desktop,mobile=spec.boardGeometry?.mobile;
      if(desktop?.mode==="row"||desktop?.mode==="scroll"){
        root.classList.add("measured-board");main.style.setProperty("--board-padding",desktop.left+"px");list.classList.add("measured-lanes");list.style.setProperty("--lane-width",desktop.width+"px");list.style.setProperty("--lane-gap",desktop.gap+"px");list.style.setProperty("--lane-left",desktop.left+"px");
      }
      if((desktop?.mode==="row"||desktop?.mode==="scroll")&&(mobile?.mode==="scroll"||mobile?.mode==="row")){list.classList.add("scroll-mobile");list.style.setProperty("--mobile-lane-width",mobile.width+"px");list.style.setProperty("--mobile-lane-gap",mobile.gap+"px");list.style.setProperty("--mobile-lane-left",mobile.left+"px");}
      if(spec.boardGeometry?.desktop&&spec.visual.navMode==="top"){
        const help=e("details","","board-help");help.append(e("summary","About this local board"),e("p","No source tasks or accounts were imported. Drag cards, change status, edit details and search locally."));main.append(help);
      }else main.append(e("p","Start with your own tasks. Drag cards between columns or change their status using the card control. No source tasks or accounts were imported."));
    }
    main.append(list);const pager=e("nav","","filters");pager.setAttribute("aria-label","Collection pages");if(spec.extensions?.paginated)main.append(pager);
    if(spec.extensions?.blockEditor){const section=blockEditorWorkspace({e,button,key,geometry:spec.blockEditorGeometry});section.dataset.workflow="block-editor";modules.set("block-editor",section);main.append(section);}
    if(spec.extensions?.chat){const section=chatWorkspace({e,button,key,geometry:spec.chatGeometry});section.dataset.workflow="chat";modules.set("chat",section);main.append(section);}
    if(spec.extensions?.documents){const section=documentWorkspace({e,button,key});section.dataset.workflow="documents";modules.set("documents",section);main.append(section);}
    if(spec.extensions?.videoPlayer){
      const section=e("section","","help local-video");
      section.setAttribute("aria-label","Local video player");
      if(!spec.focusedVideo)section.append(e("h2","Local video player"),e("p","Silent original test patterns. Source videos, captions, accounts and streaming services are not imported."));
      const titles=["Color motion study","Hue-shift study"];
      state.savedClips=Array.isArray(state.savedClips)?state.savedClips.filter(i=>i===0||i===1):[];
      const player=e("video");activeVideo=player;player.controls=!spec.focusedVideo;player.playsInline=true;player.preload="metadata";
      player.setAttribute("aria-label","Original silent sample video");
      const now=e("p");now.setAttribute("aria-label","Playing sample");
      const controls=e("div","","filters"),speed=e("select");speed.setAttribute("aria-label","Playback speed");
      for(const value of [.25,.5,.75,1,1.25,1.5,1.75,2,4]){const opt=e("option",value+"×");opt.value=String(value);speed.append(opt);}speed.value="1";
      speed.onchange=()=>{player.playbackRate=Number(speed.value);};
      const track=player.addTextTrack("captions","Original pattern description","en");
      track.addCue(new VTTCue(0,2,"[Silent moving color pattern]"));track.addCue(new VTTCue(2,5,"[Pattern changes over time]"));track.mode="hidden";
      let captions=false;
      const captionButton=button("Captions",()=>{captions=!captions;track.mode=captions?"showing":"hidden";captionButton.setAttribute("aria-pressed",String(captions));});
      captionButton.setAttribute("aria-pressed","false");
      const selectClip=(index,autoplay=false)=>{
        videoIndex=(index+titles.length)%titles.length;player.pause();
        if(clipUrl)URL.revokeObjectURL(clipUrl);
        const bytes=Uint8Array.from(atob(videoSamples[videoIndex]),x=>x.charCodeAt(0));
        clipUrl=URL.createObjectURL(new Blob([bytes],{type:"video/webm"}));
        player.src=clipUrl;player.playbackRate=Number(speed.value);now.textContent=titles[videoIndex];
        if(autoplay)player.play().catch(()=>message("Use the video controls to start playback."));
      };
      const play=()=>player.play().catch(()=>message("Use the video controls to start playback."));
      const seek=()=>{if(Number.isFinite(player.duration))player.currentTime=player.duration/2;};
      controls.append(button("Play clip",play,"primary"),button("Pause clip",()=>player.pause()),button("Seek to middle",seek),button("Next clip",()=>selectClip(videoIndex+1,true)),captionButton,speed);
      const timeline=e("input");timeline.type="range";timeline.min="0";timeline.max="100";timeline.step="0.1";timeline.value="0";timeline.setAttribute("aria-label","Seek");
      const time=e("output","0:00 / 0:00");time.setAttribute("aria-label","Playback time");
      const stamp=v=>Number.isFinite(v)?Math.floor(v/60)+":"+String(Math.floor(v%60)).padStart(2,"0"):"0:00";
      const updateTime=()=>{const duration=player.duration;if(Number.isFinite(duration)&&duration>0){timeline.value=String(player.currentTime/duration*100);timeline.setAttribute("aria-valuetext",stamp(player.currentTime)+" of "+stamp(duration));}time.textContent=stamp(player.currentTime)+" / "+stamp(duration);};
      timeline.oninput=()=>{if(Number.isFinite(player.duration)&&player.duration>0)player.currentTime=Number(timeline.value)/100*player.duration;};
      player.addEventListener("timeupdate",updateTime);player.addEventListener("loadedmetadata",updateTime);
      const volume=e("input");volume.type="range";volume.min="0";volume.max="1";volume.step="0.05";volume.value="1";volume.setAttribute("aria-label","Volume");volume.oninput=()=>{player.volume=Number(volume.value);if(player.volume>0)player.muted=false;};
      const mute=button("Mute",()=>{player.muted=!player.muted;});mute.setAttribute("aria-pressed","false");
      player.addEventListener("volumechange",()=>{volume.value=String(player.volume);mute.textContent=player.muted?"Unmute":"Mute";mute.setAttribute("aria-pressed",String(player.muted));});
      const loop=button("Loop clip",()=>{player.loop=!player.loop;loop.setAttribute("aria-pressed",String(player.loop));});loop.setAttribute("aria-pressed","false");
      const fullscreen=button("Fullscreen",async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else if(frame.requestFullscreen)await frame.requestFullscreen();else message("Fullscreen is unavailable in this browser.");}catch{message("Fullscreen is unavailable in this preview.");}});
      const frame=e("div","","video-frame");frame.append(player);
      const navigation=e("div","","video-transport");navigation.append(timeline,time,controls,mute,volume,loop,fullscreen);
      if(spec.focusedVideo)frame.append(navigation);

      player.onended=()=>selectClip(videoIndex+1,true);
      const clips=e("div","","filters"),savedOnly=button("Saved clips",()=>{onlySaved=!onlySaved;drawClips();});let onlySaved=false,q="";
      const searchClip=input("Search clips","",v=>{q=v;drawClips();});
      function drawClips(){
        clips.replaceChildren();savedOnly.setAttribute("aria-pressed",String(onlySaved));
        for(const [index,title] of titles.entries()){
          if(!title.toLowerCase().includes(q.toLowerCase())||(onlySaved&&!state.savedClips.includes(index)))continue;
          const card=e("div","","card"),saved=state.savedClips.includes(index);
          const watch=button(saved?"Remove saved clip":"Save clip",()=>{state.savedClips=saved?state.savedClips.filter(i=>i!==index):[...state.savedClips,index];persist();drawClips();});
          watch.setAttribute("aria-label",(saved?"Remove saved clip: ":"Save clip: ")+title);
          const choose=button("Watch "+title,()=>selectClip(index,true));
          card.append(e("h3",title),choose,watch);clips.append(card);
        }
      }
      if(spec.focusedVideo)section.append(frame,e("p","Independent playable sample; silent original test patterns only. Source video, captions and streaming services are not imported."),now,searchClip,savedOnly,clips);else{section.append(now,frame,navigation,searchClip,savedOnly,clips);}
      selectClip(videoIndex);drawClips();section.dataset.workflow="video";modules.set("video",section);main.append(section);
    }
    if(spec.extensions?.calculator){
      const section=e("section","","help calculator");section.setAttribute("aria-label","Basic calculator");
      section.append(e("h2","Basic arithmetic"),e("p","Independent calculator: +, −, × and ÷ with standard precedence. No source formulas or code."));
      const display=e("output");display.setAttribute("aria-label","Calculator display");display.setAttribute("aria-live","polite");
      const refresh=()=>display.textContent=calcError||calcExpression.replace(/\*/g,"×").replace(/\//g,"÷")||"0";
      const press=key=>{
        if(key==="clear"){calcExpression="";calcError="";calcFinished=false;}
        else if(key==="delete"){calcError="";calcExpression=calcExpression.slice(0,-1);calcFinished=false;}
        else if(key==="="){const result=calculate(calcExpression);if(result.ok){calcExpression=result.value;calcError="";calcFinished=true;}else{calcError=result.error;calcFinished=true;}}
        else{
          const numeric=/^[0-9.]$/.test(key);
          if(calcError||calcFinished&&numeric){calcExpression="";calcError="";}
          calcFinished=false;
          if(calcExpression.length<100)calcExpression+=key;
        }
        refresh();
      };
      const keys=e("div","","calc-keys");
      for(const [label,key] of [["Clear","clear"],["Delete","delete"],["7","7"],["8","8"],["9","9"],["Divide","/"],["4","4"],["5","5"],["6","6"],["Multiply","*"],["1","1"],["2","2"],["3","3"],["Subtract","-"],["0","0"],["Decimal","."],["Equals","="],["Add","+"]]){
        const glyph={Divide:"÷",Multiply:"×",Subtract:"−",Add:"+",Decimal:".",Equals:"="}[label]||label;
        const b=button(glyph,()=>press(key),key==="="?"primary":"");b.setAttribute("aria-label",label);keys.append(b);
      }
      section.onkeydown=ev=>{const key=ev.key==="Enter"?"=":ev.key==="Backspace"?"delete":ev.key==="Escape"||ev.key==="Delete"?"clear":ev.key;if(/^[0-9.+*/=\-]$/.test(key)||["clear","delete"].includes(key)){ev.preventDefault();press(key);}};
      section.tabIndex=0;section.append(display,keys);refresh();section.dataset.workflow="calculator";modules.set("calculator",section);main.append(section);
    }
    if(spec.extensions?.tableColumns?.length){
      const columns=spec.extensions.tableColumns,section=e("section","","help data-table");
      section.setAttribute("aria-label","Local data table");
      section.append(e("h2","Sortable data table"),e("p","Observed column labels only. Every row is synthetic local example data; no source records were imported."));
      const wrap=e("div","","table-scroll");wrap.tabIndex=0;wrap.setAttribute("role","region");wrap.setAttribute("aria-label","Scrollable table");
      const table=e("table"),caption=e("caption","Synthetic example rows"),head=e("thead"),headerRow=e("tr"),body=e("tbody");
      const sample=[4,1,6,2,5,3].map(n=>columns.map((c,i)=>/\b(number|count|score|quantity|total|amount|price|age)\b/i.test(c.label)?n*11+i:"Sample "+String.fromCharCode(64+n)+String(i+1)));
      let sort=-1,ascending=true,needle="";
      const status=e("p");status.setAttribute("aria-live","polite");
      const heads=[];
      const redraw=()=>{
        const rows=sample.filter(r=>r.some(v=>String(v).toLowerCase().includes(needle.toLowerCase().trim())));
        if(sort>=0)rows.sort((a,b)=>(ascending?1:-1)*(typeof a[sort]==="number"?a[sort]-b[sort]:String(a[sort]).localeCompare(String(b[sort]))));
        body.replaceChildren();for(const row of rows){const tr=e("tr");for(const value of row)tr.append(e("td",String(value)));body.append(tr);}
        status.textContent=rows.length+" of "+sample.length+" example rows";
        heads.forEach((th,i)=>{th.removeAttribute("aria-sort");if(i===sort)th.setAttribute("aria-sort",ascending?"ascending":"descending");});
      };
      columns.forEach((column,i)=>{const th=e("th");th.scope="col";heads.push(th);if(column.sortable){const b=button(column.label,()=>{ascending=sort===i?!ascending:true;sort=i;redraw();});b.setAttribute("aria-label","Sort by "+column.label);th.append(b);}else th.textContent=column.label;headerRow.append(th);});
      head.append(headerRow);table.append(caption,head,body);wrap.append(table);
      section.append(input("Filter example rows","",x=>{needle=x;redraw();}),status,wrap);redraw();
      section.dataset.workflow="table";modules.set("table",section);main.append(section);
    }
    if(spec.extensions?.conversions?.length){
      // Only well-defined physical unit conversions, not source-site code.
      const section=e("section","","help");
      section.append(e("h2","Unit conversion"),e("p","Local standard-unit calculation. No live service or source formula is used."));
      const definitions={temperature:["Celsius","Fahrenheit",x=>x*9/5+32,x=>(x-32)*5/9],distance:["Kilometres","Miles",x=>x/1.609344,x=>x*1.609344],mass:["Kilograms","Pounds",x=>x/0.45359237,x=>x*0.45359237]};
      for(const kind of spec.extensions.conversions){
        const [a,b,forward,reverse]=definitions[kind];
        const card=e("section","","conversion");
        card.append(e("h3",kind[0].toUpperCase()+kind.slice(1)));
        const amount=e("input");amount.type="number";amount.step="any";amount.setAttribute("aria-label",kind+" amount");
        const direction=e("select");direction.setAttribute("aria-label",kind+" direction");
        for(const [value,label] of [["forward",a+" to "+b],["reverse",b+" to "+a]]){const opt=e("option",label);opt.value=value;direction.append(opt);}
        const result=e("output","Enter a number");result.setAttribute("aria-label",kind+" result");result.setAttribute("aria-live","polite");
        const calculate=()=>{
          if(!amount.value.trim()||!Number.isFinite(amount.valueAsNumber)){result.textContent="Enter a number";return;}
          const x=amount.valueAsNumber,y=direction.value==="forward"?forward(x):reverse(x),unit=direction.value==="forward"?b:a;
          if(!Number.isFinite(y)){result.textContent="Value out of range";return;}
          const shown=Number(y.toPrecision(12));
          result.textContent=String(shown)+" "+unit;
        };
        amount.oninput=calculate;direction.onchange=calculate;
        card.append(amount,direction,result);section.append(card);
      }
      section.dataset.workflow="conversion";modules.set("conversion",section);main.append(section);
    }
    if(checklist.length){
      const section=e("section","","help checklist");
      section.setAttribute("aria-label","Local checklist");
      section.append(e("h2","Local checklist"),e("p","Independent checklist. Source completion state is not imported; nothing is submitted."));
      const progress=e("p");progress.setAttribute("aria-live","polite");progress.setAttribute("aria-label","Checklist progress");
      const meter=e("progress");meter.max=checklist.length;meter.setAttribute("aria-label","Checklist completion");
      const update=()=>{meter.value=state.completedChecklist.length;progress.textContent=state.completedChecklist.length+" of "+checklist.length+" completed";};
      section.append(progress,meter);
      const fields=[];
      for(const title of checklist){
        const label=e("label","","checklist-row"),field=e("input");field.type="checkbox";field.checked=state.completedChecklist.includes(title);
        field.onchange=()=>{state.completedChecklist=state.completedChecklist.filter(x=>x!==title);if(field.checked)state.completedChecklist.push(title);persist();update();};
        fields.push(field);label.append(field,e("span",title));section.append(label);
      }
      section.append(button("Reset checklist",()=>{state.completedChecklist=[];for(const field of fields)field.checked=false;persist();update();}));
      update();section.dataset.workflow="checklist";modules.set("checklist",section);main.append(section);
    }
    if(spec.extensions?.tabs?.length){
      const labels=spec.extensions.tabs,section=e("section","","help"),tablist=e("div","","filters");
      section.append(e("h2","Local tab navigation"),e("p","Only public tab labels were observed. Original panel content, state and actions are not imported."));
      tablist.setAttribute("role","tablist");tablist.setAttribute("aria-label","Observed tabs");
      const disabled=new Set(spec.extensions.disabledTabIndices||[]),enabled=labels.map((_,i)=>i).filter(i=>!disabled.has(i)),vertical=spec.extensions.tabOrientation==="vertical";
      if(vertical){tablist.setAttribute("aria-orientation","vertical");section.classList.add("vertical-tabs");if(spec.extensions.tabWidth)section.style.setProperty("--tab-width",spec.extensions.tabWidth+"px");}
      const tabBody=e("div","","tab-body"),buttons=[],panels=[];
      const activate=(index,focus=false)=>{
        if(disabled.has(index))return;
        activeTab=index;
        buttons.forEach((b,i)=>{b.setAttribute("aria-selected",String(i===index));b.tabIndex=i===index?0:-1;b.classList.toggle("active",i===index);panels[i].hidden=i!==index;});
        if(focus)buttons[index].focus();
      };
      labels.forEach((label,index)=>{
        const tab=button(label,()=>activate(index));tab.id="local-tab-"+index;tab.setAttribute("role","tab");tab.setAttribute("aria-controls","local-panel-"+index);
        if(disabled.has(index)){tab.disabled=true;tab.setAttribute("aria-disabled","true");}
        tab.onkeydown=ev=>{
          if(disabled.has(index))return;
          const position=enabled.indexOf(index);
          const target=ev.key==="ArrowRight"||vertical&&ev.key==="ArrowDown"?enabled[(position+1)%enabled.length]:ev.key==="ArrowLeft"||vertical&&ev.key==="ArrowUp"?enabled[(position+enabled.length-1)%enabled.length]:ev.key==="Home"?enabled[0]:ev.key==="End"?enabled.at(-1):null;
          if(target!==null){ev.preventDefault();activate(target,true);}
        };
        const panel=e("section");panel.id="local-panel-"+index;panel.setAttribute("role","tabpanel");panel.setAttribute("aria-labelledby",tab.id);panel.tabIndex=0;
        panel.append(e("h3",label),e("p","Independent local panel. Add your own permitted content here."));
        buttons.push(tab);panels.push(panel);tablist.append(tab);
      });
      tabBody.append(tablist,...panels);section.append(tabBody);activate(enabled.includes(activeTab)?activeTab:enabled[0]);
      section.dataset.workflow="tabs";modules.set("tabs",section);main.append(section);
    }
    if(spec.extensions?.nativeSelect){
      const data=spec.extensions.nativeSelect,section=e("section","","native-select");
      section.setAttribute("aria-label","Observed native selection");section.dataset.workflow="native-select";
      const label=e("label",data.label),select=e("select"),output=e("output");
      select.id="local-select";label.htmlFor=select.id;output.htmlFor=select.id;output.setAttribute("aria-label","Local selected choice");
      select.style.setProperty("--select-width",data.width+"px");select.style.setProperty("--select-height",data.height+"px");
      for(let i=0;i<data.count;i++){const option=e("option","Choice "+(i+1));option.value="choice-"+(i+1);option.disabled=data.disabled.includes(i);select.append(option);}
      select.selectedIndex=Array.from(select.options).findIndex(o=>!o.disabled);
      const update=()=>{output.textContent=select.options[select.selectedIndex]?.textContent||"";};
      select.addEventListener("change",update);select.addEventListener("input",update);update();
      section.append(label,select,output,e("p","Independent selection with local sample choices. Source option labels, values, initial selection and integrations are not imported."));
      modules.set("native-select",section);main.append(section);
    }
    if(spec.extensions?.nativeRange){
      const range=spec.extensions.nativeRange,section=e("section","","native-range");
      section.setAttribute("aria-label","Observed native range");section.dataset.workflow="native-range";
      const label=e("label",range.label),input=e("input"),output=e("output");
      // Independent local control; step-aligned midpoint, not source value.
      input.id="local-range";input.type="range";input.min=String(range.min);input.max=String(range.max);input.step=String(range.step);input.value=String(range.min+range.step*Math.round((range.max-range.min)/range.step/2));
      label.htmlFor=input.id;output.htmlFor=input.id;output.setAttribute("aria-label","Local range value");
      input.style.setProperty("--range-width",range.width+"px");
      const update=()=>{output.textContent=input.value;};input.addEventListener("input",update);update();
      section.append(label,input,output,e("p","Independent local slider. Initial value, source actions and integrations are not imported."));
      modules.set("native-range",section);main.append(section);
    }
    if(spec.extensions?.faq){
      const faq=e("section","","help"),labels=spec.extensions.disclosures||[],region=spec.extensions.disclosureKind==="standalone"?"Observed disclosure topics":"Observed FAQ topics";faq.setAttribute("aria-label",labels.length?region:"Demo help");faq.append(e("h2",labels.length?region:"Demo help"));
      if(labels.length)faq.append(e("p","Only public topic labels were observed. Add your own permitted answers; no original answer or expanded state is imported."));
      const help=[["What is this demonstration?","An independent local prototype. It does not connect to the reference website."],["Where is my data stored?","This export keeps supported demo state in your browser. It does not use a source account."],["Can I use the original service here?","No. Source accounts, licensed content and live services are unavailable."]];
      for(const [q,a] of (labels.length?labels.map(label=>[label,"Independent local disclosure. Original answer not imported."]):help)){const details=e("details"),summary=e("summary",q);if(spec.extensions.disclosureExclusive===true)details.setAttribute("name","local-disclosure-group");details.append(summary,e("p",a));faq.append(details);}
      faq.dataset.workflow="help";modules.set("help",faq);main.append(faq);
    }
    // Keep the base collection intact, but rank evidence-grounded modules.
    // This changes the actual DOM/read order, not just a report label.
    let beforeCollection=true;
    for(const id of spec.workflowOrder||["collection"]){
      if(id==="collection"){beforeCollection=false;continue;}
      const sectionNode=modules.get(id);if(!sectionNode)continue;
      if(beforeCollection)main.insertBefore(sectionNode,search);else main.append(sectionNode);
    }
    if(!hasCollection){search.remove();list.remove();pager.remove();}
    if(spec.landing){
      const shell=e("div","","source-shell"),nav=e("nav","","source-navigation");
      nav.setAttribute("aria-label","Observed navigation");
      const geometry=spec.landing.geometry;
      if(geometry){
        shell.classList.add("source-measured");if(geometry.sidebar)shell.classList.add("source-sidebar");
        nav.style.setProperty("--source-nav-left",geometry.nav.start+"%");nav.style.setProperty("--source-nav-width",geometry.nav.span+"%");nav.style.setProperty("--source-nav-height",geometry.nav.height+"px");nav.style.setProperty("--source-nav-top",geometry.nav.top+"px");
        nav.style.justifyContent=geometry.sidebar?"flex-start":geometry.nav.align==="left"?"flex-start":geometry.nav.align==="right"?"flex-end":"center";
      }
      if(spec.landing.navBackground)nav.style.backgroundColor=spec.landing.navBackground;
      if(spec.landing.navText)nav.style.color=spec.landing.navText;
      const scrollPanel=index=>{if(!Number.isInteger(index))return false;const target=document.getElementById("source-panel-"+index);if(!target)return false;target.scrollIntoView();return true;};
      const go=(label,index)=>{
        if(scrollPanel(spec.landing.navTargets?.[index]))return;
        if(spec.profile==="commerce"&&/^(?:store|shop|cart|bag)$/i.test(label)){main.scrollIntoView();return;}
        const block=spec.landing.blocks.findIndex(b=>b.title.toLowerCase()===label.toLowerCase());
        if(block>=0){document.getElementById("source-panel-"+block)?.scrollIntoView();return;}
        const route=spec.routes?.find(r=>r.label.toLowerCase()===label.toLowerCase());
        if(route){view=route.id;render();return;}
        message("Original destination not reconstructed: "+label);
      };
      for(const [index,label] of spec.landing.navigation.entries())nav.append(button(label,()=>go(label,index)));
      shell.append(nav);
      if(view==="all"){
        const panels=e("div","","source-panels");
        for(const [index,b] of spec.landing.blocks.entries()){
          const panel=e("section","","source-panel"+(b.wide?" source-wide":""));panel.id="source-panel-"+index;
          panel.style.setProperty("--panel-bg",b.background||"#f5f5f7");panel.style.setProperty("--panel-fg",b.textColor||"#1d1d1f");panel.style.setProperty("--panel-heading",b.fontSize+"px");panel.style.setProperty("--panel-weight",b.weight);panel.style.setProperty("--panel-height",b.height+"px");panel.style.textAlign=b.align;
          panel.style.setProperty("--source-padding-top",b.padding.top+"px");panel.style.setProperty("--source-padding-left",b.padding.left+"px");panel.style.setProperty("--source-padding-right",b.padding.right+"px");panel.style.setProperty("--source-caption",b.captionSize+"px");
          if(geometry){const pos=geometry.positions[index];panel.style.setProperty("--source-column",pos.start+" / span "+pos.span);panel.style.setProperty("--source-row",pos.row);panel.style.setProperty("--source-gap",pos.gap+"px");}
          panel.append(e(index===0?"h1":"h2",b.title));if(b.description)panel.append(e("p",b.description));
          const actions=e("div","","source-actions");
          for(const [j,label] of b.actions.entries()){
            const action=button(label,()=>{
              if(scrollPanel(b.actionTargets?.[j]))return;
              if(/\b(?:shop|buy)\b/i.test(label)&&spec.profile==="commerce"){main.scrollIntoView();return;}
              const route=spec.routes?.find(r=>r.label.toLowerCase()===label.toLowerCase());if(route){view=route.id;render();return;}
              detail.hidden=!detail.hidden;
            },j===0?"source-primary":"");
            if(j===0&&b.accent)action.style.color=b.accent;if(j===0&&b.buttonBackground)action.style.backgroundColor=b.buttonBackground;if(j>0&&(b.secondaryAccent||b.buttonBackground))action.style.color=b.secondaryAccent||b.buttonBackground;
            actions.append(action);
          }
          const detail=e("p","Local outline only. Original destination and backend action not recovered.","source-detail");detail.hidden=true;
          if(b.actions.length)panel.append(actions,detail);
          if(b.raster){const image=e("img","","source-raster");image.src=b.raster;image.alt=b.title+" image";panel.append(image);}else if(b.media){const asset=e("div","","source-media");asset.setAttribute("aria-label","Source media unavailable");asset.append(e("span","Media placeholder"));panel.append(asset);}
          panels.append(panel);
        }
        shell.append(panels);
      }
      root.append(shell,side,main);
    }else root.append(side,main);
    function draw(){
      list.replaceChildren();pager.replaceChildren();
      let items=state.items.filter(x=>(x.title+" "+x.detail+(spec.extensions?.kanban?" "+x.description+" "+x.priority+" "+x.labels.join(" "):"")).toLowerCase().includes(query.toLowerCase()));
      if(view==="saved")items=items.filter(x=>state.saved.includes(x.id));
      if(view==="cart")items=items.filter(x=>state.cart[x.id]>0);
      if(view.startsWith("playlist:"))items=items.filter(x=>state.playlists[Number(view.split(":")[1])].ids.includes(x.id));
      if(spec.extensions?.taskList&&statusFilter!=="all")items=items.filter(x=>statusFilter==="completed"?x.detail==="Done":x.detail!=="Done");
      if(spec.profile==="commerce"&&view==="all"&&filter!=="All")items=items.filter(x=>x.detail===filter);
      if(spec.extensions?.grouped&&group)items=items.filter(x=>x.detail===group);
      if(sortMode!=="default")items.sort((a,b)=>sortMode==="asc"?a.title.localeCompare(b.title):b.title.localeCompare(a.title));
      if(spec.extensions?.detailView&&detailId!==null){
        const item=pick(detailId);
        if(item){
          const card=e("article","","card");
          card.append(e("h3",item.title),e("p","Observed collection heading · "+item.detail),e("p","Only the heading and section were observed. Full source detail is not available."));
          if(spec.profile==="commerce")card.append(e("p","Synthetic demo price · $"+item.value),button("Add to cart",()=>addToCart(item.id),"primary"));
          card.append(button(state.saved.includes(item.id)?"Saved ✓":"Save",()=>save(item.id)),button("Back to collection",()=>{detailId=null;draw();}));
          list.append(card);return;
        }
      }
      if(spec.extensions?.paginated&&view!=="cart"){
        const total=Math.max(1,Math.ceil(items.length/6));pageIndex=Math.min(pageIndex,total-1);
        const prev=button("Previous page",()=>{pageIndex--;draw();}),next=button("Next page",()=>{pageIndex++;draw();});
        prev.disabled=pageIndex===0;next.disabled=pageIndex>=total-1;
        const count=e("span","Page "+(pageIndex+1)+" of "+total+" · "+items.length+" items");count.setAttribute("aria-live","polite");
        pager.append(prev,count,next);items=items.slice(pageIndex*6,pageIndex*6+6);
      }
      const boardColumns=new Map();
      if(spec.extensions?.kanban){
        for(const label of ["To do","In progress","Done"]){
          const col=e("section","","board-column");col.setAttribute("aria-label",label+" column");
          const count=items.filter(item=>item.detail===label).length;
          col.append(e("h2",label),e("p",count+" task"+(count===1?"":"s"),"column-count"));
          col.ondragover=ev=>{if(draggedTask!==null){ev.preventDefault();ev.dataTransfer.dropEffect="move";}};
          col.ondrop=ev=>{ev.preventDefault();const item=pick(draggedTask);draggedTask=null;if(item){item.detail=label;persist();render();message("Task moved to "+label+".");}};
          if(!count)col.append(e("p","No tasks in this column.","empty-column"));
          const add=button("Add card "+label,()=>{taskLane.value=label;taskTitle.focus();});col.append(add);
          boardColumns.set(label,col);list.append(col);
        }
      }else if(!items.length)list.append(e("p","Nothing here yet. Try a different search or add an item."));
      for(const item of items){
        let card=e("article","","card"),actions=e("div","","actions");
        if(spec.profile==="analytics"){
          const value=Math.round((Number(item.value)||0)*(range==="30"?3.8:1));
          const total=e("strong",String(value),"metric-value");total.dataset.metricValue=String(value);
          const track=e("div","","metric-track"),bar=e("div","","metric-bar");bar.style.width=Math.min(100,Math.max(0,value/(range==="30"?500:140)*100))+"%";track.append(bar);track.setAttribute("aria-hidden","true");
          card.append(e("h3",item.title),total,track,e("p",item.detail+" · last "+range+" days"));
        }else card.append(e("div",String(state.items.indexOf(item)+1).padStart(2,"0"),"cover"),e("h3",item.title),e("p",item.detail+(spec.profile==="commerce"?" · demo $"+item.value:"")));
        if(spec.profile==="music"){actions.append(button("Play",()=>play(item.id,items.map(x=>x.id)),"primary"));for(const p of state.playlists)actions.append(button((p.ids.includes(item.id)?"Remove from ":"Add to ")+p.name,()=>{p.ids=p.ids.includes(item.id)?p.ids.filter(x=>x!==item.id):[...p.ids,item.id];persist();render();}));}
        if(spec.profile==="commerce"){actions.append(button("Add to cart",()=>addToCart(item.id),"primary"));if(view==="cart")actions.append(e("span","Qty "+state.cart[item.id]),button("Decrease quantity",()=>{state.cart[item.id]=Math.max(0,state.cart[item.id]-1);persist();render();}));}
        if(spec.profile==="workspace"){if(spec.extensions?.taskList){const label=e("label","","checklist-row"),toggle=e("input");toggle.type="checkbox";toggle.checked=item.detail==="Done";toggle.setAttribute("aria-label","Complete task: "+item.title);toggle.onchange=()=>{item.detail=toggle.checked?"Done":"To do";persist();render();};label.append(toggle,e("span","Complete"));actions.append(label);}const select=e("select");select.setAttribute("aria-label","Task status: "+item.title);for(const s of ["To do","In progress","Done"]){const o=e("option",s);o.value=s;select.append(o);}select.value=item.detail;select.onchange=()=>{item.detail=select.value;persist();render();};actions.append(select,button("Edit",()=>{let x=prompt("Task title",item.title);if(x?.trim()){item.title=x.trim();persist();render();}}),button("Delete",()=>{state.items=state.items.filter(x=>x.id!==item.id);persist();render();}));}
        if(spec.extensions?.kanban){
          if(item.description)card.append(e("p",item.description,"card-description"));
          card.append(e("p","Priority: "+item.priority,"card-priority"));
          if(item.labels.length)card.append(e("p",item.labels.map(x=>"#"+x).join(" "),"card-labels"));
          const details=e("details"),summary=e("summary","Edit card details"),description=input("Card description: "+item.title,item.description,()=>{}),tags=input("Card labels: "+item.title,item.labels.join(", "),()=>{}),priority=e("select");
          description.maxLength=1000;tags.maxLength=410;priority.setAttribute("aria-label","Card priority: "+item.title);
          for(const value of ["low","medium","high"]){const option=e("option",value);option.value=value;priority.append(option);}priority.value=item.priority;
          details.append(summary,description,priority,tags,button("Save card details",()=>{Object.assign(item,boardFields({description:description.value,priority:priority.value,labels:tags.value.split(",").map(x=>x.trim()).filter(Boolean)}));persist();render();}));card.append(details);
        }
        if(spec.extensions?.detailView&&view!=="cart")actions.append(button("Open details",()=>{detailId=item.id;draw();}));
        actions.append(button(state.saved.includes(item.id)?"Saved ✓":"Save",()=>save(item.id)));card.append(actions);
        if(spec.extensions?.kanban){
          card.draggable=true;card.ondragstart=ev=>{draggedTask=item.id;ev.dataTransfer.effectAllowed="move";ev.dataTransfer.setData("text/plain","Local task");};
          card.ondragend=()=>{draggedTask=null;};
          (boardColumns.get(item.detail)||boardColumns.get("To do")).append(card);
        }else list.append(card);
      }
      if(view==="cart"){const total=state.items.reduce((a,x)=>a+(x.value||0)*(state.cart[x.id]||0),0);const summary=e("article","Cart subtotal · $"+total,"card");summary.append(button("Place demo order",()=>{if(total){state.cart={};state.orders++;persist();render();message("Demo order "+state.orders+" saved locally. No payment made.");}},"primary"));list.append(summary);}
    }
    if(hasCollection)draw();
    if(spec.profile==="music"){const bar=e("footer","","player"),title=e("strong");title.id="playing";const toggle=button("Play",()=>{if(!selected){next();return;}if(audio.paused)audio.play().catch(()=>message("Press the native play control."));else audio.pause();},"primary");toggle.id="toggle";const shuffleButton=button("Shuffle",()=>{shuffle=!shuffle;shuffleButton.setAttribute("aria-pressed",String(shuffle));},shuffle?"active":"");shuffleButton.setAttribute("aria-pressed",String(shuffle));
      const repeatButton=button("Repeat",()=>{audio.loop=!audio.loop;repeatButton.setAttribute("aria-pressed",String(audio.loop));},audio.loop?"active":"");repeatButton.setAttribute("aria-pressed",String(audio.loop));
      bar.append(title,button("Previous",()=>next(-1)),toggle,button("Next",()=>next()),shuffleButton,repeatButton,audio);root.append(bar);updatePlayer();}
  }
  render();
}
const css=`.task-entry{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0}.task-entry input,.task-entry select{min-width:0;max-width:100%}.board-column details input,.board-column details select{display:block;width:100%;margin:4px 0}.card-description,.card-labels{overflow-wrap:anywhere}.board-column .card-priority{font-size:.85em}#app.measured-board.topnav{grid-template-rows:auto 1fr;align-content:start}#app.measured-board.topnav aside{padding:8px 20px;gap:8px}#app.measured-board.topnav aside h2{font-size:18px}#app.measured-board.topnav main{margin:0;max-width:none;padding:8px var(--board-padding,20px) 24px}#app.measured-board main header h1{font-size:20px;letter-spacing:0;margin:0}#app.measured-board main>header{display:flex;flex-wrap:wrap;align-items:baseline;gap:8px}#app.measured-board main>header .eyebrow{display:none}#app.measured-board main>header p:last-child{flex-basis:auto}#app.measured-board .task-entry .task-fields{min-width:0;padding:8px;max-width:100%}#app.measured-board .task-fields input,#app.measured-board .task-fields select{display:block;margin:4px 0;width:100%}#app.measured-board .board-help{font-size:12px;margin:4px 0}#app.measured-board .task-entry input,#app.measured-board .task-entry select,#app.measured-board .task-entry button{padding:5px 8px}#app.measured-board main>input{padding:5px 8px}@media(max-width:650px){#app.measured-board main header h1{font-size:17px}#app.measured-board.topnav aside{padding:6px 20px}#app.measured-board.topnav aside .eyebrow{display:none}#app.measured-board .task-entry{gap:4px}#app.measured-board .task-entry>input{flex:1;min-width:100px}#app.measured-board .task-entry>select{max-width:120px}}#app.measured-board main header p{margin:2px 0;font-size:12px}#app.measured-board main>input{margin:8px 0}#app.measured-board .task-entry{margin:4px 0}#app.measured-board main>p{margin:4px 0;font-size:12px}#app .grid.kanban-grid.measured-lanes{display:flex;align-items:flex-start;overflow-x:auto;gap:var(--lane-gap);padding-bottom:10px}#app .grid.kanban-grid.measured-lanes>.board-column{width:var(--lane-width);flex:0 0 var(--lane-width)}@media(max-width:650px){#app .grid.kanban-grid.measured-lanes:not(.scroll-mobile){display:grid;grid-template-columns:1fr}#app .grid.kanban-grid.measured-lanes:not(.scroll-mobile)>.board-column{width:auto}#app .grid.kanban-grid.scroll-mobile{display:flex;overflow-x:auto;gap:var(--mobile-lane-gap)}#app .grid.kanban-grid.scroll-mobile>.board-column{width:var(--mobile-lane-width);flex:0 0 var(--mobile-lane-width)}}.document-layout{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,2fr);gap:18px}.document-tree,.document-editor,.document-block{min-width:0}.document-tree button{display:block;width:100%;text-align:left;margin:4px 0}.document-tree-row.depth-1{padding-left:8px}.document-tree-row.depth-2{padding-left:16px}.document-tree-row.depth-3{padding-left:24px}.document-tree-row.depth-4{padding-left:32px}.document-tree button[aria-current=page]{background:color-mix(in srgb,var(--accent) 22%,transparent)}.document-editor input:not([type=checkbox]),.document-editor textarea{width:100%;font:inherit;color:inherit;background:transparent;border:1px solid currentColor;border-radius:8px;padding:8px;resize:vertical}.document-block{padding:12px;margin:8px 0;border:1px solid color-mix(in srgb,var(--fg) 20%,transparent);border-radius:8px}.document-block h4{overflow-wrap:anywhere}.document-block label{display:flex;gap:8px;align-items:center}@media(max-width:650px){.document-layout{grid-template-columns:minmax(0,1fr)}}#app.source-first{display:block;min-height:100vh}.source-shell{font-family:system-ui,sans-serif}.source-navigation{display:flex;justify-content:center;gap:clamp(4px,1.5vw,24px);align-items:center;padding:10px 4%;background:var(--nav-bg);color:var(--nav-fg);flex-wrap:wrap}.source-navigation button{border:0;padding:6px 8px;font-size:14px}.source-panels{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;padding:0 0 10px}.source-panel{min-width:0;min-height:var(--panel-height);padding:clamp(24px,4vw,54px) 4%;background:var(--panel-bg);color:var(--panel-fg);overflow:hidden}.source-panel:first-child,.source-wide{grid-column:1/-1}.source-panel h1,.source-panel h2{font-size:clamp(28px,5vw,var(--panel-heading));font-weight:var(--panel-weight);line-height:1.08;margin:0 0 10px;overflow-wrap:anywhere}.source-panel p{font-size:clamp(16px,2vw,26px);margin:0 0 18px}.source-actions{display:flex;justify-content:inherit;gap:12px;flex-wrap:wrap;margin:12px 0}.source-panel[style*="center"] .source-actions{justify-content:center}.source-actions button{border-radius:999px;padding:10px 20px;border:1px solid currentColor}.source-actions .source-primary{font-weight:600}.source-media{min-height:180px;max-width:620px;height:clamp(180px,25vw,330px);margin:22px auto 0;border:1px dashed color-mix(in srgb,currentColor 20%,transparent);display:grid;place-items:center;opacity:.65}.source-media span{font-size:13px}.source-raster{display:block;width:auto;max-width:100%;max-height:clamp(200px,31vw,410px);object-fit:contain;margin:20px auto 0}.source-measured .source-panels{grid-template-columns:repeat(100,minmax(0,1fr));gap:0;align-items:start}.source-measured .source-panel{grid-column:var(--source-column);grid-row:var(--source-row);margin-top:var(--source-gap);padding:var(--source-padding-top) var(--source-padding-right) 12px var(--source-padding-left)}.source-measured .source-panel h1,.source-measured .source-panel h2{font-size:var(--panel-heading)}.source-panel p{font-size:var(--source-caption,20px)}.source-measured .source-navigation{box-sizing:border-box;min-height:var(--source-nav-height);width:var(--source-nav-width);margin-left:var(--source-nav-left);margin-top:var(--source-nav-top);padding:0 8px}.source-sidebar{position:relative}.source-sidebar .source-navigation{position:absolute;left:var(--source-nav-left);top:var(--source-nav-top);margin:0;flex-direction:column;align-items:flex-start;gap:8px}.source-sidebar .source-navigation button{text-align:left;width:100%}@media(max-width:650px){.source-measured .source-panels{grid-template-columns:1fr}.source-measured .source-panel{grid-column:1/-1;grid-row:auto;margin:0;min-height:auto;padding:24px 5%}.source-measured .source-panel h1,.source-measured .source-panel h2{font-size:clamp(20px,7vw,var(--panel-heading))}.source-measured .source-navigation,.source-sidebar .source-navigation{position:static;width:100%;margin:0;flex-direction:row;align-items:center;justify-content:flex-start!important;min-height:auto;padding:12px}.source-sidebar .source-navigation button{width:auto}}.source-detail[hidden]{display:none}#app.source-first>aside{flex-direction:row;flex-wrap:wrap;border-right:0;border-bottom:1px solid #8883;padding:12px 4%;align-items:center}#app.source-first>aside h2{font-size:18px;margin:0}#app.source-first>main{margin:auto}@media(max-width:650px){.source-panels{grid-template-columns:1fr}.source-panel{min-height:auto;padding:30px 5%}.source-navigation{justify-content:flex-start;gap:4px}.source-navigation button{font-size:12px}.source-media{height:180px}}  .grid.list.route-records .card{display:block}.route-records .card button{margin-top:8px}  .grid.kanban-grid:not(.list){grid-template-columns:repeat(3,minmax(0,1fr));align-items:start}.board-column{min-width:0;min-height:160px;padding:12px;border:1px solid color-mix(in srgb,var(--fg) 20%,transparent);border-radius:12px}.board-column h2{font-size:1.1rem;margin:0}.board-column .column-count,.board-column .empty-column{font-size:.85rem;opacity:.8}.board-column article{margin-top:10px;min-width:0}.board-column article .cover{display:none}.board-column article[draggable=true]{cursor:grab}.board-column article select{max-width:100%}@media(max-width:900px){.grid.kanban-grid:not(.list){grid-template-columns:1fr}}  .data-table{min-width:0;max-width:100%}.table-scroll{max-width:100%;overflow-x:auto}.data-table table{border-collapse:collapse;width:100%;min-width:max-content}.data-table caption{text-align:left;padding:.5rem}.data-table th,.data-table td{text-align:left;padding:.5rem;border-bottom:1px solid color-mix(in srgb,var(--fg) 20%,transparent);white-space:nowrap}.data-table th[aria-sort=ascending] button::after{content:" ▲"}.data-table th[aria-sort=descending] button::after{content:" ▼"} *{box-sizing:border-box}body{margin:0;font:var(--body-size)/1.5 var(--font-family);background:var(--bg);color:var(--fg)}button,input,select{font:inherit;color:inherit;background:transparent;border:1px solid color-mix(in srgb,var(--fg) 20%,transparent);padding:.65rem .9rem;border-radius:8px}button{cursor:pointer;max-width:100%;overflow-wrap:anywhere}button:hover,button.active{background:color-mix(in srgb,var(--accent) 22%,transparent)}button.primary{background:var(--accent);color:var(--accent-text);font-weight:700}#app{display:grid;grid-template-columns:230px minmax(0,1fr);min-height:100vh}aside{--fg:var(--nav-fg);background:var(--nav-bg);color:var(--nav-fg);padding:26px;display:flex;gap:12px;flex-direction:column;border-right:1px solid color-mix(in srgb,var(--fg) 16%,transparent)}aside button{overflow-wrap:anywhere}main h1,main h2,main h3{overflow-wrap:anywhere}aside h2{font-size:26px;letter-spacing:-1px;margin:0 0 16px}main{padding:clamp(16px,4vw,var(--spacing));max-width:var(--main-width);width:100%;padding-bottom:130px}header h1{font-size:var(--heading-size);font-weight:var(--heading-weight);line-height:1.1;letter-spacing:-2px;margin:10px 0}header p{opacity:.75}.eyebrow{font-size:11px;letter-spacing:2px;font-weight:700}main>input{width:min(420px,100%);margin:16px 0 22px}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,210px),1fr));gap:var(--gap)}.grid:not(.list){grid-template-columns:var(--collection-desktop,repeat(auto-fit,minmax(min(100%,210px),1fr)))}.grid.list{grid-template-columns:1fr}.grid.list .card{display:grid;grid-template-columns:minmax(80px,120px) minmax(0,1fr);gap:8px 16px;align-items:center}.grid.list .cover{grid-row:span 3}.grid.list .actions{grid-column:2}.grid.list h3,.grid.list p{margin:0}.card{--fg:var(--surface-fg);color:var(--surface-fg);min-width:0;overflow-wrap:anywhere;background:var(--surface-bg);padding:16px;border-radius:var(--radius)}.cover{aspect-ratio:1.65;display:grid;place-items:center;border-radius:10px;background:linear-gradient(135deg,var(--accent),color-mix(in srgb,var(--accent) 16%,var(--bg)));font-size:48px;font-weight:800;color:#141414}.card h3{margin-bottom:0}.card p{opacity:.75}.metric-value{display:block;font-size:2rem;color:var(--fg);line-height:1.15}.metric-track{height:12px;margin:8px 0;background:color-mix(in srgb,var(--fg) 13%,transparent);border-radius:6px;overflow:hidden}.metric-bar{height:100%;background:var(--accent)}.help{margin-top:24px;padding:16px;border:1px solid color-mix(in srgb,var(--fg) 15%,transparent);border-radius:var(--radius)}.conversion{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:16px 0}.conversion h3{flex-basis:100%;margin:0}.conversion input,.conversion select{max-width:100%;min-width:0}.conversion output{overflow-wrap:anywhere;font-weight:600}.checklist-row{display:flex;gap:10px;align-items:center;margin:12px 0;overflow-wrap:anywhere}.checklist-row input{flex:none;width:1.2em;height:1.2em;accent-color:var(--accent)}.checklist progress{max-width:100%;accent-color:var(--accent)}.calculator{max-width:420px}.calculator output{display:block;font-size:1.6rem;text-align:right;padding:16px;min-height:64px;border:1px solid color-mix(in srgb,var(--fg) 20%,transparent);margin-bottom:12px;overflow-wrap:anywhere}.calc-keys{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}.calc-keys button{min-height:44px;padding:8px}.calc-keys button:nth-child(-n+2){grid-column:span 2}.help details{padding:10px 0}.help summary{cursor:pointer;font-weight:600}.actions,.filters,form{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.filters,form{margin-bottom:16px}form input{min-width:0;max-width:100%}.player{position:fixed;bottom:0;left:0;right:0;display:flex;align-items:center;justify-content:center;gap:10px;flex-wrap:wrap;background:var(--bg);border-top:1px solid var(--accent);padding:12px}.player audio{max-width:100%;height:36px}#notice{position:fixed;bottom:90px;right:20px;z-index:3;background:var(--bg);padding:0 8px}button:focus-visible,input:focus-visible,select:focus-visible{outline:2px solid var(--accent)}#app.utility-only{grid-template-columns:minmax(0,1fr)}#app.utility-only aside{border-right:0;border-bottom:1px solid color-mix(in srgb,var(--fg) 16%,transparent);flex-direction:row;flex-wrap:wrap;align-items:center;padding:12px 24px}#app.utility-only aside h2{margin:0}#app.utility-only main{max-width:min(var(--main-width),560px);margin:0 auto;padding-bottom:40px}#app.topnav{grid-template-columns:minmax(0,1fr)}#app.topnav aside{border-right:0;border-bottom:1px solid color-mix(in srgb,var(--fg) 16%,transparent);flex-direction:row;flex-wrap:wrap;align-items:center;padding:16px 24px}#app.topnav aside h2{margin:0 16px 0 0}#app.topnav main{margin:auto;width:100%}@media(min-width:651px) and (max-width:1000px){.grid:not(.list){grid-template-columns:repeat(auto-fit,minmax(min(100%,210px),1fr))}}@media(max-width:650px){.grid:not(.list){grid-template-columns:var(--collection-mobile,repeat(auto-fit,minmax(min(100%,210px),1fr)))}.card{padding:12px}header h1{font-size:var(--mobile-heading)}#app{grid-template-columns:1fr}aside{border-right:0;flex-direction:row;flex-wrap:wrap;align-items:center;padding:16px}aside h2{font-size:20px;margin:0}aside form{width:100%}.player{gap:5px;font-size:12px}main{padding-bottom:170px}}`;
/** @param {any} evidence @param {{profile:string,layout:string,workflowOrder?:string[],planning?:{mode:string,warning?:string,evidence?:string[]}}|null} plan */
export function renderStandalone(evidence, plan = null) {
  const spec=inferSpec(evidence,plan);
  if(plan?.planning)spec.planning=plan.planning; // no caller-supplied CSS, script or arbitrary HTML
  spec.capabilities=spec.capabilities.map(c=>c.implementation==="planned-local"?{...c,implementation:"local-prototype"}:c);
  const v=spec.visual, font={sans:"system-ui,sans-serif",serif:"Georgia,serif",monospace:"ui-monospace,monospace"}[v.font];
  const serialize=(indent)=>JSON.stringify(spec,null,indent).replace(/</g,"\\u003c").replace(/>/g,"\\u003e").replace(/&/g,"\\u0026");
  const json=serialize(0);
  let styles=`:root{--bg:${spec.theme.background};--fg:${spec.theme.text};--accent:${spec.theme.accent};--accent-text:${spec.theme.accentText};--surface-bg:${spec.theme.surface||"color-mix(in srgb,var(--fg) 7%,var(--bg))"};--surface-fg:${spec.theme.surfaceText};--nav-bg:${spec.theme.navigation||spec.theme.background};--nav-fg:${spec.theme.navigationText};--font-family:${font};--body-size:${v.bodySize}px;--heading-size:${v.headingSize}px;--mobile-heading:${v.mobileHeading}px;--heading-weight:${v.headingWeight};--radius:${v.radius}px;--gap:${v.gap}px;--spacing:${v.spacing}px;--main-width:${v.mainWidth}px;${spec.collectionColumns.desktop?`--collection-desktop:repeat(${spec.collectionColumns.desktop},minmax(0,1fr));`:""}${spec.collectionColumns.mobile?`--collection-mobile:repeat(${spec.collectionColumns.mobile},minmax(0,1fr));`:""}}${css}.local-video video{display:block;width:min(100%,720px);height:auto;aspect-ratio:16/9;background:#000;max-height:450px}.local-video .filters{flex-wrap:wrap}.video-transport{display:flex;align-items:center;flex-wrap:wrap;gap:8px}.video-transport input[type=range]{min-width:0;max-width:100%;padding:0;accent-color:var(--accent)}.video-transport input[aria-label=Seek]{flex:1 0 70%}.video-frame:fullscreen{background:#000;display:flex;flex-direction:column;justify-content:center;align-items:center}.video-frame:fullscreen video{max-width:100%;max-height:85vh}.video-frame:fullscreen .video-transport{background:#151922;color:white;width:100%}#app.focused-video{display:block}#app.focused-video>aside{display:none}#app.focused-video main{max-width:calc(var(--video-width) + 2 * var(--video-gutter));padding:16px var(--video-gutter) 40px;margin:0 auto}#app.focused-video header h1{font-size:var(--heading-size);line-height:1.25;letter-spacing:0;margin:0 0 var(--video-heading-gap)}#app.focused-video .local-video{border:0;margin:0;padding:0}#app.focused-video .video-frame{position:relative;overflow:hidden;border-radius:8px;background:#000}#app.focused-video .video-frame video{width:100%;height:auto;aspect-ratio:16/9;max-height:none}#app.focused-video .video-transport{background:rgba(0,0,0,.8);color:white;padding:6px 10px;gap:5px}#app.focused-video .video-transport .filters{margin:0;gap:4px}#app.focused-video .video-transport button,#app.focused-video .video-transport select{padding:4px 6px;font-size:14px}#app.focused-video .video-transport input[aria-label=Volume]{width:78px}@media(max-width:650px){#app.focused-video header h1{font-size:var(--mobile-heading)}#app.focused-video .video-transport button,#app.focused-video .video-transport select{font-size:12px}}`;
  const script=`(${app.toString()})(${calculateArithmetic.toString()},${JSON.stringify(spec.extensions?.videoPlayer?videoSamples:[])},${spec.extensions?.documents?documentWorkspace.toString():"null"},${spec.extensions?.chat?chatWorkspace.toString():"null"},${spec.extensions?.blockEditor?blockEditorWorkspace.toString():"null"},${spec.extensions?.localAudio?localAudioWorkspace.toString():"null"},${spec.extensions?.ride?rideWorkspace.toString():"null"},${spec.extensions?.catalog?catalogWorkspace.toString():"null"},${spec.extensions?.social?socialWorkspace.toString():"null"});`;
  const chatCss=spec.extensions?.chat?`#app.focused-chat{display:block}#app.focused-chat>aside{display:none}#app.focused-chat>main{padding:0;margin:0;max-width:none}#app.focused-chat>main>header{display:none}.chat-workspace{display:grid;grid-template-columns:var(--chat-sidebar,260px) minmax(0,1fr);height:100vh;background:var(--chat-main,var(--bg));color:var(--chat-fg,var(--fg));--chat-gutter:16px}.chat-workspace .chat-navigation{display:flex;flex-direction:column;gap:10px;overflow:auto;padding:16px;background:var(--chat-side,var(--nav-bg));color:var(--chat-side-fg,var(--nav-fg))}.chat-links{display:grid;gap:4px}.chat-links button{text-align:left}.chat-new,.chat-compose{display:flex;gap:6px}.chat-new input,.chat-compose input{flex:1;min-width:0;width:100%}.chat-new{flex-wrap:wrap}.chat-panel{display:flex;flex-direction:column;min-width:0;min-height:0;padding:16px;gap:8px;background:var(--chat-main,var(--bg));color:var(--chat-fg,var(--fg))}.chat-panel h2{margin:0}.chat-panel p{margin:0}.chat-messages{overflow:auto;flex:1;padding:8px 0;overflow-wrap:anywhere}.chat-message{padding:8px;border-bottom:1px solid currentColor}.chat-toggle{display:none}.chat-status{min-height:1em}@media(max-width:768px){.chat-workspace{display:block;position:relative}.chat-panel{height:100%}.chat-toggle{display:block;align-self:flex-start}.chat-workspace .chat-navigation{display:none;position:absolute;z-index:2;left:0;top:0;bottom:0;width:min(260px,80vw)}.chat-workspace .chat-navigation.chat-open{display:flex}.chat-navigation.chat-open .chat-links{overflow:auto}}`:"";
  styles+=chatCss;
  if(spec.extensions?.nativeSelect)styles+='#app.focused-select>aside{display:none}#app.focused-select>main{max-width:none;width:100%;box-sizing:border-box;margin:0;padding:16px 0}.native-select{display:grid;gap:8px;min-width:0}.native-select select{box-sizing:border-box;display:block;width:min(100%,var(--select-width));height:var(--select-height);margin:0;padding:0 12px;font:inherit;background:var(--surface-bg,var(--bg));color:var(--fg);border:1px solid #8888;border-radius:6px}.native-select label,.native-select output,.native-select p,#app.focused-select>main>header{margin-inline:12px}';
  if(spec.extensions?.nativeRange)styles+='#app.focused-range>aside{display:none}#app.focused-range>main{max-width:none;width:100%;box-sizing:border-box;margin:0;padding:16px 0}.native-range{display:grid;gap:8px;min-width:0}.native-range input[type=range]{box-sizing:border-box;display:block;width:min(100%,var(--range-width));height:24px;margin:0;padding:0;border:0;background:transparent;accent-color:var(--accent)}.native-range output{font-variant-numeric:tabular-nums}.native-range label{display:block}.native-range label,.native-range output,.native-range p,#app.focused-range>main>header{margin-inline:12px}';
  if(spec.extensions?.tabs?.length)styles+=`.tab-body{min-width:0}.tab-body [role=tabpanel]{min-width:0;overflow-wrap:anywhere}.tab-body [role=tab]:disabled{opacity:.55;cursor:not-allowed}.vertical-tabs .tab-body{display:grid;grid-template-columns:minmax(0,min(40%,var(--tab-width,140px))) minmax(0,1fr);gap:16px;align-items:start}.vertical-tabs [role=tablist]{display:flex;flex-direction:column;flex-wrap:nowrap;align-items:stretch;gap:4px;margin:0}.vertical-tabs [role=tab]{width:100%;min-height:40px;text-align:left;padding:7px 10px}.vertical-tabs [role=tabpanel] h3{margin-top:0}#app.focused-tabs{display:block}#app.focused-tabs>aside{display:none}#app.focused-tabs>main{max-width:none;margin:0;padding:12px 16px 32px}#app.focused-tabs .help{padding:0;border:0}@media(max-width:650px){#app.focused-tabs>main{padding:12px 10px 24px}.vertical-tabs .tab-body{gap:8px}.vertical-tabs [role=tab]{padding:6px 8px}}`;
  if(spec.extensions?.disclosureKind==="standalone")styles+=`[aria-label="Observed disclosure topics"] details{margin:0;border:1px solid #8885;border-radius:6px;background:var(--bg);overflow:hidden}[aria-label="Observed disclosure topics"] summary{min-height:52px;box-sizing:border-box;padding:14px 16px;cursor:pointer;font-weight:500;overflow-wrap:anywhere}[aria-label="Observed disclosure topics"] summary:focus-visible{outline:2px solid var(--accent);outline-offset:-3px}[aria-label="Observed disclosure topics"] details>p{padding:10px 16px;margin:0;overflow-wrap:anywhere}#app.focused-disclosure{display:block}#app.focused-disclosure>aside{display:none}#app.focused-disclosure>main{max-width:none;margin:0;padding:12px 16px 32px}#app.focused-disclosure .help{padding:0;border:0}@media(max-width:650px){#app.focused-disclosure>main{padding:12px 10px 24px}}`;
  if(spec.extensions?.blockEditor)styles+=`#app.focused-block-editor{display:block;background:var(--bg)}#app.focused-block-editor>aside{display:none}#app.focused-block-editor>main{max-width:none;margin:0;padding:0}#app.focused-block-editor>main>header{height:65px;display:flex;flex-direction:column;justify-content:center;padding:6px 20px;gap:3px;border-bottom:1px solid #8884;overflow:hidden}#app.focused-block-editor>main>header h1{font-size:20px;letter-spacing:0;margin:0}#app.focused-block-editor>main>header p{display:none}#app.focused-block-editor>main>header p:last-child{display:block;font-size:11px;margin:0;white-space:nowrap;text-overflow:ellipsis;overflow:hidden}.block-editor-workspace{padding:16px 0 30px}.block-editor-page{--block-width:650px;--block-gutter:20px;width:min(var(--block-width),calc(100% - var(--block-gutter) - var(--block-gutter)));margin:0 auto}.block-editor-row{position:relative;margin:0 0 8px;min-height:40px;padding:4px 0}.block-editor-tools{display:flex;gap:3px;margin-bottom:4px}.block-editor-tools button{padding:1px 7px;font-size:13px;min-width:28px;border-color:#8883}.block-editor-content{display:flex;gap:10px;align-items:flex-start}.block-editor-content textarea{min-width:0;flex:1;width:100%;background:transparent;color:inherit;border:0;padding:5px 0;font:inherit;line-height:1.5;resize:vertical;min-height:36px}.block-editor-content textarea:focus-visible{outline:1px solid var(--accent)}.block-kind-heading textarea{font-size:26px;font-weight:700;line-height:1.2}.block-editor-content input[type=checkbox]{margin-top:10px;width:20px;height:20px;accent-color:var(--accent);flex:none}.block-editor-actions,.block-menu{display:flex;gap:6px;flex-wrap:wrap;margin:12px 0}.block-editor-actions button,.block-menu button{padding:6px 12px;font-size:14px}.block-menu{border:1px solid #8885;border-radius:9px;padding:8px;background:var(--surface-bg,var(--bg))}.block-editor-status{min-height:1em;font-size:12px}.block-editor-output{max-width:min(650px,calc(100% - 40px));margin:20px auto;padding:16px;background:#1b202b;color:#abadc3;font-size:13px;white-space:pre-wrap;overflow-wrap:anywhere;border-radius:4px}`;
  if(spec.extensions?.localAudio)styles+=`#app.focused-local-audio{display:block}#app.focused-local-audio>main{display:block;padding:0;margin:0;max-width:none}#app.focused-local-audio>main>header{margin:0 auto;height:var(--audio-desktop-top,88px);max-width:760px;padding:0 10px;box-sizing:border-box;overflow:hidden}#app.focused-local-audio>main>header h1{font-size:28px;letter-spacing:0;margin:0}#app.focused-local-audio>main>header p{font-size:12px;margin:3px 0}.local-audio-workspace{width:min(var(--audio-desktop-width,760px),calc(100% - 2 * var(--audio-desktop-gutter,10px)));margin:auto}.local-audio-panel,.local-audio-playlist{background:var(--audio-bg,var(--surface-bg));color:var(--audio-fg,var(--fg));border-radius:20px;padding:30px;margin-bottom:30px;overflow-wrap:anywhere}.local-audio-panel h2{text-align:center;margin:20px 0}.local-audio-upload{border:2px dashed #8888;border-radius:12px;padding:16px;text-align:center}.local-audio-upload input{max-width:100%;margin:6px}.local-audio-controls{display:flex;justify-content:center;gap:8px;flex-wrap:wrap;margin-bottom:14px}.local-audio-controls button{min-width:40px;padding:8px}.local-audio-controls button[aria-pressed=true],.local-audio-track button[aria-current=true]{border-color:var(--accent);color:var(--accent)}.local-audio-panel input[type=range]{width:100%;accent-color:var(--accent)}.local-audio-panel span{display:block;text-align:right;font-size:13px}.local-audio-panel audio{display:none}.local-audio-playlist input{width:100%;margin-bottom:12px}.local-audio-track{display:flex;gap:8px;margin:6px 0}.local-audio-track button:first-child{flex:1;min-width:0;text-align:left;overflow-wrap:anywhere}.local-audio-track button:last-child{flex:none}@media(max-width:600px){.local-audio-workspace{width:min(var(--audio-mobile-width,370px),calc(100% - 2 * var(--audio-mobile-gutter,10px)))}#app.focused-local-audio>main>header{height:var(--audio-mobile-top,130px)}.local-audio-panel,.local-audio-playlist{padding:16px}}`;
  if(spec.extensions?.ride)styles+=`#app.focused-ride{display:block;background:#e8ece9;min-height:100vh}#app.focused-ride>main{display:block;max-width:none;padding:0;margin:0}.ride-workspace{padding-top:var(--ride-desktop-top,0px)}.ride-panel{box-sizing:border-box;width:min(var(--ride-desktop-width,1440px),calc(100% - 2 * var(--ride-desktop-gutter,0px)));margin:auto;padding:16px;background:var(--ride-bg,#fff);color:var(--ride-fg,#141414);border-radius:0 0 8px 8px;display:grid;gap:10px}.ride-panel header{padding:0;margin:0;display:block}.ride-panel h1{font-size:24px;letter-spacing:0;margin:0}.ride-panel h2{font-size:20px;margin:5px 0}.ride-panel p{font-size:13px;margin:3px 0;color:inherit}.ride-fields{display:grid;gap:8px}.ride-field{position:relative}.ride-field label{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}.ride-panel [role=status]:empty{display:none}.ride-field input{width:100%;height:44px;background:#f4f4f5;border:1px solid #ddd;color:#141414;padding:8px 12px;border-radius:8px;box-sizing:border-box}.ride-panel button{display:block;width:100%;box-sizing:border-box;border-radius:8px;min-height:40px;text-align:left}.ride-panel button.primary{background:var(--accent,#000);color:var(--accent-text,#fff);text-align:center}.ride-panel button:disabled{opacity:.5;cursor:not-allowed}.ride-suggestions,.ride-vehicles{display:grid;gap:5px}.ride-suggestions:empty{display:none}.ride-map{min-height:240px;background:repeating-linear-gradient(0deg,transparent 0 89px,#fff 90px 100px),repeating-linear-gradient(90deg,#e8ece9 0 89px,#fff 90px 100px);color:#18221c;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;padding:24px}.ride-map p,.ride-map strong{background:#fff;padding:8px;border-radius:6px}@media(max-width:600px){.ride-workspace{padding-top:var(--ride-mobile-top,0px)}.ride-panel{width:min(var(--ride-mobile-width,390px),calc(100% - 2 * var(--ride-mobile-gutter,0px)))}}`;
  if(spec.extensions?.catalog)styles+=catalogCss;
  if(spec.extensions?.social)styles+=socialCss;
  const html=`<!doctype html><!--\n${exportLicense}--><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; media-src blob:; img-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'"><title>Reconstruction lab</title><style>${styles}</style></head><body><div id="app"></div><div role="status" id="notice"></div><script type="application/json" id="spec">${json}</script><script>${script}</script></body></html>`;
  return {spec,html,projectFiles:editableProjectFiles({data:serialize(2),styles,script})};
}
