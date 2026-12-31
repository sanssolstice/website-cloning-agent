// Evidence-grounded local commerce surface. Public product/category labels
// only; synthetic prices and ratings, no source account, assets or checkout.
export function catalogWorkspace(spec){
 const el=(tag,text="",cls="")=>{const n=document.createElement(tag);n.textContent=text;if(cls)n.className=cls;return n;};
 const button=(text,fn,cls="")=>{const n=el("button",text,cls);n.type="button";n.onclick=fn;return n;};
 const input=(type,label)=>{const n=el("input");n.type=type;n.setAttribute("aria-label",label);return n;};
 const products=spec.content.records.map((r,index)=>({id:JSON.stringify([r.label,r.group]),index,title:r.label,category:r.group,cents:Math.round(r.demoPrice*100),rating:r.demoRating}));
 const productMap=new Map(products.map(p=>[p.id,p]));
 const key="recon-catalog-v1:"+spec.source;
 const validCart=raw=>Array.isArray(raw)&&raw.length<=products.length&&raw.every(x=>x&&Object.keys(x).length===2&&typeof x.id==="string"&&productMap.has(x.id)&&Number.isInteger(x.qty)&&x.qty>=1&&x.qty<=99)&&new Set(raw.map(x=>x.id)).size===raw.length;
 let cart=[];try{const saved=JSON.parse(localStorage.getItem(key)||"[]");if(validCart(saved))cart=saved;}catch{}
 const persist=()=>{try{localStorage.setItem(key,JSON.stringify(cart));}catch{}};
 const money=c=>"$"+(c/100).toFixed(2);
 const root=document.getElementById("app"),main=el("main"),header=el("header","","catalog-topbar"),nav=el("nav","","source-navigation");
 root.className="focused-catalog";if(spec.catalogGeometry?.desktop?.sidebar===0)root.classList.add("catalog-stack-desktop");
 const section=el("section","","catalog-section"),categories=el("div","","catalog-categories"),wrap=el("div","","catalog-layout"),filters=el("section","","catalog-filters"),content=el("div","","catalog-content"),grid=el("div","","grid catalog-grid"),toolbar=el("div","","catalog-toolbar");
 section.dataset.workflow="collection";section.setAttribute("aria-label","Local product catalog");
 for(const [mode,b] of Object.entries(spec.catalogGeometry||{})){if(!b)continue;for(const [k,v] of Object.entries({width:b.width,sidebar:b.sidebar,gap:b.gap,columns:b.columns,cardGap:b.cardGap,imageHeight:b.imageHeight,filterHeight:b.filterHeight,cardHeight:b.cardHeight,layoutOffset:b.layoutOffset,toolbarHeight:b.toolbarHeight,verticalGap:b.verticalGap,categoryHeight:b.categoryHeight,heroTop:b.heroTop,heroHeight:b.heroHeight}))if(Number.isInteger(v))root.style.setProperty("--catalog-"+mode+"-"+k.replace(/[A-Z]/g,x=>"-"+x.toLowerCase()),String(v)+(k==="columns"?"":"px"));if(mode==="desktop"){if(b.surface){section.style.setProperty("--catalog-card-bg",b.surface);section.style.setProperty("--catalog-card-fg",b.surfaceText);}if(b.accent){section.style.setProperty("--catalog-action-bg",b.accent);section.style.setProperty("--catalog-action-fg",b.accentText);}}}
 const notice=el("p","","catalog-status");notice.setAttribute("role","status");
 const cartButton=button("",()=>{drawCart();drawer.showModal();close.focus();},"catalog-cart-toggle");
 const goCatalog=()=>section.scrollIntoView({block:"start"});
 const panels=(spec.landing?.blocks||[]).map((b,i)=>{
   const panel=el("section","","source-panel catalog-source-panel");panel.id="source-panel-"+i;if(i===0)panel.classList.add("catalog-first-panel");
   const pos=spec.landing?.geometry?.positions[i];
   if(pos){panel.style.width=pos.span+"%";panel.style.marginLeft=(pos.start-1)+"%";}
   panel.style.setProperty("--panel-bg",b.background||"var(--bg)");panel.style.setProperty("--panel-fg",b.textColor||"var(--fg)");
   panel.style.setProperty("--panel-heading",b.fontSize+"px");panel.style.setProperty("--panel-weight",String(b.weight));panel.style.setProperty("--panel-height",b.height+"px");panel.style.textAlign=b.align;
   panel.style.setProperty("--catalog-mobile-title",spec.visual.mobileHeading+"px");
   const text=el("div","","catalog-panel-copy");text.append(el(i===0?"h1":"h2",b.title));
   if(b.description)text.append(el("p",b.description));
   const actions=el("div","","source-actions");
   for(const [j,label] of b.actions.entries()){
     const a=button(label,()=>{if(Number.isInteger(b.actionTargets?.[j]))panels[b.actionTargets[j]]?.scrollIntoView();else if(/\b(?:shop|buy|products?|collection|catalog|browse)\b/i.test(label))goCatalog();else notice.textContent="Original action unavailable in the local prototype.";},"primary");
     if(b.buttonBackground)a.style.backgroundColor=b.buttonBackground;if(b.accent)a.style.color=b.accent;actions.append(a);
   }
   text.append(actions);panel.append(text);
   if(b.raster){const image=el("img","","source-raster");image.src=b.raster;image.alt=b.title+" image";panel.append(image);}
   else if(b.media){const placeholder=el("div","Media placeholder","catalog-hero-media");placeholder.setAttribute("aria-label","Source media unavailable");panel.append(placeholder);}
   if(b.media&&b.align==="left")panel.classList.add("catalog-split-panel");return panel;
 });
 nav.setAttribute("aria-label","Observed navigation");
 for(const [i,label] of (spec.landing?.navigation||[]).entries())nav.append(button(label,()=>{const target=spec.landing.navTargets?.[i];if(Number.isInteger(target))panels[target]?.scrollIntoView();else if(/^home$/i.test(label))panels[0]?.scrollIntoView();else if(/categor/i.test(label))categories.scrollIntoView();else if(/shop|store|catalog|products?|collection/i.test(label))goCatalog();else notice.textContent="Original navigation unavailable in the local prototype.";}));
 const navStyle=spec.catalogGeometry?.desktop;if(navStyle?.navBackground){header.style.setProperty("--nav-bg",navStyle.navBackground);header.style.setProperty("--nav-fg",navStyle.navText);}
 header.append(el("strong","Local catalog demo"),nav,cartButton);root.append(header,main);
 if(!panels.length){const title=el("header");title.append(el("h1","Explore the catalog"));main.append(title);}
 const categoryLabels=spec.catalogCategories,allCategories=["",...categoryLabels];
 let category="",query="",maxPrice=Math.max(100,Math.ceil(Math.max(...products.map(p=>p.cents))/1000)*10),cap=maxPrice,minRating=0,sort="featured";
 const search=input("search","Search products");search.placeholder="Search products";search.maxLength=160;search.oninput=()=>{query=search.value;draw();};
 const select=(label,entries)=>{const n=el("select");n.setAttribute("aria-label",label);for(const [v,t] of entries){const o=el("option",t);o.value=String(v);n.append(o);}return n;};
 const sorting=select("Sort products",[["featured","Featured"],["low","Price: low to high"],["high","Price: high to low"],["rating","Rating: high to low"],["name","Name: A–Z"]]);sorting.onchange=()=>{sort=sorting.value;draw();};
 const price=input("range","Maximum demo price");price.min="0";price.max=String(maxPrice);price.step="1";price.value=String(maxPrice);
 const priceText=el("p");price.oninput=()=>{cap=Number(price.value);draw();};
 const rating=select("Minimum demo rating",[[0,"All ratings"],[30,"3+ stars"],[40,"4+ stars"],[45,"4.5+ stars"]]);rating.onchange=()=>{minRating=Number(rating.value);draw();};
 const radios=[],catButtons=[];
 const selectCategory=value=>{category=value;draw();};
 for(const value of allCategories){
   const name=value||"All products",b=button(name,()=>selectCategory(value));catButtons.push([value,b]);categories.append(b);
   const label=el("label","","catalog-radio"),r=input("radio","Category: "+name);r.name="catalog-category";r.value=value;r.onchange=()=>selectCategory(value);label.append(r,el("span",name));radios.push([value,r,label]);
 }
 const reset=()=>{query="";category="";cap=maxPrice;minRating=0;sort="featured";search.value="";price.value=String(maxPrice);rating.value="0";sorting.value="featured";draw();};
 const filterHead=el("div","","catalog-filter-heading");filterHead.append(el("h3","Filters"),button("Clear all",reset));filters.append(filterHead,el("h4","Categories"),...radios.map(x=>x[2]),el("h4","Maximum demo price"),priceText,price,el("h4","Minimum demo rating"),rating);
 toolbar.append(search,sorting);const results=el("p");results.setAttribute("aria-live","polite");results.className="catalog-results";
 const tools=el("div","","catalog-tools");tools.append(toolbar,results);content.append(tools,grid);wrap.append(filters,content);
 const title=el("h2",spec.catalogHeading),disclaimer=el("p","Observed product labels. All prices, ratings, order totals and checkout are independent synthetic demonstrations. No live inventory or purchases.");
 const intro=el("div","","catalog-intro"),strip=el("section","","catalog-category-strip");
 intro.append(title,disclaimer);
 const separate=Boolean(spec.catalogCategoryHeading&&spec.catalogGeometry?.desktop?.categoryHeight&&spec.catalogGeometry?.mobile?.categoryHeight);
 if(separate){root.classList.add("catalog-separated");strip.append(el("h2",spec.catalogCategoryHeading),categories);}
 else intro.append(categories);
 section.append(intro,wrap,notice);
 for(let i=0;i<=panels.length;i++){if(i===spec.catalogInsertBefore){if(separate)main.append(strip);main.append(section);}if(i<panels.length)main.append(panels[i]);}
 if(!main.contains(section)){if(separate)main.append(strip);main.append(section);}
 const drawer=el("dialog","","catalog-drawer");drawer.setAttribute("aria-labelledby","catalog-cart-title");
 const drawerHeader=el("header","","catalog-cart-header"),cartTitle=el("h2","Shopping cart");cartTitle.id="catalog-cart-title";
 const close=button("Close cart",()=>drawer.close());drawerHeader.append(cartTitle,close);
 const lines=el("div","","catalog-cart-lines"),total=el("strong","","catalog-total"),confirmation=el("p","","catalog-checkout-notice");confirmation.setAttribute("role","status");
 const checkout=button("Preview simulated checkout",()=>{confirmation.textContent="Demo checkout only. No order or payment sent.";},"primary");
 drawer.append(drawerHeader,lines,total,checkout,confirmation);root.append(drawer);
 drawer.addEventListener("click",event=>{if(event.target===drawer){const r=drawer.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)drawer.close();}});
 function updateCart(id,delta){const row=cart.find(x=>x.id===id);if(row){row.qty=Math.min(99,Math.max(0,row.qty+delta));if(!row.qty)cart=cart.filter(x=>x.id!==id);}else if(delta>0)cart.push({id,qty:1});persist();drawCart();}
 function drawCart(){
   lines.replaceChildren();confirmation.textContent="";
   if(!cart.length)lines.append(el("p","Your cart is empty"));
   let amount=0,count=0;
   for(const r of cart){const item=productMap.get(r.id);amount+=item.cents*r.qty;count+=r.qty;
     const line=el("article","","catalog-cart-line");line.append(el("h3",item.title),el("p",money(item.cents*r.qty)),el("span","Qty "+r.qty));
     const increase=button("Increase quantity",()=>updateCart(r.id,1)),decrease=button("Decrease quantity",()=>updateCart(r.id,-1));increase.disabled=r.qty>=99;
     line.append(decrease,increase,button("Remove",()=>{cart=cart.filter(x=>x.id!==r.id);persist();drawCart();}));lines.append(line);
   }
   cartButton.textContent="Cart ("+count+")";total.textContent="Cart subtotal · "+money(amount);checkout.disabled=count===0;
 }
 function draw(){
   priceText.textContent="Up to "+money(cap*100);for(const [v,r] of radios)r.checked=v===category;for(const [v,b] of catButtons)b.setAttribute("aria-pressed",String(v===category));
   const matching=products.filter(p=>(!category||p.category===category)&&p.cents<=cap*100&&p.rating>=minRating&&(p.title+" "+p.category).toLowerCase().includes(query.trim().toLowerCase()));
   if(sort!=="featured")matching.sort((a,b)=>sort==="low"?a.cents-b.cents:sort==="high"?b.cents-a.cents:sort==="rating"?b.rating-a.rating:a.title.localeCompare(b.title));
   results.textContent="Showing "+matching.length+" of "+products.length+" products";grid.replaceChildren();
   for(const item of matching){
     const card=el("article","","card catalog-card");const image=el("div",String(item.index+1).padStart(2,"0"),"catalog-item-image");image.setAttribute("aria-label","Product image placeholder");
     const details=el("div","","catalog-item-details");details.append(el("p",item.category,"catalog-item-category"),el("h3",item.title),el("p","Demo rating "+(item.rating/10).toFixed(1)+" / 5","catalog-item-rating"));
     const bottom=el("div","","catalog-item-bottom");bottom.append(el("strong",money(item.cents),"catalog-item-price"),button("Add to cart",()=>{updateCart(item.id,1);notice.textContent="Added one demo item to cart.";},"primary"));
     details.append(bottom);card.append(image,details);grid.append(card);
   }
   if(!matching.length){const empty=el("div","","catalog-empty");empty.append(el("h3","No products found"),button("Reset filters",reset));grid.append(empty);}
 }
 draw();drawCart();
}

