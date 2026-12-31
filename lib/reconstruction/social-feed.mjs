// Evidence-driven, independent local social workspace. Synthetic authors,
// content and counts only; no accounts, source posts, ranking or network.
export function socialWorkspace(spec){
  const root=document.querySelector("#app"),e=(tag,text="",cls="")=>{const n=document.createElement(tag);n.textContent=text;n.className=cls;return n;};
  root.className="focused-social";
  const main=e("main"),nav=e("nav","","social-nav"),section=e("section","","social-feed"),header=e("header","","social-header"),title=e("h1","Local social feed"),status=e("p","","social-status");
  section.dataset.workflow="social";section.setAttribute("aria-label","Local social workspace");status.setAttribute("role","status");nav.setAttribute("aria-label","Local navigation");
  header.append(title,e("p","Independent sample posts · local only · no external sharing"));main.append(header,section,status);root.append(nav,main);
  for(const [name,g] of Object.entries(spec.socialGeometry||{}))if(g){root.style.setProperty("--social-"+name+"-x",g.x+"px");root.style.setProperty("--social-"+name+"-nav",g.navWidth+"px");root.style.setProperty("--social-"+name+"-nav-height",g.navHeight+"px");root.style.setProperty("--social-"+name+"-height-ratio",(100*g.height/g.viewportHeight)+"dvh");root.style.setProperty("--social-"+name+"-width-ratio",(100*g.width/g.viewport)+"vw");if(g.background)root.style.setProperty("--social-"+name+"-bg",g.background);if(g.text)root.style.setProperty("--social-"+name+"-fg",g.text);}
  const seed=[{id:1,body:"A quiet afternoon to sketch a new idea.",kind:"image"},{id:2,body:"A small milestone is still a milestone.",kind:"text"},{id:3,body:"Exploring new colors and shapes today.",kind:"image"}].map(p=>({...p,own:false,liked:false,saved:false,reposted:false,replies:[]}));
  const key="recon-social-v1:"+spec.source;let posts=seed,view="Feed";
  function valid(p){return p&&Object.keys(p).sort().join(",")==="body,id,kind,liked,own,replies,reposted,saved"&&Number.isSafeInteger(p.id)&&p.id>=1&&p.id<=10000&&typeof p.body==="string"&&p.body.length>=1&&p.body.length<=500&&["text","image"].includes(p.kind)&&[p.own,p.liked,p.saved,p.reposted].every(x=>typeof x==="boolean")&&Array.isArray(p.replies)&&p.replies.length<=100&&p.replies.every(x=>typeof x==="string"&&x.length>0&&x.length<=500);}
  try{const data=JSON.parse(localStorage.getItem(key)||"null");if(Array.isArray(data)&&data.length>=3&&data.length<=100&&data.every(valid)&&new Set(data.map(p=>p.id)).size===data.length&&[1,2,3].every(id=>data.some(p=>p.id===id&&!p.own)))posts=data;}catch{/* invalid local state is not imported */}
  const save=()=>{try{localStorage.setItem(key,JSON.stringify(posts));status.textContent="Saved on this browser only.";}catch{status.textContent="Storage unavailable; changes are temporary.";}};
  const button=(name,fn,pressed)=>{const b=e("button",name);b.type="button";if(pressed!==undefined)b.setAttribute("aria-pressed",String(pressed));b.addEventListener("click",fn);return b;};
  for(const name of ["Feed","Compose","Saved","Profile"]){const b=button(name,()=>{view=name;draw();});b.dataset.view=name;nav.append(b);}
  const field=(label,callback)=>{const form=e("form","","social-form"),input=e("textarea"),submit=e("button",label==="Post text"?"Post locally":"Reply locally","primary");input.setAttribute("aria-label",label);input.placeholder=label;input.maxLength=500;input.required=true;submit.type="submit";form.append(input,submit);form.addEventListener("submit",ev=>{ev.preventDefault();const t=input.value.trim();if(t.length&&t.length<=500&&callback(t)!==false)input.value="";});return form;};
  function card(p){
    const art=e("article","","social-card");art.dataset.post=String(p.id);art.setAttribute("aria-label","Sample post "+p.id);
    const media=e("div",p.kind==="image"?"":"",p.kind==="image"?"social-placeholder":"social-text");media.append(e("p",p.body));if(p.kind==="image")media.setAttribute("aria-label","Original geometric sample image");
    const author=e("div","","social-author");author.append(e("strong",p.own?"You":"Sample creator "+p.id),e("p",p.body));const actions=e("div","","social-actions");
    for(const [property,label,off] of [["liked","Like","Undo like"],["saved","Bookmark","Remove bookmark"],...(spec.extensions.socialRepost?[["reposted","Repost","Undo repost"]]:[])]){
      const b=button(p[property]?off:label,()=>{p[property]=!p[property];b.textContent=p[property]?off:label;b.setAttribute("aria-pressed",String(p[property]));save();if(view==="Saved"&&!p.saved)draw();},p[property]);actions.append(b);
    }
    const replies=e("div","","social-replies");replies.hidden=true;
    const list=e("div","","social-reply-list");for(const text of p.replies)list.append(e("p",text));
    const reply=button("Reply",()=>{replies.hidden=!replies.hidden;reply.setAttribute("aria-expanded",String(!replies.hidden));});reply.setAttribute("aria-expanded","false");actions.append(reply);
    replies.append(e("h2","Local replies"),list,field("Reply text",text=>{if(p.replies.length>=100){status.textContent="Reply limit reached.";return false;}p.replies.push(text);list.append(e("p",text));save();return true;}));
    art.append(media,author,actions,replies);return art;
  }
  function draw(){for(const b of nav.children)b.setAttribute("aria-current",b.dataset.view===view?"page":"false");section.replaceChildren();section.className="social-feed"+(view==="Feed"?"":" social-other");title.textContent=view==="Feed"?"Local social feed":view==="Profile"?"Your local posts":view==="Saved"?"Saved posts":"Compose";
    if(view==="Compose"){section.append(field("Post text",body=>{if(posts.length>=100){status.textContent="Local post limit reached.";return false;}posts.unshift({id:Math.max(...posts.map(p=>p.id))+1,body,kind:"text",own:true,liked:false,saved:false,reposted:false,replies:[]});save();view="Profile";draw();return true;}));return;}
    const selected=posts.filter(p=>view==="Saved"?p.saved:view==="Profile"?p.own:true);if(!selected.length)section.append(e("p","No local posts here yet.","social-empty"));for(const p of selected)section.append(card(p));
  }
  draw();
}
export const socialCss=`
#app.focused-social{display:block;min-height:100dvh;background:var(--social-desktop-bg,var(--bg));color:var(--social-desktop-fg,var(--fg))}
#app.focused-social>main{display:block;margin:0 0 0 var(--social-desktop-x,240px);width:var(--social-desktop-width-ratio,calc(100vw - 240px));max-width:none;padding:0}
.social-nav{position:fixed;inset:0 auto 0 0;width:var(--social-desktop-nav,240px);display:flex;flex-direction:column;gap:12px;padding:28px 16px;background:var(--social-desktop-bg,var(--bg));border-right:1px solid #7775;z-index:20}
.social-nav button{border:0;background:transparent;color:inherit;text-align:left;font-size:19px}.social-nav button[aria-current=page]{font-weight:bold;background:#7773}
#app.focused-social .social-header{position:fixed;top:0;left:var(--social-desktop-x,240px);z-index:4;max-width:calc(100% - var(--social-desktop-x,240px) - 100px);background:#111a;color:white;margin:0;padding:8px 16px;border:0}
#app.focused-social .social-header h1{font-size:18px;letter-spacing:0;margin:0}#app.focused-social .social-header p{font-size:12px;margin:4px 0;color:white}
.social-feed{height:100dvh;overflow-y:auto;scroll-snap-type:y mandatory;scrollbar-width:none}.social-card{position:relative;height:var(--social-desktop-height-ratio,100dvh);width:100%;overflow:hidden;scroll-snap-align:start;background:var(--social-desktop-bg,var(--bg));color:var(--social-desktop-fg,var(--fg));margin:0;padding:0;border:0;border-radius:0}
.social-placeholder,.social-text{position:absolute;inset:0;display:grid;place-items:center;text-align:center;padding:70px 105px 130px 45px;background:radial-gradient(circle at center,#64748b55 0 17%,transparent 17.5%),linear-gradient(145deg,#252b33,#08090b);color:#fff}
.social-text{background:linear-gradient(#16181c,#000,#16181c)}.social-placeholder p,.social-text p{font-size:clamp(20px,3vw,40px);font-weight:600;max-width:580px;overflow-wrap:anywhere}
.social-author{position:absolute;left:30px;bottom:30px;right:110px;color:white;text-shadow:0 1px 4px #000;font-size:15px;overflow-wrap:anywhere}.social-author p{margin:8px 0;font-size:13px}
.social-actions{position:absolute;right:20px;bottom:38px;display:grid;gap:10px;z-index:3}.social-actions button{min-width:70px;max-width:92px;padding:9px 6px;background:#222b;color:white;border:1px solid #7777;border-radius:24px;font-size:12px}.social-actions button[aria-pressed=true]{color:#f9a8d4;border-color:#f9a8d4}
.social-replies{position:absolute;z-index:5;bottom:120px;left:20px;right:115px;max-height:55%;overflow:auto;background:#202327;color:white;border:1px solid #777;border-radius:16px;padding:16px}.social-replies[hidden]{display:none}.social-replies h2{font-size:16px}
.social-form{display:grid;gap:12px;max-width:650px;margin:auto}.social-form textarea{min-height:95px;background:#16181c;color:#fff;border:1px solid #777;padding:12px;resize:vertical;border-radius:10px}.social-other{padding-top:90px;scroll-snap-type:none}.social-other .social-card{height:400px}.social-other .social-form{padding:16px}.social-status{position:fixed;bottom:0;left:var(--social-desktop-x,240px);z-index:30;margin:0;font-size:11px;background:#222;color:#fff;max-width:70vw}.social-empty{padding:20px}
@media(max-width:600px){#app.focused-social{background:var(--social-mobile-bg,var(--bg));color:var(--social-mobile-fg,var(--fg))}#app.focused-social>main{margin-left:var(--social-mobile-x,0px);width:var(--social-mobile-width-ratio,100vw)}.social-nav{inset:auto 0 0 0;width:100%;height:var(--social-mobile-nav-height,52px);flex-direction:row;justify-content:space-around;padding:3px;background:#000d;border:0;border-top:1px solid #7775}.social-nav button{font-size:13px;padding:6px;min-width:0}#app.focused-social .social-header{left:var(--social-mobile-x,0px);max-width:calc(100% - 68px)}.social-card{height:var(--social-mobile-height-ratio,100dvh);background:var(--social-mobile-bg,var(--bg));color:var(--social-mobile-fg,var(--fg))}.social-placeholder,.social-text{padding:70px 85px 150px 20px}.social-actions{right:8px;bottom:95px;gap:7px}.social-author{left:16px;right:82px;bottom:70px}.social-replies{bottom:150px;right:85px;left:8px}.social-status{bottom:var(--social-mobile-nav-height,52px);left:0}}
`;
