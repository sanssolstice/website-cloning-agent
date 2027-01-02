import {pageGeometry} from "./page-geometry.mjs";
import {rasterData,MAX_RASTER_COUNT} from "./raster.mjs";
/**
 * Evidence-driven reconstruction planner. The selected profile is a local
 * implementation proposal, not a claim that a private backend was recovered.
 * All source strings are untrusted data.
 */
import {metadataSignals} from "./metadata.mjs";
export const profiles = {
  music: { pattern: /\b(music|playlist|tracks?|albums?|artists?|podcasts?|spotify|audio player)\b/i, capabilities: [
    ["search", "Search tracks", /search/i], ["play", "Audio playback", /play|music|audio/i],
    ["queue", "Playlist-aware playback queue, shuffle and repeat", /next|queue|previous/i], ["playlist", "Create, rename, edit and delete playlists", /playlist/i],
    ["favorite", "Save favorites", /save|like|favorite/i]
  ] },
  commerce: { pattern: /\b(cart|basket|checkout|shop|products?|add to bag|ecommerce|store)\b/i, capabilities: [
    ["search", "Search catalog", /search/i], ["cart", "Cart and quantity controls", /cart|bag|basket/i],
    ["filter", "Filter products", /filter|category/i], ["checkout", "Simulated checkout", /checkout/i]
  ] },
  workspace: { pattern: /\b(kanban|tasks?|projects?|boards?|workspace|to[ -]?dos?|issue tracker)\b/i, capabilities: [
    ["tasks", "Create, edit and delete tasks", /task|issue|to[ -]?do/i], ["board", "Change task status", /board|kanban|status/i],
    ["search", "Search tasks", /search/i]
  ] },
  analytics: { pattern: /\b(analytics|dashboard|metrics|reports?|statistics|insights|charts?)\b/i, capabilities: [
    ["metrics", "View synthetic metric totals", /metric|analytics|dashboard|report/i], ["range", "Filter sample measurements by time range", /date|range|period|week|month/i], ["chart", "Interactive local chart and metric search", /chart|graph|metric|analytics/i]
  ] },
  content: { pattern: /$^/, capabilities: [
    ["search", "Search captured headings", /search/i], ["browse", "Browse local sections", /navigation|section|article/i],
    ["bookmark", "Save reading list", /bookmark|save/i]
  ] }
};
const bounded = (value, limit = 200) => typeof value === "string" ? value.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, limit) : "";
export function colorHex(value){
  if(typeof value!=="string")return null;
  if(/^#[0-9a-f]{3}(?:[0-9a-f]{3})?$/i.test(value))return value.length===4?"#"+value.slice(1).split("").map(c=>c+c).join("").toLowerCase():value.toLowerCase();
  const match=/^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/i.exec(value);
  if(!match)return null;
  const rgb=match.slice(1).map(Number);
  return rgb.some(x=>x>255)?null:"#"+rgb.map(x=>x.toString(16).padStart(2,"0")).join("");
}
const safeColor=(value,fallback)=>colorHex(value)??fallback;
function luminance(color){
  const hex=colorHex(color);
  if(!hex)return null;
  const rgb=hex.slice(1).match(/../g).map(x=>parseInt(x,16));
  return rgb.map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((a,x,i)=>a+x*[.2126,.7152,.0722][i],0);
}
export function paletteReference(e){
  const c=e.colors||{};
  return Object.fromEntries(["background","text","accent","accentText","surface","surfaceText","navigation","navigationText"].map(key=>[key,colorHex(c[key])]));
}
function contrast(a,b){const x=luminance(a),y=luminance(b);return x===null||y===null?0:(Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
function readable(bg,fg){if(contrast(bg,fg)>=4.5)return fg;const fallback=contrast(bg,"#141414")>contrast(bg,"#ffffff")?"#141414":"#ffffff";return contrast(bg,fallback)>=4.5?fallback:"#000000";}
const strings = (values, limit) => Array.isArray(values) ? values.slice(0, limit).map(x => bounded(typeof x === "object" && x !== null ? x.text ?? x.label : x)).filter(Boolean) : [];
const number=(n,min,max,fallback)=>typeof n==="number"&&Number.isFinite(n)?Math.round(Math.min(max,Math.max(min,n))):fallback;
export function collectionReference(e){
  const valid=x=>Number.isInteger(x?.columns)&&Number.isInteger(x?.items)&&x.columns>=1&&x.columns<=x.items&&x.items>=3&&x.items<=240?x.columns:null;
  return {desktop:valid(e.collectionGeometry?.desktop),mobile:valid(e.collectionGeometry?.mobile)};
}
export function visualTokens(e){
  const v=e.visual||{},m=e.mobile||{},family=typeof v.fontFamily==="string"?v.fontFamily.toLowerCase():"";
  return {font:/monospace|courier|consolas/i.test(family)?"monospace":/sans-serif|arial|helvetica|system-ui|verdana|roboto|inter/i.test(family)?"sans":/serif|times|georgia/i.test(family)?"serif":"sans",
    bodySize:number(v.bodySize,13,19,15),headingSize:number(v.headingSize,27,64,44),mobileHeading:number(m.headingSize,24,42,32),
    headingWeight:number(v.headingWeight,400,800,700),radius:number(v.radius,0,24,15),spacing:number(v.spacing,16,56,30),gap:number(v.gap,8,30,18),
    mainWidth:number(v.mainWidth>0?v.mainWidth:null,680,1400,1200),navMode:v.navMode==="top"?"top":"sidebar",
    sourceStylesheets:number(e.stylesheets?.observed,0,6,0)};
}
export function visualReference(e){
  const px=x=>typeof x==="number"&&Number.isFinite(x)&&x>0&&x<=300?Math.round(x*10)/10:null;
  const desktopHeading=px(e.visual?.headingSize);
  return {desktopBody:px(e.visual?.bodySize),desktopHeading,mobileBody:px(e.mobile?.bodySize),mobileHeading:desktopHeading!==null?px(e.mobile?.headingSize):null};
}
/** An exact permutation preserves supported modules instead of silently dropping them. */
export function validWorkflowOrder(order,available){
  return Array.isArray(order)&&order.length===available.length&&new Set(order).size===order.length&&order.every(x=>available.includes(x));
}
/** @param {any} e @param {{profile:string,layout:string,workflowOrder?:string[]}|null} decision */
export function inferSpec(e, decision = null) {
  const url = new URL(e.finalUrl || e.url);
  if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) throw new Error("Public HTTP(S) URL required");
  const ss=e.socialSignals;
  if(ss&&Number.isInteger(ss.postCount)&&ss.postCount>=2&&ss.postCount<=80&&ss.like===true&&ss.bookmark===true&&ss.reply===true&&ss.compose===true&&!(e.interfaceLimits?.credentialFields>0)){
    const measure=b=>{
      if(!b||![b.viewport,b.viewportHeight,b.x,b.y,b.width,b.height,b.navX,b.navY,b.navWidth,b.navHeight].every(Number.isInteger))return null;
      if(b.viewport<320||b.viewport>2000||b.viewportHeight<500||b.viewportHeight>1200||b.x<0||b.y<0||b.width<160||b.x+b.width>b.viewport+2||b.height<180||b.height>b.viewportHeight+2||b.navX<0||b.navY<0||b.navWidth<32||b.navX+b.navWidth>b.viewport+2||b.navHeight<32||b.navY+b.navHeight>b.viewportHeight+2)return null;
      return {...Object.fromEntries(["viewport","viewportHeight","x","y","width","height","navX","navY","navWidth","navHeight"].map(k=>[k,b[k]])),background:colorHex(b.background),text:colorHex(b.background)?readable(colorHex(b.background),colorHex(b.text)||"#fff"):null};
    };
    const d=measure(e.socialGeometry?.desktop),m=measure(e.socialGeometry?.mobile);
    const snap=Boolean(d&&m&&d.y===0&&m.y===0&&Math.abs(d.height-d.viewportHeight)<=2&&Math.abs(m.height-m.viewportHeight)<=2&&d.navX===0&&d.navY===0&&d.x===d.navWidth&&Math.abs(d.navHeight-d.viewportHeight)<=2&&m.x===0&&m.navX===0&&m.navWidth===m.viewport&&Math.abs(m.navY+m.navHeight-m.viewportHeight)<=2);
    const geometry={desktop:snap?d:null,mobile:snap?m:null};
    const base=inferSpec({...e,socialSignals:null,title:"Local social feed",description:"",headings:[],controls:[],navigation:[],links:[],records:[],productRecords:[],landmarks:[],metadata:[],routes:[],landing:null,chatComposerCount:0,chatChannelCount:0,documentEditorCount:0,blockEditorCount:0,localAudioImport:false,rideForm:false,videoPlayerCount:0,visibleVideoCount:0,videoSeekCount:0,tabs:[],checklist:[],disclosures:[],tableColumns:[],taskEntry:false,catalogControls:null},null);
    return {...base,sourceTitle:"Local social feed",profile:"content",layout:"list",landing:null,routes:[],workflowOrder:["social"],socialGeometry:geometry,visual:{...base.visual,navMode:"sidebar"},extensions:{...base.extensions,social:true,socialRepost:ss.repost===true},capabilities:[{id:"social-feed",label:"Local synthetic feed with likes, bookmarks, replies and composition"+(ss.repost===true?", reposts":""),basis:"observed-signal",evidence:["Repeated post engagement controls and feed, compose, profile navigation"],implementation:"planned-local"},{id:"external",label:"Source accounts, recommendation ranking, real posts, remote sharing and media",basis:"inferred",evidence:[],implementation:"unavailable"}],interfaceLimits:[{id:"socialExternal",label:"Source recommendation algorithm, media playback and external social interactions",count:1,status:"source-behavior-not-reconstructed"}],content:{title:"Local social feed",description:"",headings:[],records:[],metadataOnly:false}};
  }
  const headings = strings(e.headings, 40), controls = strings(e.controls ?? e.buttons, 70);
  const signals = [bounded(e.title), bounded(e.description ?? e.meta?.description), ...headings, ...controls, ...(e.taskEntry===true?["New task entry"]:[]), ...strings(e.navigation ?? e.links, 40), ...strings(e.landmarks,40),...metadataSignals(e.metadata)];
  const sensitiveChecklist=/\b(?:login|sign[ -]?in|sign[ -]?up|password|account|payment|checkout|credit card|consent|terms|privacy|subscribe|email|phone|address|medical|health|insurance|i agree|opt[ -]?in|agree to|authorize)\b/i;
  const tabLabels=[...new Set(strings(e.tabs,8))];
  const standaloneTabIntent=/^(?:vertical |horizontal )?tabs?(?: (?:example|demo))?$/i.test(bounded(e.title));
  const rawDisabled=e.disabledTabIndices===undefined?[]:e.disabledTabIndices;
  const tabMetadataValid=Array.isArray(rawDisabled)&&rawDisabled.length<=tabLabels.length-2&&new Set(rawDisabled).size===rawDisabled.length&&rawDisabled.every(i=>Number.isInteger(i)&&i>=0&&i<tabLabels.length)&&(!rawDisabled.length||standaloneTabIntent)&&(e.tabOrientation===undefined||["horizontal","vertical"].includes(e.tabOrientation));
  const tabs=tabMetadataValid&&Array.isArray(e.tabs)&&e.tabs.length===tabLabels.length&&tabLabels.length>=2&&tabLabels.every(x=>x.length<=80&&!sensitiveChecklist.test(x)&&!/https?:|@|[<>]/i.test(x))&&!sensitiveChecklist.test(bounded(e.title))?tabLabels:[];
  const tabOrientation=tabs.length&&e.tabOrientation==="vertical"?"vertical":null;
  const disabledTabIndices=tabs.length?rawDisabled:[];
  const tabWidth=tabOrientation&&standaloneTabIntent&&Number.isInteger(e.tabWidth)&&e.tabWidth>=60&&e.tabWidth<=320?e.tabWidth:null;
  // A title alone is insufficient. Recognize only a full visible basic keypad,
  // rather than guessing arbitrary financial/scientific source formulas.
  const keypad=new Set(controls.map(x=>x.trim().toLowerCase()));
  const has=(...labels)=>labels.some(x=>keypad.has(x));
  const calculator=/\bcalculator\b/i.test([bounded(e.title),...headings].join(" "))&&Array.from({length:10},(_,i)=>String(i)).every(x=>keypad.has(x))&&has("+","add","plus")&&has("-","−","subtract","minus")&&has("*","×","multiply","times")&&has("/","÷","divide")&&has("=","equals","calculate");
  const calculatorOnly=calculator&&(!Array.isArray(e.records)||e.records.length<2)&&headings.every(h=>/\bcalculator\b/i.test(h));
  const tableSensitive=/\b(?:password|token|credential|secret|medical|patient|bank|credit card|salary|social security|email|phone|account number)\b/i;
  const rawColumns=Array.isArray(e.tableColumns)?e.tableColumns:[];
  const columns=rawColumns.map(c=>({label:bounded(c?.label,61),sortable:c?.sortable===true}));
  const tableColumns=columns.length>=2&&columns.length<=8&&columns.every(c=>c.label&&c.label.length<=60&&!tableSensitive.test(c.label)&&!/https?:|@|[<>]/i.test(c.label))&&new Set(columns.map(c=>c.label)).size===columns.length&&columns.filter(c=>c.sortable).length>=2&&!tableSensitive.test(bounded(e.title))?columns:[];
  const tableOnly=tableColumns.length>0&&/\btable\b/i.test(bounded(e.title))&&(!Array.isArray(e.records)||e.records.length<2)&&headings.every(h=>/\btable\b/i.test(h));
  // Require a visible native control or a clearly labeled video-player
  // interface with explicit playback controls, not a video brand or metadata.
  const customVideo=Number.isInteger(e.visibleVideoCount)&&e.visibleVideoCount>0&&e.visibleVideoCount<=80&&
    Number.isInteger(e.videoSeekCount)&&e.videoSeekCount>0&&e.videoSeekCount<=80&&controls.some(c=>/^(?:play|play video|pause|pause video)$/i.test(c))&&
    controls.some(c=>/^(?:(?:enable|disable) captions|captions|mute|unmute|settings|enter fullscreen|exit fullscreen)$/i.test(c));
  const videoMeasure=box=>box&&[box.width,box.left,box.top,box.viewport].every(Number.isInteger)&&box.width>=160&&box.width<=1440&&(box.height===null||Number.isInteger(box.height)&&box.height>=90&&box.height<=900)&&box.viewport>=320&&box.viewport<=2000&&box.left>=0&&box.left+box.width<=box.viewport+2&&box.top>=0&&box.top<=600?{width:box.width,height:box.height,left:box.left,top:box.top,viewport:box.viewport}:null;
  const videoGeometry=customVideo?{desktop:videoMeasure(e.videoGeometry?.desktop),mobile:videoMeasure(e.videoGeometry?.mobile)}:null;
  const focusedVideo=Boolean(customVideo&&videoGeometry?.desktop&&videoGeometry?.mobile&&[videoGeometry.desktop,videoGeometry.mobile].every(b=>Math.abs(b.left-(b.viewport-b.width)/2)<=2)&&videoGeometry.mobile.left<=60&&videoGeometry.mobile.width<=videoGeometry.desktop.width&&headings.length<=2&&(!Array.isArray(e.records)||e.records.length<2)&&/\bvideo player\b/i.test([bounded(e.title),...headings].join(" ")));
  const videoPlayer=customVideo||(Number.isInteger(e.videoPlayerCount)&&e.videoPlayerCount>0&&e.videoPlayerCount<=80)||(/\bvideo player\b/i.test([bounded(e.title),...headings].join(" "))&&controls.some(c=>/^(?:play|play video)$/i.test(c))&&controls.some(c=>/^(?:pause|pause video|captions|seek)$/i.test(c)));
  const documents=Number.isInteger(e.documentEditorCount)&&e.documentEditorCount>0&&e.documentEditorCount<=80&&
    /\b(?:document|page|block) editor\b/i.test([bounded(e.title),...headings].join(" "))&&
    controls.some(c=>/^(?:new|add|create) (?:a )?(?:child |root )?page$/i.test(c))&&
    controls.some(c=>/^(?:new|add|insert) (?:a )?(?:paragraph |heading |checklist )?block$/i.test(c))&&
    !sensitiveChecklist.test([bounded(e.title),...headings].join(" "));
  const chat=Number.isInteger(e.chatComposerCount)&&e.chatComposerCount>0&&e.chatComposerCount<=60&&Number.isInteger(e.chatChannelCount)&&e.chatChannelCount>0&&e.chatChannelCount<=60&&e.chatNav===true&&/\b(?:chat|messaging|channels?)\b/i.test([bounded(e.title),...headings].join(" "))&&!sensitiveChecklist.test(bounded(e.title));
  const chatMeasure=b=>b&&[b.mainX,b.mainWidth,b.sidebarWidth,b.viewport].every(Number.isInteger)&&b.viewport>=320&&b.viewport<=2000&&b.mainX>=0&&b.mainWidth>=160&&b.mainX+b.mainWidth<=b.viewport+2&&b.sidebarWidth>=0&&b.sidebarWidth<=600?{mainX:b.mainX,mainWidth:b.mainWidth,sidebarWidth:b.sidebarWidth,sidebarVisible:b.sidebarVisible===true,mainBackground:colorHex(b.mainBackground),mainText:colorHex(b.mainBackground)?readable(colorHex(b.mainBackground),colorHex(b.mainText)||'#fff'):null,sidebarBackground:colorHex(b.sidebarBackground),sidebarText:colorHex(b.sidebarBackground)?readable(colorHex(b.sidebarBackground),colorHex(b.sidebarText)||'#fff'):null}:null;
  const chatGeometry=chat?{desktop:chatMeasure(e.chatGeometry?.desktop),mobile:chatMeasure(e.chatGeometry?.mobile)}:null;
  const blockEditor=!documents&&!chat&&Number.isInteger(e.blockEditorCount)&&e.blockEditorCount>=2&&e.blockEditorCount<=80&&e.blockToolMenu===true&&/\beditor\b/i.test(bounded(e.title))&&!sensitiveChecklist.test(bounded(e.title));
  const blockMeasure=b=>b&&[b.viewport,b.left,b.width,b.top].every(Number.isInteger)&&b.viewport>=320&&b.viewport<=2000&&b.width>=160&&b.width<=1440&&b.left>=0&&b.left+b.width<=b.viewport+2&&b.top>=0&&b.top<=600&&Math.abs(b.left-(b.viewport-b.width)/2)<=3?{viewport:b.viewport,left:b.left,width:b.width,top:b.top}:null;
  const blockEditorGeometry=blockEditor?{desktop:blockMeasure(e.blockEditorGeometry?.desktop),mobile:blockMeasure(e.blockEditorGeometry?.mobile)}:null;
  const localAudio=e.localAudioImport===true&&!videoPlayer&&!documents&&!chat&&!blockEditor&&/\b(?:audio|music) player\b/i.test(bounded(e.title))&&!sensitiveChecklist.test(bounded(e.title));
  const audioMeasure=b=>{const m=blockMeasure(b);return m?{...m,background:colorHex(b.background),text:colorHex(b.background)?readable(colorHex(b.background),colorHex(b.text)||"#fff"):null}:null;};
  const audioGeometry=localAudio?{desktop:audioMeasure(e.audioGeometry?.desktop),mobile:audioMeasure(e.audioGeometry?.mobile)}:null;
  const ride=e.rideForm===true&&!localAudio&&!videoPlayer&&!documents&&!chat&&!blockEditor&&!sensitiveChecklist.test(bounded(e.title))&&/^(?:find (?:a )?trip|book (?:a )?ride|plan (?:a )?(?:ride|trip)|ride planner|request (?:a )?ride)$/i.test(bounded(e.title))&&!(e.interfaceLimits?.credentialFields>0);
  const rideMeasure=b=>{const m=audioMeasure(b);return m?m:null;};
  const rideGeometry=ride?{desktop:rideMeasure(e.rideGeometry?.desktop),mobile:rideMeasure(e.rideGeometry?.mobile)}:null;
  const rawRange=e.nativeRange,rangeIntent=/^(?:native )?(?:range|slider)(?: (?:input|control))?(?: (?:example|demo))?$/i;
  const validRangeNumber=n=>typeof n==="number"&&Number.isFinite(n)&&Math.abs(n*1000-Math.round(n*1000))<1e-7;
  const rangeTicks=rawRange?(rawRange.max-rawRange.min)/rawRange.step:NaN;
  const nativeRange=rawRange&&rangeIntent.test(bounded(e.title))&&e.interfaceLimits?.rangeControls===1&&
    !["credentialFields","remoteForms","fileInputs","selectionControls","editableRegions","embeddedFrames","customCanvas","unmappedDisclosures","unmappedTabGroups"].some(k=>e.interfaceLimits?.[k]>0)&&!controls.length&&headings.every(h=>rangeIntent.test(h))&&!signals.some(x=>/\b(?:FAQ|convert|converter|conversion)\b|frequently asked questions/i.test(x))&&
    typeof rawRange.label==="string"&&rawRange.label===bounded(rawRange.label,80)&&rawRange.label&&!/[0-9]/.test(rawRange.label)&&!sensitiveChecklist.test(rawRange.label)&&!/\b(?:salary|income|bank|balance|token|credential|secret|patient|personal)\b|https?:|@|[<>]/i.test(rawRange.label)&&
    [rawRange.min,rawRange.max,rawRange.step].every(validRangeNumber)&&rawRange.min>=-1000&&rawRange.max<=1000&&rawRange.step>0&&rangeTicks>=2&&rangeTicks<=1000&&Math.abs(rangeTicks-Math.round(rangeTicks))<1e-8&&
    Number.isInteger(rawRange.width)&&rawRange.width>=80&&rawRange.width<=1440&&!ride&&!localAudio&&!calculator&&!tableColumns.length&&!documents&&!videoPlayer&&!chat&&!blockEditor&&!tabs.length&&!(e.checklist?.length>0)&&!(e.disclosures?.length>0)&&!(e.records?.length>0)&&!(e.routes?.length>0)&&!e.landing
    ?{label:rawRange.label,min:rawRange.min,max:rawRange.max,step:rawRange.step,width:rawRange.width}:null;
  const rawSelect=e.nativeSelect,selectIntent=/^(?:native )?(?:select|dropdown)(?: (?:menu|control))?(?: (?:example|demo))?$/i;
  const nativeSelect=rawSelect&&selectIntent.test(bounded(e.title))&&e.interfaceLimits?.selectionControls===1&&
    !["rangeControls","credentialFields","remoteForms","fileInputs","editableRegions","embeddedFrames","customCanvas","unmappedDisclosures","unmappedTabGroups"].some(k=>e.interfaceLimits?.[k]>0)&&!controls.length&&headings.every(h=>selectIntent.test(h))&&!signals.some(x=>/\b(?:FAQ|convert|converter|conversion)\b|frequently asked questions/i.test(x))&&
    typeof rawSelect.label==="string"&&rawSelect.label===bounded(rawSelect.label,80)&&/\b(?:select|dropdown)\b/i.test(rawSelect.label)&&!/[0-9]/.test(rawSelect.label)&&!sensitiveChecklist.test(rawSelect.label)&&!/\b(?:salary|income|bank|balance|token|credential|secret|patient|personal)\b|https?:|@|[<>]/i.test(rawSelect.label)&&
    Number.isInteger(rawSelect.count)&&rawSelect.count>=2&&rawSelect.count<=20&&Array.isArray(rawSelect.disabled)&&rawSelect.disabled.length<=rawSelect.count-2&&new Set(rawSelect.disabled).size===rawSelect.disabled.length&&rawSelect.disabled.every(i=>Number.isInteger(i)&&i>=0&&i<rawSelect.count)&&
    Number.isInteger(rawSelect.width)&&rawSelect.width>=48&&rawSelect.width<=1440&&Number.isInteger(rawSelect.height)&&rawSelect.height>=16&&rawSelect.height<=64&&!ride&&!localAudio&&!calculator&&!tableColumns.length&&!documents&&!videoPlayer&&!chat&&!blockEditor&&!tabs.length&&!(e.checklist?.length>0)&&!(e.disclosures?.length>0)&&!(e.records?.length>0)&&!(e.routes?.length>0)&&!e.landing
    ?{label:rawSelect.label,count:rawSelect.count,disabled:[...rawSelect.disabled].sort((a,b)=>a-b),width:rawSelect.width,height:rawSelect.height}:null;
  const utilityOnly=Boolean(nativeRange)||Boolean(nativeSelect)||ride||localAudio||calculatorOnly||tableOnly||documents||focusedVideo||chat||blockEditor;
  const statusLabels=headings.map(h=>h.toLowerCase().replace(/\s*\(\d+\)\s*$/,"").trim());
  const kanban=!utilityOnly&&/\b(?:kanban|task board)\b/i.test([bounded(e.title),...headings].join(" "))&&
    statusLabels.some(h=>/^(?:to[ -]?do|backlog)$/.test(h))&&statusLabels.includes("in progress")&&statusLabels.some(h=>/^(?:done|completed)$/.test(h))&&
    (e.taskEntry===true||controls.some(c=>/^\+?\s*(?:add|create|new)\s+(?:new\s+)?(?:task|card)$/i.test(c)));

  const boardMeasure=value=>value&&Number.isInteger(value.width)&&value.width>=100&&value.width<=1200&&Number.isInteger(value.gap)&&value.gap>=0&&value.gap<=60&&Number.isInteger(value.left)&&value.left>=0&&value.left<=120&&["row","scroll","stack"].includes(value.mode)?{width:value.width,gap:value.gap,mode:value.mode,left:value.left}:null;
  const boardGeometry=kanban?{desktop:boardMeasure(e.boardGeometry?.desktop),mobile:boardMeasure(e.boardGeometry?.mobile)}:null;
  const scores = Object.entries(profiles).filter(([k]) => k !== "content").map(([k, p]) => ({profile:k,score:signals.filter(s => p.pattern.test(s)).length})).sort((a,b) => b.score - a.score);
  // A clearly titled standalone tab example is content, not a task board
  // merely because a documentation navigation mentions projects or tasks.
  const standaloneTabs=tabs.length&&/\btabs?\b/i.test(bounded(e.title))&&!Object.entries(profiles).some(([key,p])=>key!=="content"&&p.pattern.test(bounded(e.title)));
  const standaloneTable=tableColumns.length&&/\btable\b/i.test(bounded(e.title))&&!Object.entries(profiles).some(([key,p])=>key!=="content"&&p.pattern.test(bounded(e.title)));
  const faqIntent=metadataSignals(e.metadata).includes("FAQ")||signals.some(s=>/frequently asked questions|\bFAQ\b/i.test(s));
  const genericDisclosureIntent=/\b(?:accordion|disclosures?)\b/i.test(bounded(e.title));
  const disclosureLabels=[...new Set(strings(e.disclosures,8))];
  const disclosures=(faqIntent||genericDisclosureIntent)&&Array.isArray(e.disclosures)&&disclosureLabels.length===e.disclosures.length&&disclosureLabels.length>=2&&disclosureLabels.every(x=>x.length<=120&&!sensitiveChecklist.test(x)&&!/https?:|@|[<>]/i.test(x))&&!sensitiveChecklist.test(bounded(e.title))?disclosureLabels:[];
  const genericDisclosure=genericDisclosureIntent&&!faqIntent&&disclosures.length>0;
  const disclosureExclusive=genericDisclosure&&e.disclosureExclusive===true;
  const faq=faqIntent||genericDisclosure;
  const focusedDisclosure=genericDisclosure&&!utilityOnly&&!kanban&&!tabs.length&&!tableColumns.length&&!calculator&&!videoPlayer&&!(e.records?.length>0)&&!(e.checklist?.length>0)&&!(e.routes?.length>0)&&!e.landing&&/^(?:accordion|disclosures?)(?: (?:example|demo))?$/i.test(bounded(e.title));
  const focusedTabs=tabOrientation==="vertical"&&standaloneTabIntent&&!utilityOnly&&!kanban&&!tableColumns.length&&!calculator&&!videoPlayer&&!faq&&!(e.records?.length>0)&&!(e.checklist?.length>0)&&!(e.routes?.length>0)&&!e.landing;
  const effectiveUtility=utilityOnly||focusedDisclosure||focusedTabs;
  // A dedicated disclosure example should not become a task dashboard merely because the
  // documentation header contains project or workspace navigation words.
  const standaloneDisclosure=disclosures.length&&(genericDisclosureIntent||/\bFAQ\b|frequently asked questions/i.test(bounded(e.title)))&&!Object.entries(profiles).some(([key,p])=>key!=="content"&&p.pattern.test(bounded(e.title)));
  const profile = utilityOnly||standaloneDisclosure||focusedTabs?"content":kanban?"workspace":decision && Object.hasOwn(profiles,decision.profile) ? decision.profile : standaloneTabs||standaloneTable?"content":scores[0].score ? scores[0].profile : "content";
  const taskList=!kanban&&profile==="workspace"&&e.taskEntry===true&&[bounded(e.title),...headings,...controls].some(x=>profiles.workspace.pattern.test(x));
  const capabilities = (effectiveUtility?[]:profiles[profile].capabilities).map(([id,label,pattern]) => {
    const hits = (kanban?["Kanban task board","Add task","To do","In progress","Done"]:signals).filter(s => pattern.test(s)).slice(0,4);
    return {id,label,basis:hits.length ? "observed-signal" : "inferred",evidence:hits,implementation:"planned-local"};
  });
  if(kanban)capabilities.push({id:"kanban-board",label:"Empty local Kanban board with card movement, description, priority, labels and search",basis:"observed-signal",evidence:["Visible To Do, In Progress and Done headings and task/card creation control"],implementation:"planned-local"});
  if(taskList)capabilities.push({id:"task-list",label:"Empty local task list, completion filters and bulk actions",basis:"observed-signal",evidence:["Visible task-entry control; local completion workflow inferred"],implementation:"planned-local"});
  capabilities.push({id:"external",label:"Private APIs, accounts, licensed catalogs and live transactions",basis:"inferred",evidence:[],implementation:"unavailable"});
  const routes=!ride&&!localAudio&&!documents&&!chat&&!blockEditor&&Array.isArray(e.routes)?e.routes.slice(0,2).filter(r=>r.status==="observed").map((r,index)=>{
    const label=bounded(r.label,120)||"Section "+(index+1),path=typeof r.path==="string"&&/^\/[a-z0-9/_.-]{1,200}$/i.test(r.path)?r.path:"";
    const records=Array.isArray(r.records)?r.records.slice(0,20).map(x=>({label:bounded(x?.label,120),group:bounded(x?.group,80)})).filter((x,i,a)=>x.label&&!/https?:|@|[<>]/i.test(x.label+" "+x.group)&&!sensitiveChecklist.test(x.label+" "+x.group)&&a.findIndex(y=>y.label===x.label&&y.group===x.group)===i):[];
    return {id:"route-"+index,label,path,title:bounded(r.title)||label,headings:strings(r.headings,20),records};
  }):[];
  if(routes.length)capabilities.push({id:"route-navigation",label:"Local navigation between observed pages",basis:"observed-signal",evidence:routes.map(r=>r.label),implementation:"planned-local"});
  if(routes.some(r=>r.records.length))capabilities.push({id:"route-collection",label:"Search and save observed labels on secondary pages",basis:"observed-signal",evidence:routes.filter(r=>r.records.length).map(r=>r.label),implementation:"planned-local"});
  const metadata=metadataSignals(e.metadata);
  if(disclosures.length)capabilities.push({id:"disclosure-labels",label:disclosureExclusive?"Expand one observed disclosure topic at a time (labels only)":genericDisclosure?"Expand and collapse observed disclosure topics independently (labels only)":"Expand and collapse observed FAQ topics independently (labels only)",basis:"observed-signal",evidence:disclosures.slice(0,4),implementation:"planned-local"});
  const sortable=!effectiveUtility&&(metadata.includes("list")||signals.some(s=>/\bsort(?:ing)?\b|order by/i.test(s)));
  if(sortable)capabilities.push({id:"sort",label:"Sort local collection",basis:"observed-signal",evidence:["Sort control or collection schema signal"],implementation:"planned-local"});
  if(faq)capabilities.push({id:"faq",label:genericDisclosure?"Local expandable disclosure topics":"Local expandable help",basis:"observed-signal",evidence:[genericDisclosure?"Explicit public disclosure controls":"FAQ interface or public schema signal"],implementation:"planned-local"});
  // Infer a bounded, standalone utility only when its conversion intent and
  // both named units are visible. Never infer source formulas or services.
  const conversionLabels=[bounded(e.title),...headings,...controls].filter(Boolean);
  const conversionText=conversionLabels.join(" ");
  const conversions=[];
  if(/\b(convert|converter|conversion)\b/i.test(conversionText)){
    for(const [kind,a,b] of [["temperature",/\b(celsius|centigrade)\b|°C\b/i,/\bfahrenheit\b|°F\b/i],["distance",/\b(kilometers?|kilometres?|km)\b/i,/\b(miles?|mi)\b/i],["mass",/\b(kilograms?|kg)\b/i,/\b(pounds?|lbs?)\b/i]]){
      if(a.test(conversionText)&&b.test(conversionText)){
        conversions.push(kind);
        capabilities.push({id:"convert-"+kind,label:"Local "+kind+" unit conversion",basis:"observed-signal",evidence:conversionLabels.filter(x=>a.test(x)||b.test(x)||/convert/i.test(x)).slice(0,4),implementation:"planned-local"});
      }
    }
  }
  // Checklist evidence is independently validated and never inherits checked state.
  const checklistLabels=[...new Set(strings(e.checklist,12).filter(x=>x.length<=100&&!sensitiveChecklist.test(x)&&!/https?:|@|[<>]/i.test(x)))];
  const checklist=!sensitiveChecklist.test([bounded(e.title),...headings].join(" "))&&checklistLabels.length>=2?checklistLabels:[];
  if(checklist.length)capabilities.push({id:"checklist",label:"Local checklist completion and reset",basis:"observed-signal",evidence:checklist.slice(0,4),implementation:"planned-local"});
  if(documents)capabilities.push({id:"document-workspace",label:"Independent nested pages, editing, ordering and local checklist blocks",basis:"observed-signal",evidence:["Visible editable region and explicit page and block controls; source document content not imported"],implementation:"planned-local"});
  if(ride)capabilities.push({id:"ride-planner",label:"Independent synthetic pickup/drop-off, vehicle quotes and simulated trip lifecycle",basis:"observed-signal",evidence:["Two visible location fields and explicit trip heading; local fare and lifecycle inferred, not source routing"],implementation:"planned-local"});
  if(localAudio)capabilities.push({id:"local-audio",label:"Local user-selected audio file playback, queue, seek, volume, repeat and shuffle",basis:"observed-signal",evidence:["Audio element with audio-only file chooser and visible playback controls"],implementation:"planned-local"});
  if(blockEditor)capabilities.push({id:'block-editor',label:'Local editable text, heading and checklist blocks, creation, ordering and JSON output',basis:'observed-signal',evidence:['Multiple editable regions and visible block toolbox; original document contents are not imported'],implementation:'planned-local'});
  if(chat)capabilities.push({id:'local-chat',label:'Local channels, messages and message search',basis:'observed-signal',evidence:['Visible message composer and channel creation navigation; no source messages, contacts or accounts imported'],implementation:'planned-local'});
  if(videoPlayer)capabilities.push({id:"video-player",label:"Independent silent sample video playback, seeking, speed, captions and queue",basis:"observed-signal",evidence:["Visible native video controls or video element with independently visible playback and seek controls; original media not imported"],implementation:"planned-local"});
  if(calculator)capabilities.push({id:"calculator",label:"Local basic arithmetic keypad",basis:"observed-signal",evidence:["Visible calculator title, digits, arithmetic operators and equals"],implementation:"planned-local"});
  if(tableColumns.length)capabilities.push({id:"table",label:"Independent sortable data table (synthetic rows)",basis:"observed-signal",evidence:tableColumns.filter(c=>c.sortable).map(c=>c.label),implementation:"planned-local"});
  if(nativeSelect)capabilities.push({id:"native-select",label:"Independent native selection menu with synthetic choices",basis:"observed-signal",evidence:[nativeSelect.label],implementation:"planned-local"});
  if(nativeRange)capabilities.push({id:"native-range",label:"Independent native slider with observed public bounds and step",basis:"observed-signal",evidence:[nativeRange.label],implementation:"planned-local"});
  if(tabs.length)capabilities.push({id:"tabs",label:"Local accessible tab switching (labels only)",basis:"observed-signal",evidence:tabs.slice(0,4),implementation:"planned-local"});
  const interfaceLimits=Object.entries({credentialFields:"Credentials and sign-in fields",fileInputs:"File upload controls",remoteForms:"Source form submission / validation",embeddedFrames:"Embedded services",customCanvas:"Canvas elements (drawing unobserved)",editableRegions:"Custom editors",unmappedTabGroups:"Other tab groups",unmappedDisclosures:"Source disclosure or accordion controls",selectionControls:"Source selection menus, listboxes or radio controls",rangeControls:"Source range or numeric controls"}).flatMap(([id,label])=>{
    const count=(id==="rangeControls"&&nativeRange||id==="selectionControls"&&nativeSelect)?e.interfaceLimits[id]-1:e.interfaceLimits?.[id];
    return Number.isInteger(count)&&count>0&&count<=80?[{id,label,count,status:"source-behavior-not-reconstructed"}]:[];
  });
  if(nativeSelect)interfaceLimits.push({id:"nativeSelectOriginal",label:"Original selection options, initial state and source actions",count:1,status:"source-behavior-not-reconstructed"});
  if(ride)interfaceLimits.push({id:"rideExternal",label:"Real geolocation, routing, source fare rules, dispatch, driver identity, OTP, payment and remote trip history",count:1,status:"source-behavior-not-reconstructed"});
  if(localAudio)interfaceLimits.push({id:"localAudioOther",label:"Source appearance, mini-player, theme customization, remote catalog and source file storage",count:1,status:"source-behavior-not-reconstructed"});
  if(blockEditor)interfaceLimits.push({id:'blockEditorOther',label:'Source rich-text formatting, other block types, embedded media, exact editor commands and source storage',count:1,status:'source-behavior-not-reconstructed'});
  if(chat)interfaceLimits.push({id:"chatExternal",label:"Source direct messages, attachments, identities, member presence and remote message delivery",count:1,status:"source-behavior-not-reconstructed"});
  if(kanban){
    const unmapped=controls.filter(c=>/^\+?\s*(?:(?:new|add|delete|rename|create) (?:a )?(?:board|column)\b|undo$|redo$|import$|export$)/i.test(c)).length;
    if(unmapped)interfaceLimits.push({id:"boardManagement",label:"Source board/column management, history or import/export controls",count:unmapped,status:"source-behavior-not-reconstructed"});
  }
  const records=Array.isArray(e.records)?e.records.slice(0,40).map(r=>({label:bounded(r?.label,200),group:bounded(r?.group,100)})).filter((r,i,a)=>r.label&&a.findIndex(x=>x.label===r.label)===i):[];
  const productRecords=Array.isArray(e.productRecords)?e.productRecords.slice(0,40).map(r=>({label:bounded(r?.label,200),group:bounded(r?.group,100)})).filter((r,i,a)=>r.label&&!/https?:|@|[<>]/i.test(r.label)&&a.findIndex(x=>x.label===r.label)===i).map(r=>({...r,demoPrice:10+Array.from(r.label).reduce((sum,c)=>(sum*31+c.codePointAt(0))%81,0)})):[];
  // Presentation is independent of model classification. A source landing
  // page needs its own navigation and hero hierarchy, not a dashboard template.
  const landingSensitive=/\b(?:login|sign[ -]?in|sign[ -]?up|password|account|payment|checkout|credit card|consent|terms|privacy|subscribe|email|phone number|address|medical|patient|insurance|i agree|opt[ -]?in|agree to|authorize)\b|(?:\+?\d[ .()-]*){8,}/i;
  const landingLabel=(v,max)=>{const x=bounded(v,max);return x&&!/https?:|@|[<>]/i.test(x)&&!landingSensitive.test(x)?x:"";};
  const navLabels=[...new Set(strings(e.landing?.navigation,14).map(x=>landingLabel(x,48)).filter(Boolean))];
  let rasterCount=0;
  const blocks=Array.isArray(e.landing?.blocks)?e.landing.blocks.slice(0,8).map(b=>({title:landingLabel(b?.title,100),editorial:b?.editorial===true,description:landingLabel(b?.description,150),actions:strings(b?.actions,4).map(x=>landingLabel(x,70)).filter(Boolean),media:b?.media===true,raster:rasterCount<MAX_RASTER_COUNT&&b?.media===true&&rasterData(b?.raster)?(rasterCount++,b.raster):null,
    height:number(b?.box?.height,60,900,450),padding:{top:number(b?.padding?.top,0,100,40),left:number(b?.padding?.left,0,120,28),right:number(b?.padding?.right,0,120,28)},captionSize:number(b?.captionSize,12,36,20),wide:number(b?.box?.width,0,2000,0)>=850,fontSize:number(b?.fontSize,14,100,48),weight:number(b?.weight,400,800,700),align:b?.align==="center"?"center":"left",background:colorHex(b?.background),textColor:colorHex(b?.textColor),accent:colorHex(b?.accent),buttonBackground:colorHex(b?.buttonBackground),secondaryAccent:colorHex(b?.secondaryAccent)})).filter(b=>b.title&&(b.actions.length||b.description||b.editorial)):[];
  const rawGeometry=e.landing?.geometry;
  const measuredGeometry=blocks.length===e.landing?.blocks?.length?pageGeometry(rawGeometry,e.landing.blocks,rawGeometry?.viewport):null;
  const safeTarget=x=>Number.isInteger(x)&&x>=0&&x<blocks.length?x:null;
  // Only preserve indexed edges when filtering did not shift labels or panels.
  const sameBlocks=blocks.length===e.landing?.blocks?.length;
  for(const [i,b] of blocks.entries())b.actionTargets=sameBlocks&&b.actions.length===e.landing.blocks[i].actions?.length?b.actions.map((_,j)=>safeTarget(e.landing.blocks[i].actionTargets?.[j])):b.actions.map(()=>null);
  const navTargets=sameBlocks&&navLabels.length===e.landing?.navigation?.length?navLabels.map((_,i)=>safeTarget(e.landing.navTargets?.[i])):navLabels.map(()=>null);
  const landing=!ride&&!localAudio&&!documents&&!chat&&!blockEditor&&navLabels.length>=3&&blocks.length>=2?{navigation:navLabels,navTargets,blocks,geometry:measuredGeometry,navBackground:colorHex(rawGeometry?.background),navText:colorHex(rawGeometry?.textColor)}:null;
  if(landing&&profile==="commerce"&&!productRecords.length){
    for(const b of blocks)if(b.actions.some(a=>/\b(?:shop|buy)\b/i.test(a)))productRecords.push({label:b.title,group:"Observed product family",demoPrice:10+Array.from(b.title).reduce((sum,c)=>(sum*31+c.codePointAt(0))%81,0)});
  }
  const sourceProducts=profile==="commerce"&&(productRecords.length>=2||Boolean(landing&&productRecords.length));
  const rawCatalog=e.catalogControls;
  const catalogCategories=Array.isArray(rawCatalog?.categories)?rawCatalog.categories.slice(0,12).map(x=>bounded(x,51)):[];
  const catalogCategoryOK=x=>x.length<=50&&/^[\p{L}][\p{L} &'-]*$/u.test(x)&&!sensitiveChecklist.test(x);
  const catalogPx=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max?n:null;
  const catalogMeasure=b=>b&&[b.viewport,b.left,b.width,b.top,b.sidebar,b.gap,b.columns,b.cardGap,b.imageHeight].every(Number.isInteger)&&b.viewport>=320&&b.viewport<=2000&&b.left>=0&&b.width>=280&&b.width<=1440&&b.left+b.width<=b.viewport+2&&Math.abs(b.left-(b.viewport-b.width)/2)<=3&&b.top>=0&&b.top<=20000&&b.sidebar>=0&&b.sidebar<=400&&b.gap>=0&&b.gap<=80&&b.width-b.sidebar-b.gap>=240&&b.columns>=1&&b.columns<=4&&b.cardGap>=0&&b.cardGap<=60&&b.imageHeight>=0&&b.imageHeight<=600?{viewport:b.viewport,left:b.left,width:b.width,top:b.top,sidebar:b.sidebar,gap:b.gap,columns:b.columns,cardGap:b.cardGap,imageHeight:b.imageHeight,surface:colorHex(b.surface),surfaceText:colorHex(b.surface)?readable(colorHex(b.surface),colorHex(b.surfaceText)||"#141414"):null,accent:colorHex(b.accent),accentText:colorHex(b.accent)?readable(colorHex(b.accent),colorHex(b.accentText)||"#ffffff"):null,referenceAccentText:colorHex(b.accentText),referenceSurfaceText:colorHex(b.surfaceText),navBackground:colorHex(b.navBackground),navText:colorHex(b.navBackground)?readable(colorHex(b.navBackground),colorHex(b.navText)||"#141414"):null,referenceNavText:colorHex(b.navText),
    filterHeight:catalogPx(b.filterHeight,100,1500),cardHeight:catalogPx(b.cardHeight,100,900),layoutOffset:catalogPx(b.layoutOffset,0,600),toolbarHeight:catalogPx(b.toolbarHeight,0,500),verticalGap:catalogPx(b.verticalGap,0,100),categoryTop:catalogPx(b.categoryTop,0,20000),categoryHeight:catalogPx(b.categoryHeight,40,700),heroTop:catalogPx(b.heroTop,0,400),heroHeight:catalogPx(b.heroHeight,100,1200)}:null;
  const catalogGeometry={desktop:catalogMeasure(e.catalogGeometry?.desktop),mobile:catalogMeasure(e.catalogGeometry?.mobile)};
  // This dedicated renderer preserves the observed catalog and layout rather
  // than silently dropping any additional independently supported module.
  // Other combinations keep the existing composable renderer.
  const catalog=sourceProducts&&productRecords.length>=3&&catalogCategories.length>=2&&catalogCategories.length===rawCatalog?.categories?.length&&new Set(catalogCategories).size===catalogCategories.length&&catalogCategories.every(catalogCategoryOK)&&productRecords.every(r=>catalogCategories.includes(r.group)&&r.label.length<=120&&!sensitiveChecklist.test(r.label))&&new Set(productRecords.map(r=>r.group)).size>=2&&rawCatalog?.priceCap===true&&rawCatalog?.rating===true&&rawCatalog?.sort===true&&catalogGeometry.desktop&&catalogGeometry.mobile&&catalogGeometry.mobile.sidebar===0&&!(e.interfaceLimits?.credentialFields>0)&&!routes.length&&!utilityOnly&&!videoPlayer&&!calculator&&!tableColumns.length&&!tabs.length&&!faq&&!checklist.length&&!conversions.length;
  const catalogInsertBefore=catalog&&landing&&blocks.length===e.landing.blocks.length?(()=>{const index=e.landing.blocks.findIndex(b=>Number.isFinite(b?.box?.y)&&b.box.y>=catalogGeometry.desktop.top);return index<0?blocks.length:index;})():0;
  if(catalog){
    for(const r of productRecords)r.demoRating=30+Array.from(r.label).reduce((sum,c)=>(sum*37+c.codePointAt(0))%21,0);
    capabilities.push({id:"catalog-filters",label:"Independent category, synthetic price and rating filters, price/name/rating sort and local cart drawer",basis:"observed-signal",evidence:["Visible filters and repeated add-to-cart cards with matching category labels; source scores and prices not recovered"],implementation:"planned-local"});
    const i=capabilities.findIndex(c=>c.id==="sort");if(i>=0)capabilities.splice(i,1);
    interfaceLimits.push({id:"catalogExternal",label:"Source photos, actual prices and ratings, variants, inventory, real checkout and source backend",count:1,status:"source-behavior-not-reconstructed"});
  }
  const collection=sourceProducts?productRecords:records;
  if(sourceProducts)capabilities.push({id:"observed-catalog",label:"Shop observed product labels with independent demo prices",basis:"observed-signal",evidence:productRecords.slice(0,4).map(r=>r.label),implementation:"planned-local"});
  const groups=[...new Set(records.map(r=>r.group).filter(Boolean))];
  const grouped=!effectiveUtility&&profile==="content"&&groups.length>=2;
  const paginated=!catalog&&!effectiveUtility&&(profile==="content"||sourceProducts)&&collection.length>6;
  const detailView=!catalog&&!effectiveUtility&&(profile==="content"||sourceProducts)&&collection.length>=2;
  if(grouped)capabilities.push({id:"group-filter",label:"Filter by observed collection sections",basis:"observed-signal",evidence:groups.slice(0,6),implementation:"planned-local"});
  if(paginated)capabilities.push({id:"pagination",label:"Browse collection pages",basis:"inferred",evidence:["Multiple visible collection headings"],implementation:"planned-local"});
  if(detailView)capabilities.push({id:"record-detail",label:"Open local collection item",basis:"inferred",evidence:["Visible semantic collection headings"],implementation:"planned-local"});
  const metadataOnly=profile==="content"&&!headings.length&&records.length<2&&metadata.length>0;
  const displayHeadings=kanban?["To do","In progress","Done"]:metadataOnly?metadata.map((x,i)=>"Demo "+x+" "+(i+1)):profile==="content"&&records.length>=2?records.map(r=>r.label):headings;
  const available=nativeSelect?["native-select"]:nativeRange?["native-range"]:ride?["ride"]:localAudio?["local-audio"]:[...(!effectiveUtility?["collection"]:[]),...(documents?["documents"]:[]),...(blockEditor?["block-editor"]:[]),...(chat?["chat"]:[]),...(videoPlayer?["video"]:[]),...(calculator?["calculator"]:[]),...(tableColumns.length?["table"]:[]),...(conversions.length?["conversion"]:[]),...(checklist.length?["checklist"]:[]),...(tabs.length?["tabs"]:[]),...(faq?["help"]:[])];
  // If no model is used, place an explicitly titled utility first.
  const title=bounded(e.title)||headings[0]||"";
  const primary=nativeSelect?"native-select":nativeRange?"native-range":ride?"ride":localAudio?"local-audio":chat?"chat":documents?"documents":blockEditor?"block-editor":focusedVideo?"video":videoPlayer&&/\bvideo player\b/i.test(title)?"video":calculator&&(calculatorOnly||/\bcalculator\b/i.test(title))?"calculator":tableColumns.length&&/\btable\b/i.test(title)?"table":checklist.length&&/\bcheck[ -]?list\b/i.test(title)?"checklist":conversions.length&&/\b(convert|converter|conversion)\b/i.test(title)?"conversion":tabs.length&&/\btabs?\b/i.test(title)?"tabs":faq&&(genericDisclosure||/\bFAQ\b|frequently asked questions/i.test(title))?"help":"collection";
  const defaultOrder=[primary,...available.filter(x=>x!==primary)];
  const workflowOrder=validWorkflowOrder(decision?.workflowOrder,available)?[...decision.workflowOrder]:defaultOrder;
  const geometry=collectionReference(e);
  const layout=decision?.layout==="list"||(!decision&&(taskList||profile==="content"&&(geometry.desktop===1||geometry.desktop===null&&!e.layout?.grid)))?"list":"grid";
  const collectionColumns=(profile==="content"||sourceProducts)&&collection.length>=3&&layout==="grid"?{desktop:geometry.desktop===null?null:Math.min(4,geometry.desktop),mobile:geometry.mobile===null?null:Math.min(2,geometry.mobile)}:{desktop:null,mobile:null};
  const dark = profile === "music" || profile === "workspace";
  const bg=safeColor(e.colors?.background ?? e.theme?.backgroundColor,dark?"#101312":"#f6f5f1");
  const accent=safeColor(e.colors?.accent,profile==="music"?"#4cda91":"#5b6cf0");
  const fg=readable(bg,safeColor(e.colors?.text ?? e.theme?.textColor,dark?"#f5f5f5":"#151922"));
  const sourcePalette=paletteReference(e),surface=sourcePalette.surface,navigation=sourcePalette.navigation;
  const surfaceText=surface?readable(surface,sourcePalette.surfaceText||fg):fg;
  const navigationText=navigation?readable(navigation,sourcePalette.navigationText||fg):fg;
  if(ride){for(let i=capabilities.length-1;i>=0;i--)if(!["external","ride-planner"].includes(capabilities[i].id))capabilities.splice(i,1);}
  return {version:1,source:url.origin+url.pathname,sourceTitle:ride?"Find a trip":localAudio?"Local audio player":bounded(e.title)||url.hostname,profile,layout,landing:chat?null:landing,boardGeometry,videoGeometry,chatGeometry,blockEditorGeometry,audioGeometry,rideGeometry,catalogGeometry:catalog?catalogGeometry:null,catalogCategories:catalog?catalogCategories:[],catalogHeading:catalog&&catalogCategoryOK(bounded(rawCatalog?.heading,51))?bounded(rawCatalog.heading,50):"Discover products",catalogCategoryHeading:catalog&&catalogCategoryOK(bounded(rawCatalog?.categoryHeading,51))?bounded(rawCatalog.categoryHeading,50):null,catalogInsertBefore,focusedVideo,collectionColumns,collectionReference:geometry,theme:{
    background:bg,text:fg,accent,accentText:readable(accent,sourcePalette.accentText||"#141414"),surface,surfaceText,navigation,navigationText
  },paletteReference:catalog?{...sourcePalette,accent:catalogGeometry.desktop.accent,accentText:catalogGeometry.desktop.referenceAccentText,surface:catalogGeometry.desktop.surface,surfaceText:catalogGeometry.desktop.referenceSurfaceText,navigation:catalogGeometry.desktop.navBackground,navigationText:catalogGeometry.desktop.referenceNavText}:sourcePalette,capabilities,routes,workflowOrder,extensions:ride?{ride:true,localAudio:false,videoPlayer:false,documents:false,blockEditor:false,chat:false,faq:false,disclosures:[],sortable:false,grouped:false,paginated:false,detailView:false,conversions:[],checklist:[],taskList:false,kanban:false,tabs:[],calculator:false,tableColumns:[]}:{ride:false,...(nativeRange?{nativeRange}:{}),...(nativeSelect?{nativeSelect}:{}),...(catalog?{catalog:true}:{}),localAudio,videoPlayer,documents,blockEditor,chat,faq,disclosures,...(genericDisclosure?{disclosureKind:"standalone",...(disclosureExclusive?{disclosureExclusive:true}:{}),...(focusedDisclosure?{focusedDisclosure:true}:{})}:{}),sortable:catalog?false:sortable,grouped,paginated,detailView,conversions,checklist,taskList,kanban,tabs,...(tabOrientation?{tabOrientation}:{}),...(disabledTabIndices.length?{disabledTabIndices}:{}),...(tabWidth!==null?{tabWidth}:{}),...(focusedTabs?{focusedTabs:true}:{}),calculator,tableColumns},interfaceLimits,coverage:{mode:e.coverage?.mode||"static-visible",possibleClientShell:!!e.coverage?.possibleClientShell,sourceInteractionsObserved:false},visual:{...visualTokens(e),...(landing?{navMode:landing.geometry?.sidebar?"sidebar":"top"}:{})},visualReference:visualReference(e),content:{title:ride?"Find a trip":localAudio?"Local audio player":bounded(e.title)||url.hostname,description:ride||localAudio||kanban||documents||chat||blockEditor?"":bounded(e.description ?? e.meta?.description,500),headings:ride||localAudio||documents||chat||blockEditor?[]:displayHeadings,metadataOnly:ride||localAudio||documents||chat||blockEditor?false:metadataOnly,records:ride||localAudio||documents||chat||blockEditor?[]:sourceProducts?productRecords:profile==="content"&&records.length>=2?records:[]}};
}