export const catalogCss=`
#app.focused-catalog{display:block;min-height:100vh}
#app.focused-catalog>main{width:100%;max-width:none;margin:0;padding:0 0 40px}
.catalog-topbar{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:16px max(16px,calc((100% - 1180px)/2));background:var(--nav-bg);color:var(--nav-fg);border-bottom:1px solid #8884}
.catalog-topbar>strong{font-size:20px}.catalog-topbar .source-navigation{flex:1;padding:0;justify-content:center}.catalog-cart-toggle{white-space:nowrap}
#app.focused-catalog .catalog-source-panel{min-height:var(--panel-height);padding:clamp(24px,5vw,72px) max(16px,calc((100% - 1180px)/2));box-sizing:border-box;display:flex;justify-content:center;flex-direction:column}
#app.focused-catalog .catalog-source-panel h1,#app.focused-catalog .catalog-source-panel h2{font-size:var(--panel-heading);margin:0 0 12px}
#app.focused-catalog .catalog-split-panel{flex-direction:row;align-items:center;gap:clamp(16px,4vw,48px)}
.catalog-panel-copy,.catalog-hero-media{min-width:0;flex:1}.catalog-hero-media{display:grid;place-items:center;min-height:240px;background:color-mix(in srgb,var(--panel-fg) 10%,var(--panel-bg));border:1px dashed #8887;border-radius:12px;color:var(--panel-fg)}
.catalog-section{width:min(calc(100% - 32px),var(--catalog-desktop-width,1180px));margin:40px auto;scroll-margin-top:16px}
.catalog-section>h2{margin:0;font-size:30px}.catalog-section>p{margin:5px 0 18px}
.catalog-categories{display:flex;gap:10px;flex-wrap:wrap;margin:18px 0 30px}
.catalog-categories button[aria-pressed=true]{background:var(--catalog-action-bg,var(--accent));color:var(--catalog-action-fg,var(--accent-text))}
.catalog-layout{display:grid;grid-template-columns:var(--catalog-desktop-sidebar,230px) minmax(0,1fr);gap:var(--catalog-desktop-gap,24px);align-items:start}
.catalog-stack-desktop .catalog-layout{grid-template-columns:minmax(0,1fr)}
.catalog-filters{border:1px solid #8884;border-radius:12px;padding:20px;background:var(--catalog-card-bg,var(--surface-bg));color:var(--catalog-card-fg,var(--surface-fg));min-width:0}
.catalog-filter-heading{display:flex;justify-content:space-between;align-items:center;gap:6px}.catalog-filter-heading h3{margin:0;font-size:18px}.catalog-filter-heading button{font-size:12px;padding:4px 6px}
.catalog-filters h4{margin:20px 0 10px;border-top:1px solid #8884;padding-top:18px;font-size:14px}
.catalog-radio{display:flex;align-items:center;gap:8px;margin:10px 0;font-size:13px}
.catalog-filters input[type=radio]{accent-color:var(--catalog-action-bg,var(--accent));margin:0}
.catalog-filters input[type=range],.catalog-filters select{width:100%;min-width:0;accent-color:var(--catalog-action-bg,var(--accent))}
.catalog-filters p{font-size:13px}.catalog-content{min-width:0}
.catalog-toolbar{display:flex;align-items:stretch;justify-content:space-between;gap:15px;margin-bottom:12px}
.catalog-toolbar>input{width:min(100%,400px);min-width:0}.catalog-toolbar>select{max-width:100%;min-width:0}
.catalog-results{font-size:13px;margin:0 0 14px}
#app.focused-catalog .catalog-grid{display:grid;grid-template-columns:repeat(var(--catalog-desktop-columns,3),minmax(0,1fr));gap:var(--catalog-desktop-card-gap,22px)}
#app.focused-catalog .catalog-card{padding:0;border:1px solid #8884;background:var(--catalog-card-bg,var(--surface-bg));color:var(--catalog-card-fg,var(--surface-fg));overflow:hidden;border-radius:12px;min-width:0}
.catalog-item-image{height:var(--catalog-desktop-image-height,210px);display:grid;place-items:center;background:color-mix(in srgb,currentColor 8%,transparent);font-size:36px;opacity:.8}
.catalog-item-details{padding:16px}.catalog-item-category{font-size:12px;text-transform:uppercase;margin:0 0 4px}.catalog-item-details h3{font-size:17px;margin:0 0 12px;line-height:1.3;min-height:2.6em}.catalog-item-rating{font-size:13px;margin:0 0 12px}.catalog-item-bottom{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px}.catalog-item-bottom strong{font-size:16px}.catalog-item-bottom button{font-size:13px;padding:8px 10px;background:var(--catalog-action-bg,var(--accent));color:var(--catalog-action-fg,var(--accent-text))}
.catalog-empty{grid-column:1/-1;text-align:center;padding:24px}.catalog-status{min-height:1em;font-size:13px}
.catalog-drawer{position:fixed;inset:0 0 0 auto;margin:0;width:min(100%,420px);max-width:100%;height:100%;max-height:100%;border:0;padding:18px;background:var(--bg);color:var(--fg);overflow:auto}
.catalog-drawer[open]{display:flex;flex-direction:column;gap:12px}.catalog-drawer::backdrop{background:#0007}.catalog-cart-header{display:flex;align-items:center;justify-content:space-between;gap:10px}.catalog-cart-header h2{font-size:22px;margin:0}.catalog-cart-lines{flex:1;overflow:auto}.catalog-cart-line{display:flex;align-items:center;gap:7px;flex-wrap:wrap;border-bottom:1px solid #8884;padding:10px 0}.catalog-cart-line h3{flex:1 0 100%;margin:0}.catalog-cart-line p{margin:0}.catalog-cart-line button{font-size:12px;padding:5px 8px}.catalog-total{font-size:18px}.catalog-checkout-notice{min-height:1em;margin:0}
@media(max-width:950px) and (min-width:681px){.catalog-layout{grid-template-columns:min(200px,var(--catalog-desktop-sidebar,200px)) minmax(0,1fr);gap:20px}#app.focused-catalog .catalog-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:680px){.catalog-topbar{padding:12px 16px;flex-wrap:wrap}.catalog-topbar>strong{font-size:16px}.catalog-topbar .source-navigation{order:3;flex-basis:100%}
#app.focused-catalog .catalog-source-panel{min-height:auto!important;width:100%!important;margin-left:0!important;padding:32px 16px}
#app.focused-catalog .catalog-source-panel h1{font-size:var(--catalog-mobile-title,32px)}#app.focused-catalog .catalog-source-panel h2{font-size:min(26px,var(--panel-heading))}
#app.focused-catalog .catalog-split-panel{flex-direction:column;align-items:stretch}.catalog-hero-media{min-height:240px}
.catalog-section{width:min(calc(100% - 30px),var(--catalog-mobile-width,390px));margin:30px auto}
.catalog-layout{grid-template-columns:minmax(0,1fr);gap:24px}.catalog-filters{padding:16px}.catalog-toolbar{flex-direction:column}.catalog-toolbar>input{width:100%}
#app.focused-catalog .catalog-grid{grid-template-columns:repeat(var(--catalog-mobile-columns,2),minmax(0,1fr));gap:var(--catalog-mobile-card-gap,12px)}
.catalog-item-image{height:var(--catalog-mobile-image-height,155px)}.catalog-item-details{padding:10px}.catalog-item-details h3{font-size:14px;min-height:3.9em}.catalog-item-category,.catalog-item-rating{font-size:11px}.catalog-item-bottom button{font-size:11px}.catalog-item-bottom strong{font-size:14px}
}
@media(max-width:370px){#app.focused-catalog .catalog-grid{grid-template-columns:1fr}}

/* Measured catalog sections have real category controls and headings, not
   an empty spacing shim. Optional geometry changes minimums only. */
.catalog-topbar{min-height:var(--catalog-desktop-hero-top,0px)}
#app.focused-catalog .catalog-first-panel{min-height:var(--catalog-desktop-hero-height,var(--panel-height))}
.catalog-category-strip{width:min(calc(100% - 32px),var(--catalog-desktop-width,1180px));margin:auto;min-height:var(--catalog-desktop-category-height,0px);display:flex;flex-direction:column;justify-content:center}
.catalog-category-strip h2{font-size:30px;margin:0 0 8px}.catalog-category-strip .catalog-categories{margin:14px 0}
.catalog-separated .catalog-section{margin:0 auto 32px}
.catalog-intro{min-height:var(--catalog-desktop-layout-offset,0px);display:flex;flex-direction:column;justify-content:center}
.catalog-intro h2{margin:0;font-size:30px}.catalog-intro p{margin:8px 0;max-width:800px}
.catalog-filters{min-height:var(--catalog-desktop-filter-height,0px)}
.catalog-tools{min-height:var(--catalog-desktop-toolbar-height,0px);display:flex;flex-direction:column;justify-content:flex-start}
#app.focused-catalog .catalog-card{min-height:var(--catalog-desktop-card-height,0px)}
.catalog-item-details h3{margin-bottom:8px}.catalog-item-rating{margin-bottom:8px}
@media(max-width:680px){
 .catalog-topbar{min-height:var(--catalog-mobile-hero-top,0px);padding:6px 16px;gap:4px}
 #app.focused-catalog .catalog-first-panel{min-height:var(--catalog-mobile-hero-height,0px)!important}
 .catalog-category-strip{width:min(calc(100% - 30px),var(--catalog-mobile-width,390px));min-height:var(--catalog-mobile-category-height,0px)}
 .catalog-category-strip h2,.catalog-intro h2{font-size:26px}
 .catalog-intro{min-height:var(--catalog-mobile-layout-offset,0px)}
 .catalog-filters{min-height:var(--catalog-mobile-filter-height,0px)}
 .catalog-layout{gap:var(--catalog-mobile-vertical-gap,24px)}
 .catalog-tools{min-height:var(--catalog-mobile-toolbar-height,0px)}
 #app.focused-catalog .catalog-card{min-height:var(--catalog-mobile-card-height,0px)}
}
`;
