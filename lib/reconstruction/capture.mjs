import { lookup } from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import { isIP } from "node:net";
import { chromium } from "playwright";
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
  return u;
}
async function resolvePublic(host){
  let timer;
  try {return await Promise.race([lookup(host,{all:true,family:4}),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error("Source DNS lookup timed out.")),5000)})]);}
  finally{clearTimeout(timer);}
}
async function getHtml(url,depth=0){
  if(depth>3)throw Error("Too many redirects.");
  const u=validateUrl(url), addresses=await resolvePublic(u.hostname);
  if(!addresses.length||addresses.some(x=>!publicIPv4(x.address)))throw Error("The source does not resolve exclusively to public IPv4 addresses.");
  const address=addresses[0].address;
  const result=await new Promise((resolve,reject)=>{
    const client=u.protocol==="https:"?https:http;
    const req=client.get(u,{lookup:(_host,options,cb)=>{if(options.all)cb(null,[{address,family:4}]);else cb(null,address,4);},headers:{"Accept":"text/html,application/xhtml+xml","Accept-Encoding":"identity","User-Agent":"ReconstructionLab/0.2 (educational prototype)"},timeout:10000},res=>{
      if(res.statusCode>=300&&res.statusCode<400&&res.headers.location){res.resume();resolve({redirect:new URL(res.headers.location,u).href});return;}
      if(res.statusCode!==200||!String(res.headers["content-type"]).match(/text\/html|application\/xhtml\+xml/i)){res.resume();reject(Error("Source did not return accessible HTML."));return;}
      let size=0;const chunks=[];res.on("data",chunk=>{size+=chunk.length;if(size>MAX_BYTES){req.destroy(Error("Source HTML exceeds size limit."));return;}chunks.push(chunk);});
      res.on("error",reject);res.on("end",()=>resolve({html:Buffer.concat(chunks).toString("utf8"),url:u.href}));
    });
    const timer=setTimeout(()=>req.destroy(Error("Source read timed out.")),15000);
    req.on("close",()=>clearTimeout(timer));req.on("error",reject);req.on("timeout",()=>req.destroy(Error("Source timed out.")));
  });
  return result.redirect?getHtml(result.redirect,depth+1):result;
}
export async function observeHtml(html,url){
  const browser=await chromium.launch({headless:true,executablePath:process.env.RECON_CHROMIUM_PATH||undefined});
  try{
    const ctx=await browser.newContext({javaScriptEnabled:false,serviceWorkers:"block",viewport:{width:1440,height:900}});
    await ctx.route("**/*",route=>route.abort());
    const page=await ctx.newPage();
    // Source markup cannot execute scripts or fetch subresources.
    await page.setContent(html,{waitUntil:"domcontentloaded",timeout:10000});
    const data=await page.evaluate(()=>{
      const text=e=>(e?.textContent||"").replace(/\s+/g," ").trim().slice(0,250);
      const visible=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.visibility!=="hidden"&&s.display!=="none";};
      const elements=(selector,cap)=>Array.from(document.querySelectorAll(selector)).filter(visible).slice(0,cap);
      const headings=elements("h1,h2,h3",40).map(text);
      const controls=elements("button,[role=button],input[type=search]",70).map(e=>e.getAttribute("aria-label")||e.getAttribute("placeholder")||text(e)).filter(Boolean).map(x=>x.slice(0,250));
      const links=elements("a[href]",80).map(e=>({label:text(e),href:e.getAttribute("href")}));
      const images=elements("img[src]",60).map(e=>({alt:(e.getAttribute("alt")||"").slice(0,250),src:e.getAttribute("src")}));
      const landmarks=elements("header,main,aside,nav,footer,section,article,[role=navigation]",40).map(e=>{
        const box=e.getBoundingClientRect(), style=getComputedStyle(e);
        return {tag:e.tagName.toLowerCase(),label:(e.getAttribute("aria-label")||text(e.querySelector("h1,h2,h3"))).slice(0,160),display:style.display,box:{x:Math.round(box.x),y:Math.round(box.y),width:Math.round(box.width),height:Math.round(box.height)}};
      });
      const colors=getComputedStyle(document.body||document.documentElement), firstButton=elements("button,[role=button]",1)[0];
      const accent=firstButton?getComputedStyle(firstButton).backgroundColor:"";
      return {title:document.title.slice(0,250),description:(document.querySelector('meta[name="description"]')?.getAttribute("content")||"").slice(0,500),headings,controls,links,images,landmarks,colors:{background:colors.backgroundColor,text:colors.color,accent},layout:{grid:landmarks.some(x=>x.display==="grid"),sidebar:landmarks.some(x=>x.tag==="aside"&&x.box.width<600)}};
    });
    const safeUrl=raw=>{try{const u=new URL(raw,url);return ["http:","https:"].includes(u.protocol)&&!u.username&&!u.password?u.origin+u.pathname:"";}catch{return ""}};
    return {...data,url,links:data.links.map(x=>({...x,href:safeUrl(x.href)})).filter(x=>x.href),images:data.images.map(x=>({...x,src:safeUrl(x.src),status:"reference-only"})).filter(x=>x.src),captureMode:"static-public-html",warnings:["Scripts and subresources were not loaded. Dynamic routes or behavior may be missing.","Asset URLs are references only; no protected or unlicensed assets copied."]};
  }finally{await browser.close();}
}
export async function capturePublicWebsite(url){
  const {html,url:finalUrl}=await getHtml(url);
  return observeHtml(html,finalUrl);
}
