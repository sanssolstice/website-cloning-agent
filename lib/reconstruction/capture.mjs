import { lookup } from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import { isIP } from "node:net";
import { chromium } from "playwright";
import {inertObservationMarkup} from "./inert-markup.mjs";
import {isolatedRender} from "./isolated-dynamic.mjs";
import {safeScript,MAX_SCRIPTS,MAX_SCRIPT_BYTES} from "./script-bundle.mjs";
import { summarizeMetadata,captureCoverage } from "./metadata.mjs";
import {SOURCE_BUDGET_MS,SOURCE_BUDGET_ERROR,checkSourceBudget,withSourceBudget} from "./source-budget.mjs";
import {MAX_RASTER_BYTES,MAX_RASTER_COUNT,normalizeRaster} from "./raster.mjs";
import {rootRobotsDecision} from "./benchmark-policy.mjs";
import {pageGeometry} from "./page-geometry.mjs";
const MAX_BYTES=2*1024*1024;
export function publicIPv4(ip){
  if(isIP(ip)!==4)return false;
  const [a,b,c]=ip.split(".").map(Number);
  // Refuse private, link-local, loopback, CGNAT, special-use, reserved and multicast.
  return !(a===0||a===10||a===127||a>=224||(a===100&&b>=64&&b<=127)||(a===169&&b===254)||(a===172&&b>=16&&b<=31)||(a===192&&b===168)||(a===192&&b===0)||(a===192&&b===88&&c===99)||(a===198&&(b===18||b===19||b===51&&c===100))||(a===203&&b===0&&c===113));
}
export function validateUrl(value){
  const u=new URL(value);
  if(!["http:","https:"].includes(u.protocol)||u.username||u.password||(u.port&&u.port!==(u.protocol==="https:"?"443":"80"))||u.hostname.length>253||u.hostname.endsWith(".local")||u.hostname==="localhost")throw Error("Only standard-port public HTTP(S) URLs are permitted.");
  if(u.hostname.startsWith("[")||(isIP(u.hostname)&&!publicIPv4(u.hostname)))throw Error("Private or special-use addresses are not allowed.");
  if(u.search||u.hash)throw Error("Use a public URL without a query string or fragment.");
  return u;
}
async function resolvePublic(host,signal){
  return withSourceBudget(()=>lookup(host,{all:true,family:4}),signal);
}
async function getHtml(url,depth=0,routeRoot=null,resource="html",signal){
  checkSourceBudget(signal);
  if(depth>(routeRoot?1:3))throw Error("Too many redirects.");
  const u=validateUrl(url);
  if(routeRoot&&!(resource==="css"?safeStylesheet(u.href,routeRoot):resource==="script"?safeScript(u.href,routeRoot):resource==="raster"?safeRaster(u.href,routeRoot):safeRoute(u.href,routeRoot)))throw Error("Route redirect not eligible.");
  const addresses=await resolvePublic(u.hostname,signal);
  checkSourceBudget(signal);
  if(!addresses.length||addresses.some(x=>!publicIPv4(x.address)))throw Error("The source does not resolve exclusively to public IPv4 addresses.");
  const address=addresses[0].address;
  const result=await requestPinnedResource(u,address,resource,signal);
  return result.redirect?getHtml(result.redirect,depth+1,routeRoot,resource,signal):result;
}
// Internal transport: production callers must validate URL and DNS above.
// Exported for tests with an owned, loopback-only test HTTP server; never an API.
export async function requestPinnedResource(u,address,resource,signal){
  checkSourceBudget(signal);
  return new Promise((resolve,reject)=>{
    const client=u.protocol==="https:"?https:http;
    const req=client.get(u,{signal,agent:false,family:4,autoSelectFamily:false,lookup:(_host,options,cb)=>{if(options.all)cb(null,[{address,family:4}]);else cb(null,address,4);},headers:{"Accept":resource==="robots"?"text/plain":resource==="css"?"text/css":resource==="script"?"application/javascript,text/javascript":resource==="raster"?"image/png,image/jpeg":"text/html,application/xhtml+xml","Accept-Encoding":"identity","User-Agent":"ReconstructionLab/0.2 (educational prototype)"},timeout:10000},res=>{
      res.on("error",reject);
      if(res.statusCode>=300&&res.statusCode<400&&res.headers.location){res.destroy();if(resource==="script"||resource==="raster"){reject(Error(resource==="script"?"Script redirects are not allowed.":"Image redirects are not allowed."));return;}try{resolve({redirect:new URL(res.headers.location,u).href});}catch{reject(Error("Invalid source redirect."));}return;}
      if(res.statusCode!==200||!(resource==="robots"?/^text\/plain(?:;|$)/i:resource==="css"?/^text\/css(?:;|$)/i:resource==="script"?/^(?:text|application)\/(?:javascript|ecmascript|x-javascript)(?:;|$)/i:resource==="raster"?/^image\/(?:png|jpeg)(?:;|$)/i:/text\/html|application\/xhtml\+xml/i).test(String(res.headers["content-type"]))){res.destroy();const error=Error("Source did not return accessible HTML.");error.httpStatus=res.statusCode;reject(error);return;}
      let size=0;const chunks=[];res.on("data",chunk=>{size+=chunk.length;if(size>(resource==="robots"?512*1024:resource==="script"?MAX_SCRIPT_BYTES:resource==="css"?256*1024:resource==="raster"?MAX_RASTER_BYTES:MAX_BYTES)){const error=Error("Source resource exceeds size limit.");reject(error);req.destroy(error);return;}chunks.push(chunk);});
      res.on("aborted",()=>reject(Error(signal?.aborted?SOURCE_BUDGET_ERROR:"Source response was interrupted.")));res.on("end",()=>{const bytes=Buffer.concat(chunks);resolve(resource==="raster"?{bytes,type:String(res.headers["content-type"]).split(";")[0].trim().toLowerCase(),url:u.href}:{html:bytes.toString("utf8"),url:u.href});});
    });
    const fail=message=>{const error=Error(message);reject(error);req.destroy(error);};
    const timer=setTimeout(()=>fail("Source read timed out."),15000);
    req.on("close",()=>clearTimeout(timer));req.on("error",error=>reject(signal?.aborted?Error(SOURCE_BUDGET_ERROR):error));req.on("timeout",()=>fail("Source timed out."));
  });
}
export function safeStylesheet(raw,root){
  try{
    const u=validateUrl(new URL(raw,root).href),base=validateUrl(root);
    if(u.origin!==base.origin||u.search||u.hash||u.pathname.length>240||u.pathname.includes("%")||!/^\/[a-z0-9/_.-]+\.css$/i.test(u.pathname))return null;
    if(/(?:^|[\/_-])(?:login|logout|auth|account|admin|api|token|password|checkout|payment)(?:[\/._-]|$)/i.test(u.pathname))return null;
    return u.href;
  }catch{return null;}
}
export function safeRaster(raw,root){
  try{
    const u=validateUrl(new URL(raw,root).href),base=validateUrl(root);
    if(u.origin!==base.origin||u.pathname.length>240||!/^\/[a-z0-9/_.-]+\.(?:png|jpe?g)$/i.test(u.pathname))return null;
    if(/(?:^|[\/_-])(?:login|logout|signin|signup|auth|account|admin|api|token|password|checkout|payment|private|profile|avatar|user|users|uploads|session)(?:[\/._-]|$)/i.test(u.pathname))return null;
    return u.href;
  }catch{return null;}
}
export async function observeHtml(html,url,loadStyle=null,collectScripts=false,loadRaster=null){
  const markup=inertObservationMarkup(html);
  const browser=await chromium.launch({headless:true,timeout:8000,executablePath:process.env.RECON_CHROMIUM_PATH||undefined});
  try{
    const ctx=await browser.newContext({javaScriptEnabled:false,serviceWorkers:"block",offline:true,viewport:{width:1440,height:900}});
    await ctx.route("**/*",route=>route.abort());
    const page=await ctx.newPage();
    // Source markup cannot execute scripts or fetch subresources.
    await page.setContent(markup,{waitUntil:"domcontentloaded",timeout:10000});
    const sheetUrls=await page.evaluate(()=>Array.from(document.querySelectorAll('link[rel~="stylesheet"][href]')).slice(0,20).map(e=>e.getAttribute("href")));
    const eligible=[...new Set(sheetUrls.map(raw=>safeStylesheet(raw,url)).filter(Boolean))].slice(0,6);
    let stylesLoaded=0;
    if(loadStyle){
      // Observe styles in the isolated capture only. Never export source CSS.
      const styles=await Promise.all(eligible.map(async target=>{try{const css=await loadStyle(target,url);return loadRaster&&typeof css==="string"?css.replace(/url\(\s*(["']?)([^"'()]+)\1\s*\)/gi,(whole,_quote,raw)=>{const image=safeRaster(raw.trim(),target);return image?"url(\""+image+"\")":whole;}):css}catch{return null}}));
      for(const style of styles)if(typeof style==="string"&&Buffer.byteLength(style)<=256*1024){
        try{await page.evaluate(css=>{const tag=document.createElement("style");tag.textContent=css;document.head.append(tag);},style);stylesLoaded++;}catch{}
      }
    }
    const scriptCandidates=collectScripts?[...new Set((await page.evaluate(()=>Array.from(document.querySelectorAll("script[src]")).slice(0,30).filter(e=>["","module","text/javascript","application/javascript"].includes((e.getAttribute("type")||"").toLowerCase())).map(e=>e.getAttribute("src")))).map(raw=>safeScript(raw,url)).filter(Boolean))].slice(0,MAX_SCRIPTS):[];
    const metadataBlocks=await page.evaluate(()=>Array.from(document.querySelectorAll('script[type="application/ld+json"]')).slice(0,8).map(e=>(e.textContent||"").slice(0,131073)));
    const metadata=summarizeMetadata(metadataBlocks);
    const shape=await page.evaluate(()=>{
      const scripts=Array.from(document.querySelectorAll("script")).filter(e=>["","module","text/javascript","application/javascript"].includes((e.getAttribute("type")||"").toLowerCase()));
      const main=document.querySelector("main,[role=main],#app,#root,#__next")||document.body;
      const emptyMount=Array.from(document.querySelectorAll("#app,#root,#__next,[data-reactroot]")).some(e=>(e.innerText||"").trim().length<80);
      return {executableScripts:Math.min(scripts.length,100),visibleMainChars:Math.min((main?.innerText||"").trim().length,100000),emptyMount};
    });
    const coverage=captureCoverage(metadata,shape);
    const data=await page.evaluate(collectRaster=>{
      // Geometry alone is insufficient: static capture may miss source CSS,
      // leaving collapsed widgets and aria-hidden text visually exposed.
      // Explicit standalone disclosure examples may have open or closed bodies.
      // In this narrow context, collect triggers only, never panel descendants.
      const standaloneDisclosureIntent=/\b(?:accordion|disclosures?)\b/i.test(document.title);
      const standaloneTabIntent=/^(?:vertical |horizontal )?tabs?(?: (?:example|demo))?$/i.test(document.title.trim());
      const panelBodies=new Set();
      if(standaloneDisclosureIntent)for(const n of Array.from(document.querySelectorAll('button[aria-expanded][aria-controls],[role="button"][aria-expanded][aria-controls]')).slice(0,80)){
        const id=n.getAttribute("aria-controls")||"",panel=/^\S{1,120}$/.test(id)&&document.getElementById(id);
        if(panel&&!panel.contains(n)&&!n.contains(panel))panelBodies.add(panel);
      }
      const disclosureBody=e=>{
        if(!standaloneDisclosureIntent)return false;
        for(let node=e;node;node=node.parentElement){
          if(panelBodies.has(node))return true;
          if(node.tagName==="DETAILS"&&node!==e){
            const summary=Array.from(node.children).find(c=>c.tagName==="SUMMARY");
            if(!summary||!summary.contains(e))return true;
          }
        }
        return false;
      };
      const semanticHidden='[hidden],[aria-hidden="true"],[inert]';
      const privateWidgets='select,option,optgroup,textarea,[role="combobox"],[role="listbox"],[role="option"],[role="slider"],[role="spinbutton"],[role="radio"],[role="textbox"]:not(input),[contenteditable]:not([contenteditable="false"])';
      const collapsed=new Set(Array.from(document.querySelectorAll('[aria-expanded="false"][aria-controls],[role="tab"][aria-selected="false"][aria-controls]')).flatMap(n=>(n.getAttribute("aria-controls")||"").split(/\s+/).filter(Boolean)));
      const closedContent=e=>{
        for(let node=e;node;node=node.parentElement){
          if(node.id&&collapsed.has(node.id))return true;
          if(node.tagName==="DETAILS"&&!node.open){
            const summary=Array.from(node.children).find(c=>c.tagName==="SUMMARY");
            if(!summary||!summary.contains(e))return true;
          }
        }
        return false;
      };
      const semanticallyHidden=e=>!e||Boolean(e.closest(semanticHidden))||closedContent(e);
      const visible=e=>{if(semanticallyHidden(e))return false;const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.visibility!=="hidden"&&s.display!=="none";};
      const blocked=e=>!e||Boolean(e.closest(privateWidgets+",script,style,template,table tbody,table tfoot"))||semanticallyHidden(e)||disclosureBody(e)||(standaloneTabIntent&&Boolean(e.closest('[role="tabpanel"]')));
      // Do not flatten textContent of an otherwise public parent containing a
      // selection widget, an editable region or a hidden descendant.
      const text=e=>{
        if(blocked(e))return "";
        // A manual bounded walk works even in a script-disabled context;
        // a native TreeWalker filter callback may not be runnable there.
        let value="",count=0;
        const stack=e.firstChild?[e.firstChild]:[];
        while(stack.length&&count++<500&&value.length<1000){
          const n=stack.pop();
          if(n.nextSibling)stack.push(n.nextSibling);
          if(n.nodeType===Node.ELEMENT_NODE){
            if(!blocked(n)&&n.firstChild)stack.push(n.firstChild);
          }else if(n.nodeType===Node.TEXT_NODE&&!blocked(n.parentElement)&&visible(n.parentElement)){
            value+=n.nodeValue.slice(0,1000-value.length);
          }
        }
        return value.replace(/\s+/g," ").trim().slice(0,250);
      };
      // Table data rows and unsupported widgets are not generic label, link or record input.
      const elements=(selector,cap)=>Array.from(document.querySelectorAll(selector)).filter(e=>visible(e)&&!blocked(e)).slice(0,cap);
      const headings=elements("h1,h2,h3",40).map(text);
      // Never flatten select options or dynamic selection menu contents
      // into labels: those may be private choices, not feature evidence.
      const controls=elements("button,[role=button],input[type=search],summary",70).filter(e=>!e.closest('select,[role="combobox"],[role="listbox"],[role="option"],[role="slider"],[role="spinbutton"]')).map(e=>e.getAttribute("aria-label")||e.getAttribute("placeholder")||text(e)).filter(Boolean).map(x=>x.slice(0,250));
      // Narrow task-entry recognition. Read only a matching visible label,
      // never text input values, and do not capture arbitrary form fields.
      const taskEntry=elements('input:not([type]),input[type="text"]',50).some(field=>{
        if(field.disabled||field.readOnly||field.closest('[aria-hidden="true"],[inert]'))return false;
        const label=(field.getAttribute("aria-label")||field.getAttribute("placeholder")||text(Array.from(field.labels||[]).find(visible))).trim();
        return /^(?:new task|add (?:a )?task|new to[ -]?do|add (?:a )?to[ -]?do|what needs to be done\??)$/i.test(label);
      });
      const links=elements("a[href]",80).map(e=>({label:text(e),href:e.getAttribute("href"),navigation:Boolean(e.closest("nav,header,aside,[role=navigation]"))}));
      const images=elements("img[src]",60).map(e=>({alt:(e.getAttribute("alt")||"").slice(0,250),src:e.getAttribute("src")}));
      const landmarks=elements("header,main,aside,nav,footer,section,article,[role=navigation]",40).map(e=>{
        const box=e.getBoundingClientRect(), style=getComputedStyle(e);
        return {tag:e.tagName.toLowerCase(),label:(e.getAttribute("aria-label")||text(e.querySelector("h1,h2,h3"))).slice(0,160),display:style.display,box:{x:Math.round(box.x),y:Math.round(box.y),width:Math.round(box.width),height:Math.round(box.height)}};
      });
      // Collect visible short labels from semantic lists/cards. Never copy
      // form values, prices, descriptions, quoted bodies, or data attributes.
      const records=[],productRecords=[],seenRecords=new Set();
      for(const node of elements('article,li,[role=listitem],[itemscope][itemtype="https://schema.org/Quotation"],[itemscope][itemtype="http://schema.org/Quotation"],.quote',120)){
        if(node.closest("nav,header,footer,aside,[role=navigation]"))continue;
        const structuredQuotation=/^https?:\/\/schema\.org\/Quotation$/.test(node.getAttribute("itemtype")||"");
        // Some public sites render quotations as ordinary cards without microdata.
        // Require both a visible quote-body element and explicit attribution,
        // and still never read the body itself.
        const quoteBody=node.classList.contains("quote")?node.querySelector(".text,blockquote"):null;
        const attribution=node.querySelector('[itemprop="author"],small.author,cite,[rel="author"]');
        const quotation=structuredQuotation||Boolean(quoteBody&&visible(quoteBody)&&attribution&&visible(attribution));
        const h=quotation?attribution:node.querySelector("h2,h3,h4,h5,h6");
        if(!h||!visible(h))continue;
        const label=text(h);
        if(!label||(quotation&&label.length>120)||seenRecords.has(label))continue;
        const section=node.closest("section,[role=region]");
        const group=section&&section!==node?Array.from(section.children).find(x=>/^H[1-6]$/.test(x.tagName)&&visible(x)):null;
        const record={label,group:quotation?"Quoted authors":group?text(group):""};
        records.push(record);seenRecords.add(label);
        // Require explicit per-card commerce evidence, not merely a store title.
        // Read only the visible add-to-cart label or Product type, never prices,
        // identifiers, inventory, form values, button actions or source assets.
        const productType=/^https?:\/\/schema\.org\/Product$/.test(node.getAttribute("itemtype")||"");
        const cartButton=Array.from(node.querySelectorAll('button,[role="button"]')).some(b=>visible(b)&&!b.disabled&&b.getAttribute("aria-disabled")!=="true"&&/^add to (?:cart|basket|bag)$/i.test((b.getAttribute("aria-label")||text(b)).trim()));
        if(!quotation&&(productType||cartButton)&&!/https?:|@|[<>]/i.test(label))productRecords.push(record);
        if(records.length===40)break;
      }
      // A rich public catalog needs actual repeated product cards, a filter
      // region and explicit price/rating/sort controls. Never read field
      // values, select choices, source prices, rating values or product IDs.
      // Category labels must map unambiguously to visible card labels.
      const catalogLabel=v=>typeof v==="string"&&v.length<=50&&/^[\p{L}][\p{L} &'-]*$/u.test(v)&&! /\b(?:account|email|phone|password|address|medical|patient|payment|credit|login|sign[ -]?in|private)\b/i.test(v)?v:"";
      const filterRegion=elements('aside,fieldset,[role=group]',40).find(n=>!n.closest('form,[hidden],[aria-hidden=true],[inert]')&&Array.from(n.querySelectorAll('h2,h3,h4,legend')).some(h=>visible(h)&&/^filters?$/i.test(text(h)))&&Array.from(n.querySelectorAll('h2,h3,h4,label,legend')).some(h=>visible(h)&&/^(?:maximum|max) price$/i.test(text(h)))&&Array.from(n.querySelectorAll('h2,h3,h4,label,legend')).some(h=>visible(h)&&/^(?:minimum|min) rating$/i.test(text(h)))&&Array.from(n.querySelectorAll('input[type=range]')).some(f=>visible(f)&&!f.disabled)&&Array.from(n.querySelectorAll('select')).some(f=>visible(f)&&!f.disabled));
      const sortControl=Array.from(document.querySelectorAll('select')).slice(0,40).filter(visible).find(n=>!n.disabled&&!n.closest('form,[hidden],[aria-hidden=true],[inert]')&&/^(?:sort(?: products| items| by)?)$/i.test(n.getAttribute('aria-label')||text(Array.from(n.labels||[]).find(visible))));
      let catalogControls=null;
      if(filterRegion&&sortControl&&productRecords.length>=3){
        const categories=[...new Set(Array.from(filterRegion.querySelectorAll('input[type=radio]')).filter(n=>visible(n)&&!n.disabled).map(n=>catalogLabel(text(Array.from(n.labels||[]).find(visible)))).filter(x=>x&&!/^all(?: products| items| categories)?$/i.test(x)))].slice(0,12);
        const groupFor=label=>{const normal=label.toLowerCase(),matches=categories.filter(c=>c.toLowerCase()===normal||c.toLowerCase().startsWith(normal+' '));return matches.length===1?matches[0]:"";};
        const candidates=elements('article,[role=listitem]',120).filter(n=>!n.closest('nav,header,footer,aside,form,[aria-hidden=true],[inert]'));
        const matched=productRecords.map(r=>{
          const card=candidates.find(n=>text(n.querySelector('h2,h3,h4,h5,h6'))===r.label);
          const groups=card?[...new Set(Array.from(card.querySelectorAll('[itemprop=category],span,small,p')).filter(visible).map(n=>catalogLabel(text(n))).filter(Boolean).map(groupFor).filter(Boolean))]:[];
          return {...r,group:groups.length===1?groups[0]:r.group};
        });
        if(categories.length>=2&&new Set(matched.map(r=>r.group).filter(g=>categories.includes(g))).size>=2&&matched.every(r=>categories.includes(r.group))){
          productRecords.splice(0,productRecords.length,...matched);
          const collectionSection=filterRegion.closest('section,[role=region]');
          const collectionHeading=collectionSection?Array.from(collectionSection.querySelectorAll('h1,h2')).find(h=>visible(h)&&!h.closest('article,aside,form')):null;
          const categoryStrip=elements('section,[role=region]',60).find(n=>!n.contains(filterRegion)&&categories.every(c=>Array.from(n.querySelectorAll('button,[role=button]')).some(b=>visible(b)&&text(b)===c))&&Array.from(n.querySelectorAll('h2,h3')).some(h=>visible(h)&&/categor/i.test(text(h))));
          const categoryHeader=categoryStrip?Array.from(categoryStrip.querySelectorAll('h2,h3')).find(h=>visible(h)&&/categor/i.test(text(h))):null;
          catalogControls={categories,priceCap:true,rating:true,sort:true,heading:catalogLabel(text(collectionHeading)),categoryHeading:catalogLabel(text(categoryHeader))};
        }
      }
      // Capture only labeled controls in a clearly stated public checklist.
      // Values, completion state, disabled/hidden fields and submit actions
      // are deliberately not observed. Do not infer consent/account forms.
      const checklist=[];
      const checklistIntent=/\bcheck[ -]?list\b/i;
      const sensitive=/\b(?:login|sign[ -]?in|sign[ -]?up|password|account|payment|checkout|credit card|consent|terms|privacy|subscribe|email|phone|address|medical|health|insurance|i agree|opt[ -]?in|agree to|authorize)\b/i;
      if(!sensitive.test([document.title,...headings].join(" "))){
        for(const field of elements('input[type="checkbox"]',60)){
          if(field.disabled||field.closest('nav,header,footer,aside,[aria-hidden="true"],[inert]'))continue;
          const form=field.closest("form");
          if(form&&(form.querySelector('input:not([type="checkbox"]):not([type="button"]):not([type="submit"]),textarea,select')||sensitive.test(form.getAttribute("action")||"")))continue;
          const group=field.closest('fieldset,section,[role=group]');
          const groupLabel=group?(group.getAttribute("aria-label")||text(Array.from(group.children).find(x=>/^(LEGEND|H[1-6])$/.test(x.tagName)&&visible(x)))):"";
          const intent=checklistIntent.test(groupLabel)||checklistIntent.test(document.title)||headings.some(h=>checklistIntent.test(h));
          if(!intent||sensitive.test(groupLabel))continue;
          const associated=Array.from(field.labels||[]).find(visible);
          const label=(field.getAttribute("aria-label")||text(associated)).replace(/\s+/g," ").trim();
          if(!label||label.length>100||sensitive.test(label)||/https?:|@|[<>]/i.test(label)||checklist.includes(label))continue;
          checklist.push(label);
          if(checklist.length===12)break;
        }
      }
      // A tab is a public navigation label, not permission to read a hidden panel.
      // Require a complete, uniquely linked ARIA tab group and retain labels only.
      let tabs=[],tabOrientation=null,disabledTabIndices=[],tabWidth=null;
      for(const list of elements('[role="tablist"]',8)){
        if(list.closest('form,nav,header,footer,aside,[aria-hidden="true"],[inert]'))continue;
        const nodes=Array.from(list.querySelectorAll('[role="tab"]')).filter(n=>n.closest('[role="tablist"]')===list);
        if(nodes.length<2||nodes.length>8)continue;
        const groupLabel=list.getAttribute("aria-label")||text(document.getElementById(list.getAttribute("aria-labelledby")||""));
        if(sensitive.test([document.title,groupLabel].join(" ")))continue;
        const labels=[],panels=new Set(),disabledIndices=[];
        const orientation=list.getAttribute("aria-orientation");
        if(orientation!==null&&!["horizontal","vertical"].includes(orientation))continue;
        for(const tab of nodes){
          const id=tab.getAttribute("aria-controls"),panel=id&&document.getElementById(id);
          const label=(tab.getAttribute("aria-label")||text(tab)).trim();
          const disabled=tab.matches(":disabled")||tab.getAttribute("aria-disabled")==="true";
          if(!visible(tab)||tab.closest('[aria-hidden="true"],[inert]')||!panel||panel.getAttribute("role")!=="tabpanel"||panels.has(id)||panel.contains(tab)||tab.contains(panel)||!label||label.length>80||sensitive.test(label)||/https?:|@|[<>]/i.test(label)||labels.includes(label))break;
          // Admit explicit disabled controls only in a narrowly titled,
          // fully linked standalone tab example. No panel content is read.
          if(disabled&&(!standaloneTabIntent||!tab.id||panel.getAttribute("aria-labelledby")!==tab.id||tab.getAttribute("aria-selected")==="true"))break;
          if(standaloneTabIntent&&(panel.querySelector('form,input,textarea,select,iframe,object,embed,[contenteditable],[role="textbox"],[role="combobox"],[role="listbox"],[role="slider"],[role="spinbutton"]')||panel.closest('form,[inert]')))break;
          if(disabled)disabledIndices.push(labels.length);
          labels.push(label);panels.add(id);
        }
        if(labels.length===nodes.length&&labels.length-disabledIndices.length>=2){
          if(disabledIndices.length){
            const ids=Array.from(document.querySelectorAll("[id]"));
            if(nodes.some(tab=>!tab.id||ids.filter(n=>n.id===tab.id).length!==1||ids.filter(n=>n.id===tab.getAttribute("aria-controls")).length!==1||document.getElementById(tab.getAttribute("aria-controls"))?.getAttribute("aria-labelledby")!==tab.id))continue;
          }
          tabs=labels;tabOrientation=orientation;disabledTabIndices=disabledIndices;
          if(standaloneTabIntent&&orientation==="vertical"){const width=Math.round(list.getBoundingClientRect().width);if(width>=60&&width<=320)tabWidth=width;}
          break;
        }
      }
      // Only visible public FAQ or explicitly titled disclosure example labels. Neither hidden answers nor
      // original expanded state, form values, actions or control IDs are retained.
      const disclosures=[],disclosureTargets=new Set();let disclosureExclusive=false;
      const unsafeStandalonePanel='form,input,select,textarea,iframe,object,embed,audio,video,button,[role="button"],[role="combobox"],[role="listbox"],[role="slider"],[role="spinbutton"],[role="textbox"],[contenteditable]';
      if((/\bFAQ\b|frequently asked questions/i.test([document.title,...headings].join(" "))||standaloneDisclosureIntent)&&!sensitive.test(document.title)){
        const candidates=[];
        for(const control of elements('details > summary,button[aria-expanded][aria-controls],[role="button"][aria-expanded][aria-controls]',60)){
          if(control.disabled||control.getAttribute("aria-disabled")==="true"||control.closest('nav,header,footer,aside,form,[aria-hidden="true"],[inert]'))continue;
          const native=control.tagName==="SUMMARY"&&control.parentElement?.tagName==="DETAILS";
          const id=control.getAttribute("aria-controls")||"";
          const target=native?control.parentElement:/^\S{1,120}$/.test(id)&&document.getElementById(id);
          if(!target||disclosureTargets.has(target)||(standaloneDisclosureIntent&&(target.matches(unsafeStandalonePanel)||target.querySelector(unsafeStandalonePanel+",details")))||(!native&&(!/^(true|false)$/.test(control.getAttribute("aria-expanded")||"")||target.contains(control)||control.contains(target)))||target.querySelector('form,input,select,textarea,iframe,[contenteditable="true"]')||target.closest('form,nav,aside,header,footer,[inert]'))continue;
          const label=(control.getAttribute("aria-label")||text(control)).replace(/\s+/g," ").trim();
          if(!label||label.length>120||sensitive.test(label)||/https?:|@|[<>]/i.test(label)||candidates.some(c=>c.label===label||c.target===target))continue;
          // Native named details and explicitly linked Bootstrap collapse
          // groups have declarative exclusivity. Keep group identifiers
          // inside the observation browser; export only the Boolean mode.
          const name=native?target.getAttribute("name"):null;
          const parentId=!native?target.getAttribute("data-bs-parent"):null;
          const group=name?{key:name,kind:"native"}:parentId?{key:parentId,kind:"collapse"}:null;
          const parent=parentId&&/^#[a-zA-Z][a-zA-Z0-9_:-]{0,119}$/.test(parentId)?document.getElementById(parentId.slice(1)):null;
          const valid=group?.kind==="native"?standaloneDisclosureIntent:
            group?.kind==="collapse"?standaloneDisclosureIntent&&Boolean(parent&&parent.contains(target)&&parent.contains(control)&&control.getAttribute("data-bs-toggle")==="collapse"&&control.getAttribute("data-bs-target")==="#"+id):true;
          candidates.push({label,target,group,valid});
        }
        // A single complete group only. Mixed, partial, ambiguous, disabled,
        // nested or oversized groups must not be silently rendered as independent.
        const grouped=candidates.filter(c=>c.group),first=grouped[0]?.group;
        if(first&&grouped.length===candidates.length&&grouped.length>=2&&grouped.length<=8&&grouped.every(c=>c.valid&&c.group.kind===first.kind&&c.group.key===first.key)){
          const members=first.kind==="native"?Array.from(document.querySelectorAll("details[name]")).filter(n=>n.getAttribute("name")===first.key):
            Array.from(document.querySelectorAll("[data-bs-parent]")).filter(n=>n.getAttribute("data-bs-parent")===first.key);
          disclosureExclusive=members.length===grouped.length&&members.every(n=>grouped.some(c=>c.target===n));
        }
        for(const {label,target} of (disclosureExclusive?grouped:candidates.filter(c=>!c.group)).slice(0,8)){
          disclosures.push(label);disclosureTargets.add(target);
        }
      }
      // A complete native table with explicit sortable header controls.
      // Observe only headings and which headers expose a button; never cells,
      // row values, form data, source comparison functions or sort state.
      let tableColumns=[];
      const tableSensitive=/\b(?:password|token|credential|secret|medical|patient|bank|credit card|salary|social security|email|phone|account number)\b/i;
      for(const t of elements("table",8)){
        if(t.closest('form,nav,header,footer,aside,[aria-hidden="true"],[inert]')||tableSensitive.test(document.title))continue;
        const rows=Array.from(t.tHead?.rows||[]);
        if(rows.length!==1)continue;
        const cells=Array.from(rows[0].cells);
        if(cells.length<2||cells.length>8||cells.some(c=>c.tagName!=="TH"||c.colSpan!==1||c.rowSpan!==1||!visible(c)))continue;
        const bodyRows=Array.from(t.tBodies).flatMap(b=>Array.from(b.rows)).filter(visible);
        if(bodyRows.length<2||bodyRows.slice(0,20).some(r=>r.cells.length!==cells.length||Array.from(r.cells).some(c=>c.colSpan!==1||c.rowSpan!==1)))continue;
        const columns=cells.map(c=>{
          const b=Array.from(c.querySelectorAll("button")).find(x=>visible(x)&&!x.disabled&&x.getAttribute("aria-disabled")!=="true");
          const label=(b?.getAttribute("aria-label")||text(b||c)).replace(/[▲▼♢▴▾]$/u,"").trim();
          return {label,sortable:!!b};
        });
        if(columns.some(c=>!c.label||c.label.length>60||tableSensitive.test(c.label)||/https?:|@|[<>]/i.test(c.label))||new Set(columns.map(c=>c.label)).size!==columns.length||columns.filter(c=>c.sortable).length<2)continue;
        tableColumns=columns;break;
      }
      // Fixed category counts only. No values, actions, source URLs or field labels.
      const count=selector=>Array.from(document.querySelectorAll(selector)).filter(n=>visible(n)&&!n.closest('[aria-hidden="true"],[inert]')).slice(0,80).length;
      // With scripting disabled, a canvas can have no rendered rectangle even
      // when present in the source; count structurally present non-hidden canvases.
      const canvases=Array.from(document.querySelectorAll("canvas")).slice(0,80).filter(n=>{for(let x=n;x;x=x.parentElement){const s=getComputedStyle(x);if(x.hidden||x.getAttribute("aria-hidden")==="true"||x.inert||s.display==="none"||s.visibility==="hidden")return false;}return true;}).length;
      // A custom focusable widget can be structurally present but have
      // zero geometry when source CSS/scripts were unavailable. Count its
      // explicit role only, never its options, values or chosen state.
      const semanticallyPresent=n=>{for(let x=n;x;x=x.parentElement){const s=getComputedStyle(x);if(x.hidden||x.getAttribute("aria-hidden")==="true"||x.inert||s.display==="none"||s.visibility==="hidden")return false;}return true;};
      const collapsedPopups=new Set(Array.from(document.querySelectorAll('[role="combobox"][aria-expanded="false"][aria-controls]')).flatMap(n=>(n.getAttribute("aria-controls")||"").split(/\s+/).filter(Boolean)));
      const countUnsupported=(selector,fallback)=>Array.from(document.querySelectorAll(selector)).filter(n=>semanticallyPresent(n)&&!(n.getAttribute("role")==="listbox"&&collapsedPopups.has(n.id))&&(visible(n)||n.matches(fallback))).slice(0,80).length;
      const unhandledDisclosures=new Set();
      for(const control of elements('details > summary,button[aria-expanded][aria-controls],[role="button"][aria-expanded][aria-controls]',80)){
        if(control.closest('nav,header,footer,aside')||control.disabled||control.getAttribute("aria-disabled")==="true")continue;
        const native=control.tagName==="SUMMARY"&&control.parentElement?.tagName==="DETAILS";
        const id=control.getAttribute("aria-controls")||"";
        const target=native?control.parentElement:/^\S{1,120}$/.test(id)&&document.getElementById(id);
        if(!target||(disclosures.length>=2&&disclosureTargets.has(target))||(!native&&(target.contains(control)||control.contains(target))))continue;
        unhandledDisclosures.add(target);
      }
      // Only a visible editable region with explicit page and block controls
      // inside main constitutes evidence for a document workspace. Never read
      // editor content, form values, or source page hierarchy.
      // Only classify a visible message composer with a sibling action and
      // an independently visible channel navigation/create affordance. Never
      // read messages, recipients, form values or source handlers.
      // A feed is evidenced by repeated independent post actions and navigation.
      // Observe no post text, author names, counts, URLs or recommendation data.
      const socialArticles=elements('article,[role="article"]',80).filter(a=>{
        const labels=Array.from(a.querySelectorAll('button,a,[role="button"]')).filter(visible).map(n=>(n.getAttribute("aria-label")||text(n)).trim());
        return labels.some(x=>/^(?:undo )?like$/i.test(x))&&labels.some(x=>/^(?:remove )?bookmark$|^(?:un)?save(?: post)?$/i.test(x))&&labels.some(x=>/^(?:reply(?: to this post)?|comment(?: on this post)?)$/i.test(x));
      });
      const socialNav=Array.from(document.querySelectorAll('nav a,nav button,[role=navigation] a,[role=navigation] button')).filter(visible).map(n=>(n.getAttribute("aria-label")||text(n)).trim());
      const socialFeed=socialArticles.length>=2&&socialNav.some(x=>/^(?:feed|home)$/i.test(x))&&socialNav.some(x=>/^(?:compose|new post|create post)$/i.test(x))&&socialNav.some(x=>/^profile$/i.test(x));
      const socialSignals=socialFeed?{postCount:socialArticles.length,like:true,bookmark:true,reply:true,compose:true,repost:socialArticles.every(a=>Array.from(a.querySelectorAll('button,[role="button"]')).some(n=>visible(n)&&/^(?:undo )?repost$/i.test(n.getAttribute('aria-label')||text(n))))}:null;
      const chatComposerCount=elements('main input:not([type]),main input[type="text"],main textarea,[role="main"] textarea',60).filter(n=>!n.disabled&&!n.readOnly&&/^(?:type (?:a )?message|write (?:a )?message|message(?: here)?)[.!…]*$/i.test((n.getAttribute('aria-label')||n.getAttribute('placeholder')||'').trim())&&Array.from(n.parentElement?.querySelectorAll('button,[role="button"]')||[]).some(b=>visible(b)&&!b.disabled)).length;
      const chatChannelCount=elements('aside button,nav button,[role="navigation"] button',60).filter(n=>/^(?:create|new|add) (?:a )?channel$/i.test((n.getAttribute('aria-label')||n.getAttribute('title')||text(n)).trim())).length;
      const chatNav=elements('aside h2,aside h3,aside h4,aside h5,nav h2,nav h3,nav h4,nav h5',40).some(n=>/^channels$/i.test(text(n)));
      const documentEditorCount=Array.from(document.querySelectorAll('main [contenteditable="true"],[role="main"] [contenteditable="true"],main [contenteditable="plaintext-only"],[role="main"] [contenteditable="plaintext-only"]')).filter(n=>visible(n)&&!n.closest('form,nav,aside,header,footer')&&n.getAttribute("aria-disabled")!=="true").slice(0,80).length;
      // A standalone block editor need not have page-tree controls or a
      // semantic main element. Require multiple independent visible edits
      // and a visible grouped toolbox with explicit fixed block-type labels.
      // Do not read editable text, arbitrary tool labels, IDs or values.
      const blockFields=Array.from(document.querySelectorAll('[contenteditable="true"],[contenteditable="plaintext-only"]')).filter(n=>visible(n)&&!n.closest('form,nav,aside,header,footer,[hidden],[aria-hidden=true],[inert]')&&!n.parentElement?.closest('[contenteditable="true"],[contenteditable="plaintext-only"]')).slice(0,80);
      const exposed=n=>{
        if(!visible(n)||n.closest('[hidden],[aria-hidden=true],[inert]'))return false;
        const r=n.getBoundingClientRect();let left=Math.max(0,r.left),right=Math.min(innerWidth,r.right),top=Math.max(0,r.top),bottom=Math.min(innerHeight,r.bottom);
        for(let a=n.parentElement;a&&a!==document.body;a=a.parentElement){const s=getComputedStyle(a),b=a.getBoundingClientRect();
          if(/^(hidden|clip|auto|scroll)$/.test(s.overflowX)){left=Math.max(left,b.left);right=Math.min(right,b.right);}
          if(/^(hidden|clip|auto|scroll)$/.test(s.overflowY)){top=Math.max(top,b.top);bottom=Math.min(bottom,b.bottom);}
        }
        return right-left>3&&bottom-top>3;
      };
      // A ride route form requires two distinct exposed location fields and
      // an explicit visible ride/trip heading. Read labels only, never
      // field values, place suggestions, fare, map URLs or hidden panels.
      const rideFields=Array.from(document.querySelectorAll('input:not([type]),input[type="text"],input[type="search"]')).filter(n=>exposed(n)&&!n.disabled&&!n.readOnly);
      const fieldLabel=n=>(n.getAttribute("aria-label")||n.getAttribute("placeholder")||text(Array.from(n.labels||[]).find(exposed))).trim();
      const pickupFields=rideFields.filter(n=>/^(?:add (?:a )?)?(?:pick[ -]?up)(?: location| point)?$/i.test(fieldLabel(n)));
      const destinationFields=rideFields.filter(n=>/^(?:add (?:a )?)?(?:drop[ -]?off|destination)(?: location| point)?$/i.test(fieldLabel(n)));
      const rideHeading=/^(?:find (?:a )?trip|book (?:a )?ride|plan (?:a )?(?:ride|trip)|ride planner|request (?:a )?ride)$/i;
      let rideForm=false;
      if(pickupFields.length===1&&destinationFields.length===1&&pickupFields[0]!==destinationFields[0]&&!sensitive.test(document.title)&&!Array.from(document.querySelectorAll('input[type="password"],input[autocomplete="one-time-code"]')).some(exposed)){
        for(let a=pickupFields[0].parentElement;a&&a!==document.body;a=a.parentElement){
          if(a.contains(destinationFields[0])&&Array.from(a.querySelectorAll('h1,h2,h3,[role="heading"]')).some(n=>exposed(n)&&rideHeading.test(text(n)))){rideForm=true;break;}
        }
      }
      const menuGroups=new Map();
      for(const n of document.querySelectorAll('[role="menuitem"],[data-item-name]')){
        if(!exposed(n)||n.closest('[contenteditable="true"],form,nav,header,footer'))continue;
        const label=(n.getAttribute('aria-label')||n.innerText||"").trim().split(/\n/)[0].trim().toLowerCase();
        const kind=/^(text|paragraph)$/.test(label)?"paragraph":/^heading(?: [123])?$/.test(label)?"heading":/^(checklist|check list|to-do list)$/.test(label)?"checklist":null;
        if(!kind||!n.parentElement)continue;
        const group=menuGroups.get(n.parentElement)||new Set();group.add(kind);menuGroups.set(n.parentElement,group);
      }
      const blockToolMenu=[...menuGroups.values()].some(g=>g.has("paragraph")&&g.has("heading")&&g.has("checklist"));
      const blockEditorCount=blockFields.length;
      // The user explicitly chooses local files; a hidden native audio
      // element and audio-only file picker are not generic upload evidence.
      const audioFileInputs=Array.from(document.querySelectorAll('input[type="file"][multiple]')).filter(n=>{
        const accept=(n.getAttribute("accept")||"").toLowerCase().split(",").map(x=>x.trim());
        return !n.disabled&&accept.length>0&&accept.every(x=>/^audio\/[a-z0-9*.+-]+$|^\.(?:mp3|wav|ogg|m4a|flac|aac|opus|aiff|webm)$/.test(x))&&!n.closest('form,[inert],[aria-hidden=true]');
      });
      const localAudioImport=document.querySelectorAll("audio").length===1&&audioFileInputs.length===1&&
        elements('button,[role=button],label',60).some(n=>/^(?:browse files|choose files|add (?:local )?(?:audio|music|songs|tracks)|open (?:audio |music )?files)$/i.test(text(n)))&&
        elements('input[type="range"]',20).length>0&&/\b(?:audio|music) player\b/i.test(document.title);
      const interfaceLimits={unmappedDisclosures:unhandledDisclosures.size,credentialFields:count('input[type="password"],input[autocomplete="one-time-code"]'),fileInputs:count('input[type="file"]'),remoteForms:count('form'),embeddedFrames:count('iframe,object,embed'),customCanvas:canvases,editableRegions:count('[contenteditable="true"],[role="textbox"]:not(input):not(textarea)'),unmappedTabGroups:Math.max(0,count('[role="tablist"]')-(tabs.length?1:0)),selectionControls:countUnsupported('select,[role="combobox"],[role="listbox"],input[type="radio"],[role="radio"]','[role="combobox"][tabindex],[role="radio"][tabindex]'),rangeControls:countUnsupported('input[type="range"],input[type="number"],[role="slider"],[role="spinbutton"]','[role="slider"][tabindex],[role="spinbutton"][tabindex]')};
      // Only an explicitly titled, standalone, unbound native range input.
      // Public structural bounds are not the source's selected value.
      // Never read value/defaultValue, form linkage, custom widget state,
      // identifiers or source JavaScript. Unsupported ranges remain counted.
      let nativeRange=null;
      const rangeIntent=/^(?:native )?(?:range|slider)(?: (?:input|control))?(?: (?:example|demo))?$/i;
      if(rangeIntent.test(document.title.trim())&&interfaceLimits.rangeControls===1&&!interfaceLimits.remoteForms&&!interfaceLimits.credentialFields&&!interfaceLimits.selectionControls&&!interfaceLimits.editableRegions&&!controls.length&&headings.every(h=>rangeIntent.test(h))){
        const ranges=elements('input[type="range"]',3);
        if(ranges.length===1){
          const n=ranges[0],labels=Array.from(n.labels||[]);
          const d=(raw,fallback)=>raw===null?fallback:/^-?(?:[0-9]{1,4}(?:\.[0-9]{1,3})?|\.[0-9]{1,3})$/.test(raw)?Number(raw):NaN;
          const min=d(n.getAttribute("min"),0),max=d(n.getAttribute("max"),100),step=d(n.getAttribute("step"),1);
          const ticks=(max-min)/step,label=labels.length===1&&visible(labels[0])&&!labels[0].querySelector("output,textarea,select,[contenteditable],[aria-live]")?text(labels[0]):"";
          const pixels=Math.round(n.getBoundingClientRect().width);
          if(!n.matches(":disabled")&&!n.readOnly&&!n.form&&!n.closest('form,nav,header,footer,aside,details,[role="tabpanel"],[inert]')&&
            !['form','role','list','orient','aria-valuetext','aria-valuenow','aria-label','aria-labelledby','aria-disabled','aria-orientation'].some(k=>n.hasAttribute(k))&&
            label&&label.length<=80&&!/[0-9]/.test(label)&&!sensitive.test(label)&&!/\b(?:salary|income|bank|balance|token|credential|secret|patient|personal)\b|https?:|@|[<>]/i.test(label)&&
            Number.isFinite(min)&&Number.isFinite(max)&&Number.isFinite(step)&&min>=-1000&&max<=1000&&step>0&&ticks>=2&&ticks<=1000&&Math.abs(ticks-Math.round(ticks))<1e-8&&pixels>=80&&pixels<=1440)
              nativeRange={label,min,max,step,width:pixels};
        }
      }
      // Single native standalone select. Read structural count/disabled flags,
      // never option text, value, selected/defaultSelected or source identifiers.
      let nativeSelect=null;
      const selectIntent=/^(?:native )?(?:select|dropdown)(?: (?:menu|control))?(?: (?:example|demo))?$/i;
      if(selectIntent.test(document.title.trim())&&interfaceLimits.selectionControls===1&&!["rangeControls","remoteForms","credentialFields","fileInputs","editableRegions","embeddedFrames","customCanvas","unmappedDisclosures","unmappedTabGroups"].some(k=>interfaceLimits[k]>0)&&!controls.length&&headings.every(h=>selectIntent.test(h))){
        const selects=Array.from(document.querySelectorAll("select")).filter(n=>visible(n)&&!blocked(n.parentElement));
        if(selects.length===1){
          const n=selects[0],labels=Array.from(n.labels||[]),aria=n.getAttribute("aria-label");
          const label=labels.length===1&&!aria&&visible(labels[0])&&!labels[0].querySelector("output,textarea,[contenteditable],[aria-live]")?text(labels[0]):labels.length===0&&aria?aria.trim():"";
          const options=Array.from(n.children),disabled=options.flatMap((o,i)=>o.disabled?[i]:[]),box=n.getBoundingClientRect(),width=Math.round(box.width),height=Math.round(box.height);
          if(!n.matches(":disabled")&&!n.multiple&&n.size<=1&&!n.form&&!n.closest('form,nav,header,footer,aside,details,[role="tabpanel"],[inert]')&&
            !["form","role","aria-labelledby","aria-disabled","aria-expanded","aria-controls","aria-activedescendant","aria-describedby"].some(k=>n.hasAttribute(k))&&
            label&&label.length<=80&&/\b(?:select|dropdown)\b/i.test(label)&&!/[0-9]/.test(label)&&!sensitive.test(label)&&!/\b(?:salary|income|bank|balance|token|credential|secret|patient|personal)\b|https?:|@|[<>]/i.test(label)&&
            options.length>=2&&options.length<=20&&options.length-disabled.length>=2&&options.every(o=>o.tagName==="OPTION"&&!o.children.length&&!o.matches('[hidden],[aria-hidden],[inert]')&&getComputedStyle(o).display!=="none"&&getComputedStyle(o).visibility!=="hidden")&&width>=48&&width<=1440&&height>=16&&height<=64)
              nativeSelect={label,count:options.length,disabled,width,height};
        }
      }
      const colors=getComputedStyle(document.body||document.documentElement);
      const solid=value=>/^rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\)$/i.test(value||"");
      // Use only computed opaque RGB tokens, never original stylesheet rules,
      // background images, gradients or CSS URLs.
      const opaque=s=>s?.backgroundImage==="none"&&solid(s.backgroundColor);
      const rootStyle=getComputedStyle(document.documentElement);
      const background=opaque(colors)?colors.backgroundColor:colors.backgroundImage==="none"&&opaque(rootStyle)?rootStyle.backgroundColor:"";
      const buttonStyle=elements("button,[role=button]",40).map(b=>getComputedStyle(b)).find(opaque);
      const accent=buttonStyle?.backgroundColor||"";
      const heading=elements("h1",1)[0], panel=elements("article,[role=listitem],.card",20).find(n=>opaque(getComputedStyle(n)))||elements("article,section,[role=listitem]",1)[0], main=elements("main,[role=main]",1)[0], nav=elements("nav,header,[role=navigation]",1)[0], aside=elements("aside",1)[0];
      const hs=heading?getComputedStyle(heading):null, ps=panel?getComputedStyle(panel):null, ms=main?getComputedStyle(main):null;
      const nr=nav?.getBoundingClientRect(), ar=aside?.getBoundingClientRect();
      const navNode=ar&&ar.width<600&&ar.height>200?aside:nr&&nr.width>600&&nr.height<250?nav:null;
      const ns=navNode?getComputedStyle(navNode):null;
      // Page-first presentation: capture public heading/CTA groups in document order.
      // Source markup, CSS rules, images, URLs, form values and hidden descendants
      // are never embedded. Measurements are bounded primitives.
      const landingSensitive=/\b(?:login|sign[ -]?in|sign[ -]?up|password|account|payment|checkout|credit card|consent|terms|privacy|subscribe|email|phone number|address|medical|patient|insurance|i agree|opt[ -]?in|agree to|authorize)\b|(?:\+?\d[ .()-]*){8,}/i;
      const safeLabel=(v,max=100)=>typeof v==="string"&&v.length<=max&&!/https?:|@|[<>]/i.test(v)&&!landingSensitive.test(v)?v:"";
      const navCandidates=elements('nav,[role=navigation],header',30).filter(n=>!n.closest('footer,form')&&!n.closest('[aria-hidden=true]'));
      const primaryNav=navCandidates.find(n=>Array.from(n.querySelectorAll('a[href]')).filter(a=>visible(a)&&!blocked(a)&&safeLabel(text(a),48)).length>=3);
      const navLabels=primaryNav?[...new Set(Array.from(primaryNav.querySelectorAll('a[href]')).filter(a=>visible(a)&&!blocked(a)).map(a=>safeLabel(text(a),48)).filter(Boolean))].slice(0,14):[];
      const navRect=primaryNav?.getBoundingClientRect(),navStyle=primaryNav&&getComputedStyle(primaryNav);
      const observedNavAlignment=primaryNav?(()=>{const links=Array.from(primaryNav.querySelectorAll('a[href]')).filter(a=>visible(a)&&!blocked(a)&&safeLabel(text(a),48)).map(a=>a.getBoundingClientRect());const left=Math.min(...links.map(r=>r.left))-navRect.left,right=navRect.right-Math.max(...links.map(r=>r.right));return Math.abs(left-right)<30?"center":left<right?"left":"right";})():"center";
      const blocks=[],blockNodes=[],blockActionNodes=[];
      // Some public headings are rendered as image wordmarks. When the image
      // is blocked, recover its label from two actually visible CTAs with
      // matching accessible suffixes, never from hidden heading text.
      const imageHeadingLabel=h=>{
        if(!h.querySelector("img,picture,noscript")||blocked(h)||getComputedStyle(h).display==="none"||getComputedStyle(h).visibility!=="visible")return "";
        for(let n=h.parentElement,depth=0;n&&depth<4&&!n.matches("main,[role=main],body");n=n.parentElement,depth++){
          const candidates=Array.from(n.querySelectorAll("a[href],button")).filter(a=>visible(a)&&!blocked(a)&&!a.closest("form")).map(a=>{
            const match=/^(?:Learn more|Shop|Buy|Explore|Discover|View),\s*(.{1,100})$/i.exec(a.getAttribute("aria-label")||"");return match?safeLabel(match[1],100):"";
          }).filter(Boolean);
          if(candidates.length>=2&&candidates.every(x=>x===candidates[0]))return candidates[0];
        }return "";
      };
      const visibleHeadings=Array.from(document.querySelectorAll('main h1,main h2,main h3,[role=main] h1,[role=main] h2,[role=main] h3')).filter(h=>!blocked(h)&&(visible(h)||Boolean(imageHeadingLabel(h)))).slice(0,45);
      for(const h of visibleHeadings){
        const title=(visible(h)?safeLabel(text(h),100):"")||imageHeadingLabel(h);if(!title||h.closest('form,footer,nav,aside')||blocks.some(b=>b.title===title))continue;
        let node=h.parentElement,chosen=null;
        for(let depth=0;node&&depth<5&&!node.matches('main,[role=main],body');depth++,node=node.parentElement){
          if(Array.from(node.querySelectorAll('h1,h2,h3')).filter(x=>x===h||visible(x)&&!blocked(x)&&safeLabel(text(x),100)).length!==1)break;
          const actions=Array.from(node.querySelectorAll('a[href],button,[role=button]')).filter(a=>visible(a)&&!blocked(a)&&!a.closest('form')&&safeLabel(text(a),70));
          if(actions.length>4)continue;
          const cta=actions.some(a=>/\b(?:learn more|shop|buy|explore|discover|view|see more|get started|read more)\b/i.test(text(a)));
          // A semantic editorial panel can be useful without a sales CTA.
          // Do not interpret forms, custom input regions or hidden data as public content.
          const editorial=node.matches("section,article,[role=region]")&&!node.querySelector("form,input,textarea,select,[contenteditable=true]")&&Array.from(node.querySelectorAll("p")).some(p=>visible(p)&&!blocked(p)&&text(p));
          if(!cta&&!editorial)continue;
          if(!chosen)chosen={node,actions,editorial};
          else if(node.getBoundingClientRect().width>=chosen.node.getBoundingClientRect().width)chosen={node,actions,editorial};
        }
        if(!chosen)continue;
        const b=chosen.node,rect=b.getBoundingClientRect(),style=getComputedStyle(b),headStyle=getComputedStyle(h);
        const paragraph=Array.from(b.querySelectorAll('p')).find(p=>visible(p)&&!blocked(p)&&safeLabel(text(p),150));
        const actionLabels=[...new Set(chosen.actions.map(a=>safeLabel(text(a),70)).filter(Boolean))].slice(0,4);
        const first=chosen.actions[0],buttonStyle=first&&getComputedStyle(first);
        const media=Array.from(b.querySelectorAll('img,picture,figure,video,[role=img]')).some(n=>!blocked(n)&&visible(n))||style.backgroundImage!=="none"||Array.from(b.querySelectorAll('div')).slice(0,40).some(n=>visible(n)&&!blocked(n)&&getComputedStyle(n).backgroundImage!=="none");
        const bg=opaque(style)?style.backgroundColor:"",color=headStyle.color;
        let rasterCandidate=null;
        if(collectRaster){
          const candidates=[b,...Array.from(b.querySelectorAll('img,figure,div,picture')).slice(0,80)].filter(n=>visible(n)&&!blocked(n)&&!n.closest('form,nav,aside,footer'));
          for(const n of candidates){
            const r=n.getBoundingClientRect(),s=getComputedStyle(n);
            // The offline browser cannot decode source images, so a broken-image
            // placeholder can be smaller than the declared presentation size.
            const declared=n.tagName==="IMG"&&/^\d{1,4}$/.test(n.getAttribute("width")||"")&&/^\d{1,4}$/.test(n.getAttribute("height")||"")&&Number(n.getAttribute("width"))>=64&&Number(n.getAttribute("height"))>=64;
            if((r.width<64||r.height<64)&&!declared||s.opacity==="0")continue;
            let hidden=false;for(let parent=n;parent;parent=parent.parentElement){const ps=getComputedStyle(parent);if(ps.opacity==="0"||ps.visibility!=="visible"||ps.display==="none"){hidden=true;break;}}if(hidden)continue;
            const raw=n.tagName==="IMG"?n.getAttribute("src"):(/^url\(["']?([^"'()]+)["']?\)$/.exec(s.backgroundImage)||[])[1];
            if(raw){rasterCandidate=raw.slice(0,2048);break;}
          }
        }
        blocks.push({title,editorial:chosen.editorial===true,description:paragraph?safeLabel(text(paragraph),150):"",actions:actionLabels,media,...(rasterCandidate?{rasterCandidate}:{}),box:{x:Math.round(rect.x),y:Math.round(rect.y+scrollY),width:Math.round(rect.width),height:Math.round(rect.height)},padding:{top:parseFloat(style.paddingTop),left:parseFloat(style.paddingLeft),right:parseFloat(style.paddingRight)},captionSize:paragraph?parseFloat(getComputedStyle(paragraph).fontSize):null,fontSize:parseFloat(headStyle.fontSize),weight:parseInt(headStyle.fontWeight),align:headStyle.textAlign,background:bg,textColor:color,accent:buttonStyle?.color||"",buttonBackground:buttonStyle?.backgroundColor||"",secondaryAccent:chosen.actions[1]?getComputedStyle(chosen.actions[1]).color:""});
        blockNodes.push(b);blockActionNodes.push(chosen.actions);
        if(blocks.length===8)break;
      }
      // Resolve explicit same-document anchors to observed panel indexes.
      // Neither source IDs nor hrefs are exported into reconstructed navigation.
      const panelTarget=a=>{
        if(!a)return null;const href=a.getAttribute("href")||"";
        if(!/^#[A-Za-z0-9_-]{1,100}$/.test(href))return null;
        const target=document.getElementById(href.slice(1));if(!target||!visible(target)||blocked(target))return null;
        const index=blockNodes.findIndex(b=>b===target||b.contains(target));return index>=0?index:null;
      };
      const navTargets=navLabels.map(label=>primaryNav?panelTarget(Array.from(primaryNav.querySelectorAll("a[href]")).find(a=>visible(a)&&!blocked(a)&&safeLabel(text(a),48)===label)):null);
      for(const [i,b] of blocks.entries())b.actionTargets=b.actions.map(label=>panelTarget(blockActionNodes[i].find(a=>safeLabel(text(a),70)===label)));
      const landing=navLabels.length>=3&&blocks.length>=2?{navigation:navLabels,navTargets,blocks,geometry:{viewport:innerWidth,nav:navRect?{x:Math.round(navRect.x),y:Math.round(navRect.y+scrollY),width:Math.round(navRect.width),height:Math.round(navRect.height)}:null,align:observedNavAlignment,background:navStyle&&opaque(navStyle)?navStyle.backgroundColor:"",textColor:navStyle?.color||""}}:null;
      const visual={fontFamily:colors.fontFamily,bodySize:parseFloat(colors.fontSize),headingSize:landing?.blocks[0]?.fontSize??parseFloat(hs?.fontSize||""),headingWeight:parseInt(hs?.fontWeight||""),radius:parseFloat(ps?.borderTopLeftRadius||""),spacing:parseFloat(ms?.paddingLeft||""),gap:parseFloat(ms?.columnGap||""),mainWidth:main?.getBoundingClientRect().width||0,navMode:ar&&ar.width<600&&ar.height>200?"sidebar":nr&&nr.width>600&&nr.height<250?"top":"unknown"};
      return {title:document.title.slice(0,250),description:(document.querySelector('meta[name="description"]')?.getAttribute("content")||"").slice(0,500),headings,controls,links,images,landmarks,records,productRecords,taskEntry,checklist:checklist.length>=2?checklist:[],tabs,...(tabOrientation==="vertical"?{tabOrientation}:{}),...(disabledTabIndices.length?{disabledTabIndices}:{}),...(tabWidth!==null?{tabWidth}:{}),disclosures:disclosures.length>=2?disclosures:[],...(disclosureExclusive?{disclosureExclusive:true}:{}),tableColumns,catalogControls,interfaceLimits,...(nativeRange?{nativeRange}:{}),...(nativeSelect?{nativeSelect}:{}),socialSignals,chatComposerCount,chatChannelCount,chatNav,documentEditorCount,blockEditorCount,blockToolMenu,localAudioImport,rideForm,videoPlayerCount:count('video[controls]'),visibleVideoCount:count('video'),videoSeekCount:Array.from(document.querySelectorAll('input[type=range],[role=slider]')).filter(n=>visible(n)&&!n.closest('[hidden],[aria-hidden=true],[inert]')&&/^(?:seek|playback position|video progress|timeline)$/i.test(n.getAttribute('aria-label')||'')).slice(0,80).length,landing,visual,colors:{background,text:colors.color,accent,accentText:buttonStyle?.color||"",surface:opaque(ps)?ps.backgroundColor:"",surfaceText:opaque(ps)?ps.color:"",navigation:opaque(ns)?ns.backgroundColor:"",navigationText:opaque(ns)?ns.color:""},layout:{grid:landmarks.some(x=>x.display==="grid"),sidebar:landmarks.some(x=>x.tag==="aside"&&x.box.width<600)}};
    },Boolean(loadRaster));
    // For recognized chat surfaces publish only functional labels and numeric
    // geometry; a message, channel/recipient name or account must never
    // become an export record, navigation link or model prompt.
    if(data.chatComposerCount&&data.chatChannelCount&&data.chatNav&&/\b(?:chat|messaging|channels?)\b/i.test([data.title,...data.headings].join(" "))&&!/\b(?:login|sign[ -]?in|sign[ -]?up|password|account|payment|checkout)\b/i.test(data.title)){
      Object.assign(data,{title:"Chat workspace",description:"",headings:["Channels"],controls:["Create channel","Type a message"],links:[],images:[],landmarks:[],records:[],productRecords:[],checklist:[],tabs:[],disclosures:[],tableColumns:[],landing:null,taskEntry:false});
    }
    // For a recognized standalone editor only retain capability labels
    // and measured geometry; never echo document text or JSON output.
    if(data.blockEditorCount>=2&&data.blockToolMenu&&/\beditor\b/i.test(data.title)&&! /\b(?:login|sign[ -]?in|sign[ -]?up|password|account|payment|checkout)\b/i.test(data.title)){
      Object.assign(data,{title:"Document editor",description:"",headings:["Document editor"],controls:["Text","Heading","Checklist"],links:[],images:[],landmarks:[],records:[],productRecords:[],checklist:[],tabs:[],disclosures:[],tableColumns:[],landing:null,taskEntry:false});
    }
    if(data.localAudioImport&&!/\b(?:login|sign[ -]?in|sign[ -]?up|password|account|payment|checkout)\b/i.test(data.title)){
      Object.assign(data,{title:"Local audio player",description:"",headings:["Local audio player"],controls:["Browse files","Playlist","Playback","Volume"],links:[],images:[],landmarks:[],records:[],productRecords:[],checklist:[],tabs:[],disclosures:[],tableColumns:[],landing:null,taskEntry:false});
    }
    if(data.rideForm){
      Object.assign(data,{title:"Find a trip",description:"",headings:["Find a trip"],controls:["Pickup location","Drop-off location","Search"],links:[],images:[],landmarks:[],records:[],productRecords:[],checklist:[],tabs:[],disclosures:[],tableColumns:[],landing:null,taskEntry:false});
    }
    if(data.socialSignals){
      Object.assign(data,{title:"Local social feed",description:"",headings:["Social feed"],controls:["Like","Bookmark","Reply","Compose",...(data.socialSignals.repost?["Repost"]:[])],links:[],images:[],landmarks:[],records:[],productRecords:[],checklist:[],tabs:[],disclosures:[],tableColumns:[],landing:null,taskEntry:false,catalogControls:null});
    }
    const measureSocial=()=>page.evaluate(()=>{
      const label=n=>(n.getAttribute("aria-label")||n.innerText||"").trim();
      const visible=n=>{const r=n.getBoundingClientRect(),s=getComputedStyle(n);return r.width>0&&r.height>0&&s.display!=="none"&&s.visibility!=="hidden"&&!n.closest('[hidden],[aria-hidden=true],[inert]')};
      const a=Array.from(document.querySelectorAll('article,[role="article"]')).find(n=>visible(n)&&Array.from(n.querySelectorAll('button,[role="button"]')).some(b=>visible(b)&&/^(?:undo )?like$/i.test(label(b))));
      if(!a)return null;
      const b=a.getBoundingClientRect(),s=getComputedStyle(a);
      const nav=Array.from(document.querySelectorAll('nav,[role=navigation]')).find(n=>visible(n)&&Array.from(n.querySelectorAll('a,button')).some(x=>/^(?:feed|home)$/i.test(label(x))));
      if(!nav)return null;const r=nav.getBoundingClientRect();
      return {viewport:innerWidth,viewportHeight:innerHeight,x:Math.round(b.x),y:Math.round(b.y),width:Math.round(b.width),height:Math.round(b.height),navX:Math.round(r.x),navY:Math.round(r.y),navWidth:Math.round(r.width),navHeight:Math.round(r.height),background:s.backgroundColor,text:s.color};
    });
    const measureRide=()=>page.evaluate(()=>{
      const fields=[...document.querySelectorAll('input:not([type]),input[type="text"],input[type="search"]')];
      const label=n=>(n.getAttribute("aria-label")||n.getAttribute("placeholder")||Array.from(n.labels||[])[0]?.innerText||"").trim();
      const p=fields.find(n=>/^(?:add (?:a )?)?pick[ -]?up(?: location| point)?$/i.test(label(n)));
      const d=fields.find(n=>/^(?:add (?:a )?)?(?:drop[ -]?off|destination)(?: location| point)?$/i.test(label(n)));
      for(let a=p?.parentElement;a&&a!==document.body;a=a.parentElement){
        const h=[...a.querySelectorAll('h1,h2,h3,[role="heading"]')].find(n=>/^(?:find (?:a )?trip|book (?:a )?ride|plan (?:a )?(?:ride|trip)|ride planner|request (?:a )?ride)$/i.test(n.innerText.trim()));
        if(!d||!a.contains(d)||!h)continue;
        const r=a.getBoundingClientRect(),style=getComputedStyle(a);
        if(r.width>=160&&r.left>=0&&r.right<=innerWidth+2&&r.top>=0&&r.top<=600)return {viewport:innerWidth,left:Math.round(r.x),width:Math.round(r.width),top:Math.round(r.y+scrollY),background:style.backgroundColor,text:style.color};
      }return null;
    });
    const measureAudio=()=>page.evaluate(()=>{
      const f=Array.from(document.querySelectorAll('input[type="file"][multiple]')).find(n=>/audio\/|\.(?:mp3|wav|ogg|m4a)/i.test(n.getAttribute('accept')||''));
      for(let a=f?.parentElement;a&&a!==document.body;a=a.parentElement){
        const r=a.getBoundingClientRect(),style=getComputedStyle(a);
        if(r.width>=160&&r.left>=0&&r.right<=innerWidth+2&&a.querySelector('input[type="range"]')&&a.querySelectorAll('button,[role=button]').length>=3){
          return {viewport:innerWidth,left:Math.round(r.x),width:Math.round(r.width),top:Math.round(r.y+scrollY),background:style.backgroundColor,text:style.color};
        }
      }return null;
    });
    const measureBlockEditor=()=>page.evaluate(()=>{
      const fields=Array.from(document.querySelectorAll('[contenteditable="true"],[contenteditable="plaintext-only"]')).filter(n=>!n.closest('form,nav,aside,header,footer,[hidden],[aria-hidden=true],[inert]')&&!n.parentElement?.closest('[contenteditable="true"],[contenteditable="plaintext-only"]')).map(n=>n.getBoundingClientRect()).filter(r=>r.width>=160&&r.height>2&&r.left>=-2&&r.right<=innerWidth+2);
      const groups=new Map();
      for(const r of fields){const k=Math.round(r.x)+":"+Math.round(r.width),g=groups.get(k)||[];g.push(r);groups.set(k,g);}
      const g=[...groups.values()].filter(x=>x.length>=2).sort((a,b)=>b.length-a.length||b[0].width-a[0].width)[0];
      if(!g)return null;return {viewport:innerWidth,left:Math.round(g[0].x),width:Math.round(g[0].width),top:Math.round(Math.min(...g.map(r=>r.y+scrollY)))};
    });
    // Measure repeated semantic siblings, not arbitrary CSS declarations.
    // Keep only counts; never transfer stylesheet rules, IDs or content.
    const measureCollection=()=>page.evaluate(()=>{
      const visible=node=>{const b=node.getBoundingClientRect(),s=getComputedStyle(node);return b.width>0&&b.height>0&&s.visibility!=="hidden"&&s.display!=="none";};
      const groups=new Map();
      for(const node of Array.from(document.querySelectorAll('article,li,[role=listitem],.quote')).slice(0,240)){
        if(!node.parentElement||!visible(node)||node.closest('nav,header,footer,aside,[role=navigation],[aria-hidden="true"]')||!node.querySelector('h2,h3,h4,h5,h6,[itemprop="author"],small.author,cite'))continue;
        const group=groups.get(node.parentElement)||[];group.push(node.getBoundingClientRect());groups.set(node.parentElement,group);
      }
      const group=[...groups.values()].filter(g=>g.length>=3).sort((a,b)=>b.length-a.length)[0];
      if(!group)return null;
      const firstY=Math.min(...group.map(r=>r.top)),first=group.filter(r=>Math.abs(r.top-firstY)<=4).sort((a,b)=>a.left-b.left);
      if(first.some((r,i)=>i>0&&r.left<first[i-1].right-2))return null;
      return {columns:first.length,items:group.length};
    });
    const measureCatalog=()=>page.evaluate(categories=>{
      const shown=n=>{const b=n.getBoundingClientRect(),s=getComputedStyle(n);return b.width>0&&b.height>0&&s.display!=="none"&&s.visibility!=="hidden"&&!n.closest('[hidden],[aria-hidden=true],[inert]');};
      const label=n=>(n?.innerText||"").trim();
      const filter=Array.from(document.querySelectorAll('aside,fieldset,[role=group]')).find(n=>shown(n)&&Array.from(n.querySelectorAll('h2,h3,h4,legend')).some(h=>shown(h)&&/^filters?$/i.test(label(h)))&&n.querySelector('input[type=range]'));
      const grouped=new Map();
      for(const n of Array.from(document.querySelectorAll('article,[role=listitem]')).slice(0,120)){
        if(!shown(n)||!n.parentElement||n.closest('aside,nav,form')||!Array.from(n.querySelectorAll('button,[role=button]')).some(b=>shown(b)&&/^add to (?:cart|basket|bag)$/i.test(b.getAttribute('aria-label')||label(b))))continue;
        const list=grouped.get(n.parentElement)||[];list.push(n);grouped.set(n.parentElement,list);
      }
      const group=[...grouped.entries()].filter(([,n])=>n.length>=3).sort((a,b)=>b[1].length-a[1].length)[0];
      if(!filter||!group)return null;
      const [grid,cards]=group;let wrap=grid;
      while(wrap&&!wrap.contains(filter))wrap=wrap.parentElement;
      if(!wrap||wrap===document.body)return null;
      const w=wrap.getBoundingClientRect(),f=filter.getBoundingClientRect(),g=grid.getBoundingClientRect(),c=cards[0].getBoundingClientRect(),img=cards[0].querySelector('img');
      const sameRow=cards.map(n=>n.getBoundingClientRect()).filter(r=>Math.abs(r.y-c.y)<=4).sort((a,b)=>a.x-b.x);
      const side=f.right<=g.left+2;
      if(!side&&f.bottom>g.top+2)return null;
      const section=wrap.closest('section,[role=region]'),sectionRect=section?.getBoundingClientRect()||w;
      const categoryStrip=Array.from(document.querySelectorAll('section,[role=region]')).find(n=>shown(n)&&!n.contains(filter)&&categories.every(c=>Array.from(n.querySelectorAll('button,[role=button]')).some(b=>shown(b)&&label(b)===c))&&Array.from(n.querySelectorAll('h2,h3')).some(h=>shown(h)&&/categor/i.test(label(h))));
      const categoryRect=categoryStrip?.getBoundingClientRect();
      const hero=Array.from(document.querySelectorAll('main h1,[role=main] h1')).find(shown)?.closest('section,[role=region]');
      const heroRect=hero&&!hero.contains(filter)?hero.getBoundingClientRect():null,content=grid.parentElement?.getBoundingClientRect();
      const siteHeader=document.querySelector("body > header,header:not(main header)"),headerStyle=siteHeader&&getComputedStyle(siteHeader);
      const beforeGrid=content?Math.round(g.y-content.y):0;
      const verticalGap=!side&&content?Math.round(content.y-f.bottom):0;
      return {viewport:innerWidth,left:Math.round(w.x),width:Math.round(w.width),top:Math.round(sectionRect.top+scrollY),sidebar:side?Math.round(f.width):0,gap:side?Math.round(g.x-f.right):0,columns:sameRow.length,cardGap:sameRow.length>=2?Math.round(sameRow[1].left-sameRow[0].right):16,imageHeight:Math.round(img?.getBoundingClientRect().height||0),surface:getComputedStyle(cards[0]).backgroundColor,surfaceText:getComputedStyle(cards[0]).color,accent:getComputedStyle(cards[0].querySelector('button')).backgroundColor,accentText:getComputedStyle(cards[0].querySelector('button')).color,
        navBackground:headerStyle?.backgroundColor||"",navText:headerStyle?.color||"",filterHeight:Math.round(f.height),cardHeight:Math.round(c.height),layoutOffset:Math.round(w.y-sectionRect.y),toolbarHeight:beforeGrid,verticalGap,
        categoryTop:categoryRect?Math.round(categoryRect.y+scrollY):null,categoryHeight:categoryRect?Math.round(categoryRect.height):null,heroTop:heroRect?Math.round(heroRect.y+scrollY):null,heroHeight:heroRect?Math.round(heroRect.height):null};
    },data.catalogControls?.categories||[]);
    // Observe sibling Kanban lanes by their semantic status headings. Keep
    // numeric geometry only; do not copy source cards or arbitrary CSS.
    const measureBoard=()=>page.evaluate(()=>{
      const groups=new Map(),labels=["todo","progress","done"];
      const status=t=>/^(?:to[ -]?do|backlog)$/i.test(t)?"todo":/^in progress$/i.test(t)?"progress":/^(?:done|completed)$/i.test(t)?"done":null;
      for(const node of document.querySelectorAll("main section,[role=main] section,main [role=region],[role=main] [role=region]")){
        const heading=node.querySelector("h2,h3,h4"),label=status((heading?.textContent||"").trim()),r=node.getBoundingClientRect();
        if(!label||!node.parentElement||r.width<100||r.height<20||node.closest('[hidden],[aria-hidden=true],[inert]'))continue;
        const group=groups.get(node.parentElement)||[];group.push({label,r,node});groups.set(node.parentElement,group);
      }
      const group=[...groups.entries()].find(([,g])=>g.length===3&&labels.every(label=>g.some(x=>x.label===label)));
      if(!group)return null;
      const [parent,items]=group,sorted=items.sort((a,b)=>a.r.left-b.r.left),sameRow=items.every(x=>Math.abs(x.r.top-items[0].r.top)<5);
      const widths=items.map(x=>x.r.width),width=Math.round(widths.reduce((a,b)=>a+b,0)/3);
      if(widths.some(w=>Math.abs(w-width)>8)||width>1200)return null;
      const gap=sameRow?Math.round(sorted[1].r.left-sorted[0].r.right):0;
      const scroll=sameRow&&parent.scrollWidth>parent.clientWidth+2&&/auto|scroll/.test(getComputedStyle(parent).overflowX);
      return {width,gap,mode:sameRow?(scroll?"scroll":"row"):"stack",left:Math.round(Math.min(...items.map(x=>x.r.left)))};
    });
    // Numeric geometry of an actually visible native media element (or its
    // immediate aspect-ratio wrapper). No source media, CSS or selectors.
    const measureVideo=()=>page.evaluate(()=>{
      const media=Array.from(document.querySelectorAll("main video,[role=main] video,video")).filter(n=>!n.closest('[hidden],[aria-hidden=true],[inert]')&&getComputedStyle(n).visibility!=="hidden"&&getComputedStyle(n).display!=="none");
      if(media.length!==1)return null;
      const node=media[0],r=node.getBoundingClientRect(),parent=node.parentElement?.getBoundingClientRect();
      const box=[r,parent].find(x=>x&&x.width>=160&&x.height>0);
      if(!box)return null;
      // Inert observation blocks media decoding, so an intrinsic aspect ratio
      // may be unavailable. Preserve height only when explicitly declared.
      const declared=/^[0-9]{1,4}$/.test(node.getAttribute('width')||'')&&/^[0-9]{1,4}$/.test(node.getAttribute('height')||'');
      const aspect=getComputedStyle(node).aspectRatio!=='auto'||(node.parentElement&&getComputedStyle(node.parentElement).aspectRatio!=='auto');
      return {width:Math.round(box.width),height:declared||aspect?Math.round(box.height):null,left:Math.round(box.x),top:Math.round(box.y+scrollY),viewport:innerWidth};
    });
    const measureChat=()=>page.evaluate(()=>{
      const main=document.querySelector('main,[role=main]'),side=document.querySelector('aside,nav,[role=navigation]');
      if(!main||!side)return null;
      const r=main.getBoundingClientRect(),q=side.getBoundingClientRect(),m=getComputedStyle(main),n=getComputedStyle(side);
      return {mainX:Math.round(r.x),mainWidth:Math.round(r.width),sidebarWidth:Math.round(q.width),sidebarVisible:q.right>0&&q.left<innerWidth&&q.width>0,viewport:innerWidth,mainBackground:m.backgroundColor,mainText:m.color,sidebarBackground:n.backgroundColor,sidebarText:n.color};
    });
    const desktopAudio=data.localAudioImport?await measureAudio():null;
    const desktopRide=data.rideForm?await measureRide():null;
    const desktopBlockEditor=data.blockEditorCount>=2&&data.blockToolMenu?await measureBlockEditor():null;
    const desktopSocial=data.socialSignals?await measureSocial():null;
    const desktopChat=data.chatComposerCount&&data.chatChannelCount&&data.chatNav?await measureChat():null;
    const desktopVideo=await measureVideo();
    const desktopBoard=await measureBoard();
    const desktopCollection=await measureCollection();
    const desktopCatalog=data.catalogControls?await measureCatalog():null;
    await page.setViewportSize({width:390,height:844});
    if(desktopChat)await page.waitForTimeout(350);
    const mobileSocial=desktopSocial?await measureSocial():null;
    const mobileCollection=await measureCollection();
    const mobileCatalog=data.catalogControls?await measureCatalog():null;
    const mobileBoard=await measureBoard();
    const mobileVideo=await measureVideo();
    const mobileChat=desktopChat?await measureChat():null;
    const mobileAudio=desktopAudio?await measureAudio():null;
    const mobileRide=desktopRide?await measureRide():null;
    const mobileBlockEditor=desktopBlockEditor?await measureBlockEditor():null;
    const mobile=await page.evaluate(title=>{const heading=title?Array.from(document.querySelectorAll("main h1,main h2,main h3,[role=main] h1,[role=main] h2,[role=main] h3")).find(n=>(n.innerText||"").replace(/\s+/g," ").trim()===title):document.querySelector("h1");return {bodySize:parseFloat(getComputedStyle(document.body||document.documentElement).fontSize),headingSize:parseFloat(getComputedStyle(heading||document.body||document.documentElement).fontSize),viewport:innerWidth,documentWidth:document.documentElement.scrollWidth};},data.landing?.blocks[0]?.title||null);
    let rasterCount=0,rasterAttempts=0;
    if(data.landing&&loadRaster){
      // Trusted decoding in a separate clean, offline context; never decode in source markup.
      const decoderContext=await browser.newContext({offline:true,serviceWorkers:"block"});
      await decoderContext.route("**/*",route=>route.abort());
      try{
        const decoder=await decoderContext.newPage();
        for(const block of data.landing.blocks){
          const target=block.rasterCandidate&&safeRaster(block.rasterCandidate,url);
          delete block.rasterCandidate;
          if(!target||rasterAttempts>=MAX_RASTER_COUNT)continue;
          rasterAttempts++;
          try{const raw=await loadRaster(target,url);const raster=await normalizeRaster(decoder,raw?.bytes,raw?.type);if(raster){block.raster=raster;block.media=true;rasterCount++;}}catch{/* Optional asset; keep placeholder. */}
        }
      }finally{await decoderContext.close();}
    }
    if(data.landing)for(const block of data.landing.blocks)delete block.rasterCandidate;
    const safeUrl=raw=>{try{const u=new URL(raw,url);return ["http:","https:"].includes(u.protocol)&&!u.username&&!u.password?u.origin+u.pathname:"";}catch{return ""}};
    return {...data,...(collectScripts?{scriptCandidates}:{}),metadata:data.localAudioImport||data.rideForm||data.socialSignals?[]:metadata,coverage,mobile,socialGeometry:{desktop:desktopSocial,mobile:mobileSocial},rideGeometry:{desktop:desktopRide,mobile:mobileRide},audioGeometry:{desktop:desktopAudio,mobile:mobileAudio},catalogGeometry:{desktop:desktopCatalog,mobile:mobileCatalog},collectionGeometry:{desktop:desktopCollection,mobile:mobileCollection},boardGeometry:{desktop:desktopBoard,mobile:mobileBoard},videoGeometry:{desktop:desktopVideo,mobile:mobileVideo},chatGeometry:{desktop:desktopChat,mobile:mobileChat},blockEditorGeometry:{desktop:desktopBlockEditor,mobile:mobileBlockEditor},stylesheets:{eligible:eligible.length,observed:stylesLoaded},rasterCount,url:safeUrl(url),links:data.links.map(x=>({...x,eligible:!!safeRoute(x.href,url),href:safeUrl(x.href)})).filter(x=>x.href),images:data.images.map(x=>({...x,src:safeUrl(x.src),status:"reference-only"})).filter(x=>x.src),captureMode:"static-public-html",warnings:["Scripts and unrestricted subresources were not loaded. Up to six eligible same-origin CSS files may be observed; dynamic behavior may be missing.",rasterCount?("Included "+rasterCount+" explicitly permissioned, normalized same-origin PNG/JPEG hero image(s); other assets remain placeholders."):"Asset URLs are references only; no protected or unlicensed assets copied.",...(data.landing&&pageGeometry(data.landing.geometry,data.landing.blocks,data.landing.geometry?.viewport)?.nav.uncertain?["Source navigation appears to overlap the page in inert observation; a safe top navigation is used instead of claiming exact geometry."]:[]),...(coverage.possibleClientShell?["Possible script-rendered interface: source behavior and unseen content were not recovered."]:[])]};
  }finally{await browser.close();}
}
/** Admit only clearly informational/catalog paths, no query, fragment, action or auth routes. */
export function safeRoute(raw,root){
  try{
    const base=validateUrl(root),u=validateUrl(new URL(raw,base).href);
    if(u.origin!==base.origin||u.search||u.hash||u.pathname===base.pathname||u.pathname.length>200||u.pathname.includes("%"))return null;
    if(!/^\/(?:about|docs?|documentation|help|faq|blog|articles?|news|catalogue|catalog|collections?|categories|category|products?|topics?|tags?|tag|authors?|features|pricing)(?:\/|$)/i.test(u.pathname))return null;
    if(/(?:^|[\/_-])(?:login|logout|signin|signup|register|auth|account|admin|checkout|cart|basket|payment|buy|order|delete|remove|edit|update|create|download|subscribe|unsubscribe|api|token|reset|password)(?:[\/._-]|$)/i.test(u.pathname))return null;
    if(!/^\/[a-z0-9/_\-.]+$/i.test(u.pathname))return null;
    return u.href;
  }catch{return null;}
}
export function routeCandidates(evidence){
  const seen=new Set(),selected=[];
  const links=[...(evidence.links||[])].sort((a,b)=>Number(b.navigation)-Number(a.navigation));
  for(const link of links){
    if(!link.eligible||!link.label)continue;
    const url=safeRoute(link.href,evidence.url);
    if(!url||seen.has(url))continue;
    seen.add(url);selected.push({url,label:link.label.slice(0,120)});
    if(selected.length===2)break;
  }
  return selected;
}
/** Bounded route observation: independently fetched, never submits forms or runs scripts. */
export async function discoverRoutes(evidence,fetchPage){
  return Promise.all(routeCandidates(evidence).map(async candidate=>{
    try {
      const page=await fetchPage(candidate.url,evidence.url);
      if(!safeRoute(page.url,evidence.url))throw Error("Unexpected route destination");
      return {label:candidate.label,path:new URL(page.url).pathname,title:page.title,headings:page.headings.slice(0,20),records:Array.isArray(page.records)?page.records.slice(0,20).map(r=>({label:r.label,group:r.group})):[],status:"observed"};
    }catch{return {label:candidate.label,path:new URL(candidate.url).pathname,status:"unavailable"};}
  }));
}
/** Attempt inline rendering only on explicit user AND operator opt-in. Never
 * fall back to running source JS on the host, or expose renderer diagnostics. */
export async function improveShellEvidence(evidence,html,url,{requested=false,enabled=false,bundlesRequested=false,loadScript=null,render=isolatedRender,observe=observeHtml}={}){
  if(!requested)return evidence;
  let scriptResourcesEligible=0,scriptResourcesPrepared=0;
  const report=(status,message)=>{const publicEvidence={...evidence};delete publicEvidence.scriptCandidates;return {...publicEvidence,dynamicObservation:status,scriptResourcesEligible,scriptResourcesPrepared,warnings:[...evidence.warnings,message]};};
  if(!enabled)return report("disabled","Isolated inline rendering is disabled by the operator. Static evidence retained.");
  if(!evidence.coverage.possibleClientShell)return report("not-needed","No likely client shell detected; source scripts were not run.");
  try{
    const candidates=bundlesRequested&&loadScript?[...new Set((evidence.scriptCandidates||[]).map(x=>safeScript(x,url)).filter(Boolean))].slice(0,MAX_SCRIPTS):[];
    scriptResourcesEligible=candidates.length;
    const scripts=(await Promise.all(candidates.map(async target=>{try{const body=await loadScript(target,url);return typeof body==="string"&&Buffer.byteLength(body)<=MAX_SCRIPT_BYTES?{url:target,body}:null;}catch{return null;}}))).filter(Boolean);
    scriptResourcesPrepared=scripts.length;
    const source=new URL(url);
    const bundle=scripts.length?{url:source.origin+source.pathname,scripts}:undefined;
    const rendered=await render(html,bundle?{bundle}:undefined);
    const observed=await observe(rendered,url);
    const signals=e=>new Set([...e.headings,...e.controls,...(e.records||[]).map(x=>x.label),...(e.checklist||[]),...(e.taskEntry?["New task entry"]:[])]);
    const before=signals(evidence),after=signals(observed);
    // Do not replace useful evidence with a blank/smaller snapshot.
    if(after.size<=before.size||![...after].some(x=>!before.has(x)))return report("no-gain","Isolated inline rendering recovered no additional visible signals. Unlisted scripts and live network requests were blocked; static evidence retained.");
    return {...observed,metadata:observed.rideForm?[]:evidence.metadata,coverage:{...evidence.coverage,mode:bundle?"isolated-script-render":"isolated-inline-render",sourceInteractionsObserved:false},captureMode:bundle?"isolated-script-render":"isolated-inline-render",dynamicObservation:"recovered",scriptResourcesEligible,scriptResourcesPrepared,
      warnings:[bundle?"Additional visible signals recovered in a networkless renderer with "+scripts.length+" bounded, prefetched same-origin script resource(s). Unlisted scripts, live APIs and original interactions remain unverified.":"Additional visible interface signals recovered by an isolated networkless inline-script observation. External bundles, APIs and original interactions remain unverified.","Rendered markup was reobserved with scripts disabled; no source assets or scripts are exported.", "Dynamic evidence is planned locally and is not sent to a model provider."]};
  }catch{return report("failed","Isolated inline rendering unavailable or failed; static evidence retained. No source scripts were run on the host.");}
}
export async function capturePublicWebsite(url,{dynamicRequested=false,dynamicEnabled=false,bundlesRequested=false,licensedImagesConfirmed=false}={}){
  const signal=AbortSignal.timeout(SOURCE_BUDGET_MS);
  const {html,url:finalUrl}=await getHtml(url,0,null,"html",signal);
  const initial=await observeHtml(html,finalUrl,async (target,root)=>(await getHtml(target,0,root,"css",signal)).html,dynamicRequested&&dynamicEnabled&&bundlesRequested,licensedImagesConfirmed===true&&!dynamicRequested&&validateUrl(url).origin===validateUrl(finalUrl).origin?async(target,root)=>getHtml(target,0,root,"raster",signal):null);
  const evidence=await improveShellEvidence(initial,html,finalUrl,{requested:dynamicRequested,enabled:dynamicEnabled,bundlesRequested,loadScript:async(target,root)=>(await getHtml(target,0,root,"script",signal)).html});
  delete evidence.scriptCandidates;
  evidence.routes=await discoverRoutes(initial,async (target,root)=>{
    const result=await getHtml(target,0,root,"html",signal);
    return observeHtml(result.html,result.url);
  });
  if(evidence.routes.length)evidence.warnings.push("Up to two same-origin informational/catalog links were observed. Navigation uses local heading outlines and observed record labels when available; source actions are not replayed.");
  if(licensedImagesConfirmed&&!dynamicRequested&&validateUrl(url).origin!==validateUrl(finalUrl).origin)evidence.warnings.push("Image inclusion skipped because the submitted URL redirected to another origin. If you have permission, submit that final origin directly.");
  else if(licensedImagesConfirmed&&!evidence.rasterCount)evidence.warnings.push("No eligible hero images were recovered. Only visible same-origin PNG/JPEG resources within the bounds may be included.");
  if(signal.aborted)evidence.warnings.push("Source network budget exhausted. Remaining optional requests were skipped or interrupted; browser rendering and verification have separate limits.");
  return evidence;
}
// Restricted public baseline: one robots check and at most one root HTML
// request, pinned to a verified IP. No redirects, CSS, images, scripts, routes,
// model calls, cookies or source interaction. Not the full URL pipeline.
export async function captureBenchmarkRoot(url){
  const u=validateUrl(url);
  if(u.pathname!=="/"||u.protocol!=="https:")throw Error("Benchmark requires an HTTPS root URL.");
  const signal=AbortSignal.timeout(20_000);
  const addresses=await resolvePublic(u.hostname,signal);
  if(!addresses.length||addresses.some(x=>!publicIPv4(x.address)))throw Error("The source does not resolve exclusively to public IPv4 addresses.");
  const address=addresses[0].address;
  let robots;
  try{robots=await requestPinnedResource(new URL("/robots.txt",u),address,"robots",signal);}
  catch(error){if([401,403,429,451].includes(error.httpStatus))throw Object.assign(Error("Robots access restricted."),{benchmarkStatus:"access-restricted"});throw Object.assign(Error("Robots policy unavailable."),{benchmarkStatus:"policy-unknown"});}
  const policy=robots.redirect?"unknown":rootRobotsDecision(robots.html);
  if(policy!=="allowed")throw Object.assign(Error("No root crawling permission established."),{benchmarkStatus:policy==="disallowed"?"access-restricted":"policy-unknown"});
  let page;
  try{page=await requestPinnedResource(u,address,"html",signal);}
  catch(error){if([401,403,429,451].includes(error.httpStatus))error.benchmarkStatus="access-restricted";throw error;}
  if(page.redirect)throw Object.assign(Error("Root redirected; benchmark does not follow redirects."),{benchmarkStatus:"redirect-not-followed"});
  return observeHtml(page.html,page.url);
}

/**
 * Observe caller-provided, permissioned rendered public markup. The snapshot
 * is untrusted and is never replayed, sent to a model, or used to fetch URLs.
 */
export const MAX_SNAPSHOT_BYTES=512*1024;
export async function captureRenderedSnapshot(url,html){
  const source=validateUrl(url);
  if(typeof html!=="string"||!html.trim()||Buffer.byteLength(html,"utf8")>MAX_SNAPSHOT_BYTES)throw Error("Provide a nonempty rendered HTML snapshot up to 512 KiB.");
  // Use a clean context with scripts disabled and all subresource requests
  // blocked, without a stylesheet loader or route crawler.
  const result=await observeHtml(html,source.origin+source.pathname);
  return {...result,captureMode:"provided-rendered-snapshot",coverage:{...result.coverage,mode:"provided-rendered-snapshot",sourceInteractionsObserved:false},routes:[],
    warnings:["User-provided rendered snapshot, not independently observed at its URL. Source interactions were not replayed.","Snapshot is observed with scripts disabled and all external requests blocked. Only visible evidence is reconstructed; linked styles and assets were not fetched.","Snapshot evidence is planned locally and is not sent to a model provider.",...(result.coverage.possibleClientShell?["The snapshot still appears to have little rendered content."]:[])]};
}
