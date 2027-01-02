import {testAudioFile} from "./test-audio.mjs";
import { chromium } from "playwright";
import {colorHex} from "./spec.mjs";
import {withVerificationBrowser,VerificationLifecycleError} from "./verification-lifetime.mjs";
export function compareCollection(reference,measured){
  return ["desktop","mobile"].map(key=>{
    const source=reference?.[key]??null,output=measured?.[key]??null;
    return {label:key==="desktop"?"Desktop collection":"Mobile collection",source,output,status:source===null||output===null?"unobserved":source===output?"match":"different"};
  });
}
export function comparePalette(reference,measured){
  return [["background","Page background"],["text","Page text"],["accent","Primary button"],["accentText","Primary button text"],["surface","Card surface"],["surfaceText","Card text"],["navigation","Navigation surface"],["navigationText","Navigation text"]].map(([key,label])=>{
    const source=colorHex(reference?.[key]),output=colorHex(measured?.[key]);
    return {label,source,output,status:source===null||output===null?"unobserved":source===output?"match":"different"};
  });
}
export function compareTypography(reference,measured){
  return [["desktopBody","Desktop body"],["desktopHeading","Desktop heading"],["mobileBody","Mobile body"],["mobileHeading","Mobile heading"]].map(([key,label])=>{
    const source=reference?.[key],output=measured?.[key];
    if(!Number.isFinite(source)||!Number.isFinite(output))return {label,source:Number.isFinite(source)?source:null,output:Number.isFinite(output)?output:null,delta:null,status:"unobserved"};
    const delta=Math.round((output-source)*10)/10;
    return {label,source,output,delta,status:Math.abs(delta)<=2?"within-2px":"different"};
  });
}
/** Verify the controlled export, not the original website or an unobserved backend. */
export async function verifyStandalone(result){
  const checks=[];
  const measured={},collection={},palette={};
  const run=async browser=>{
    const context=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:"block"});
    const outbound=[],errors=[];
    await context.route("**/*",r=>{outbound.push(r.request().url());return r.abort();});
    const page=await context.newPage();page.setDefaultTimeout(3500);
    page.on("pageerror",error=>errors.push(error.name));
    const check=(name,passed)=>{checks.push({name,passed:Boolean(passed)});};
    // A synthetic local origin gives document storage realistic reload
    // semantics without serving or requesting any external site.
    if(result.spec.extensions?.social||result.spec.extensions?.documents||result.spec.extensions?.chat||result.spec.extensions?.blockEditor||result.spec.extensions?.localAudio||result.spec.extensions?.ride||result.spec.extensions?.catalog){
      await context.route("http://reconstruction.invalid/local-documents",r=>r.fulfill({contentType:"text/html",body:result.html}));
      await page.goto("http://reconstruction.invalid/local-documents",{waitUntil:"domcontentloaded",timeout:8000});
    }else await page.setContent(result.html,{waitUntil:"domcontentloaded",timeout:8000});
    const main=page.locator("main");
    await main.waitFor();
    check("Desktop layout",await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    if(result.spec.landing){
      const expected=result.spec.landing;
      check("Source navigation labels and order",JSON.stringify(await page.locator(".source-navigation button").allTextContents())===JSON.stringify(expected.navigation));
      check("Source landing hierarchy and order",JSON.stringify(await page.locator(".source-panel h1,.source-panel h2").allTextContents())===JSON.stringify(expected.blocks.map(b=>b.title)));
      if(expected.blocks.some(b=>b.raster)){
        const images=await page.locator(".source-raster").evaluateAll(async nodes=>Promise.all(nodes.map(async n=>{try{await n.decode();return n.complete&&n.naturalWidth>0&&n.src.startsWith("data:image/");}catch{return false;}})));
        check("Permissioned hero images decode locally",images.length===expected.blocks.filter(b=>b.raster).length&&images.every(Boolean));
      }
      if(expected.geometry){
        const widths=await page.locator(".source-panel").evaluateAll(nodes=>nodes.map(n=>({x:n.getBoundingClientRect().x/innerWidth*100,width:n.getBoundingClientRect().width/innerWidth*100})));
        check("Source section horizontal geometry",widths.length===expected.geometry.positions.length&&widths.every((b,i)=>Math.abs(b.x-(expected.geometry.positions[i].start-1))<1.1&&Math.abs(b.width-expected.geometry.positions[i].span)<1.1));
        const first=expected.geometry.positions[0];
        if(first.start===1&&first.span===100)check("First source section spans page",await page.locator(".source-panel").first().evaluate(n=>n.getBoundingClientRect().width>=innerWidth-2));
      }else check("First source section spans page",await page.locator(".source-panel").first().evaluate(n=>n.getBoundingClientRect().width>=innerWidth-2));
    }
    const typography=()=>page.evaluate(()=>({body:parseFloat(getComputedStyle(document.body).fontSize),heading:parseFloat(getComputedStyle(document.querySelector(".source-panel h1, header h1")).fontSize)}));
    const desktop=await typography();measured.desktopBody=desktop.body;measured.desktopHeading=desktop.heading;
    const measuredPalette=await page.evaluate(catalog=>{
      const read=selector=>{const node=document.querySelector(selector);if(!node)return {};const s=getComputedStyle(node);return {background:s.backgroundColor,text:s.color};};
      const body=read("body"),button=read(catalog?".catalog-card button.primary":"button.primary"),card=read(".card"),nav=read(catalog?".catalog-topbar":"aside");
      return {background:body.background,text:body.text,accent:button.background,accentText:button.text,surface:card.background,surfaceText:card.text,navigation:nav.background,navigationText:nav.text};
    },Boolean(result.spec.extensions?.catalog));Object.assign(palette,measuredPalette);
    if(result.spec.extensions?.kanban){
      const laneCount=()=>page.locator(".board-column").evaluateAll(nodes=>nodes.filter(node=>Math.abs(node.getBoundingClientRect().top-nodes[0].getBoundingClientRect().top)<4).length);
      check("Three desktop Kanban lanes",await laneCount()===3);
      await page.setViewportSize({width:390,height:844});
      if(result.spec.boardGeometry?.mobile?.mode==="scroll"&&["row","scroll"].includes(result.spec.boardGeometry?.desktop?.mode)){
        check("Source-style mobile Kanban horizontal scrolling",await laneCount()===3&&await page.locator(".kanban-grid").evaluate(n=>n.scrollWidth>n.clientWidth&&getComputedStyle(n).overflowX==="auto")&&await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      }else if(result.spec.boardGeometry?.mobile?.mode==="row"&&["row","scroll"].includes(result.spec.boardGeometry?.desktop?.mode)){check("Source-style mobile Kanban lanes",await laneCount()===3&&await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}else check("Stacked mobile Kanban lanes",await laneCount()===1);
      await page.setViewportSize({width:1440,height:900});
    }
    const measureColumns=()=>page.locator("main .grid > article").evaluateAll(nodes=>{
      if(nodes.length<3)return null;
      const boxes=nodes.map(n=>n.getBoundingClientRect()),firstY=Math.min(...boxes.map(b=>b.top));
      return boxes.filter(b=>Math.abs(b.top-firstY)<=4).length;
    });
    collection.desktop=await measureColumns();
    await page.setViewportSize({width:390,height:844});
    collection.mobile=await measureColumns();
    await page.setViewportSize({width:1440,height:900});
    const workflowOrder=await page.locator("main > [data-workflow]").evaluateAll(nodes=>nodes.map(x=>x.dataset.workflow));
    check("Planned workflow order rendered",JSON.stringify(workflowOrder)===JSON.stringify(result.spec.workflowOrder));
    const profile=result.spec.profile;
    if(result.spec.extensions?.social){
      const nav=page.getByRole("navigation",{name:"Local navigation"}),card=page.locator(".social-card").first(),click=name=>nav.getByRole("button",{name,exact:true}).click();
      const compare=async g=>card.evaluate((n,b)=>{const r=n.getBoundingClientRect();return Math.abs(r.x-b.x)<=2&&Math.abs(r.y-b.y)<=2&&Math.abs(r.width-b.width)<=2&&Math.abs(r.height-b.height)<=2;},g);
      if(result.spec.socialGeometry?.desktop&&result.spec.socialGeometry?.mobile){check("Social desktop post geometry",await compare(result.spec.socialGeometry.desktop));await page.setViewportSize({width:390,height:844});check("Social mobile post geometry",await compare(result.spec.socialGeometry.mobile));await page.setViewportSize({width:1440,height:900});}
      const like=card.getByRole("button",{name:"Like",exact:true});await like.click();check("Local like toggles",await card.getByRole("button",{name:"Undo like"}).getAttribute("aria-pressed")==="true");
      await card.getByRole("button",{name:"Bookmark",exact:true}).click();await click("Saved");check("Saved filter isolates one post",await page.locator(".social-card").count()===1);
      await page.reload();await click("Saved");check("Local like and bookmark survive reload",await card.getByRole("button",{name:"Undo like"}).isVisible()&&await card.getByRole("button",{name:"Remove bookmark"}).isVisible());
      await card.getByRole("button",{name:"Reply",exact:true}).click();await card.getByLabel("Reply text").fill("<b>Local test reply</b>");await card.getByRole("button",{name:"Reply locally"}).click();check("Reply is literal inert text",await card.locator(".social-reply-list").getByText("<b>Local test reply</b>",{exact:true}).isVisible()&&await card.locator(".social-reply-list b").count()===0);
      await click("Compose");await page.getByLabel("Post text").fill("Original local verification note");await page.getByRole("button",{name:"Post locally"}).click();check("New post is shown on local profile",await card.getByText("Original local verification note",{exact:true}).count()===2);
      await page.reload();await click("Profile");check("Composed post survives reload",await card.getByText("Original local verification note",{exact:true}).count()===2);
      await click("Saved");await card.getByRole("button",{name:"Reply",exact:true}).click();check("Reply survives reload",await card.locator(".social-reply-list").getByText("<b>Local test reply</b>",{exact:true}).isVisible());
      if(result.spec.extensions.socialRepost){await card.getByRole("button",{name:"Repost",exact:true}).click();check("Local repost toggles",await card.getByRole("button",{name:"Undo repost"}).getAttribute("aria-pressed")==="true");}
      await card.getByRole("button",{name:"Remove bookmark"}).click();check("Remove bookmark updates saved filter",await page.locator(".social-card").count()===0);
      await page.evaluate(source=>localStorage.setItem("recon-social-v1:"+source,JSON.stringify([{id:1,body:"corrupt"}])),result.spec.source);await page.reload();check("Corrupt feed state resets to synthetic examples",await page.locator(".social-card").count()===3);
    }else if(profile==="music"){
      await page.getByLabel("New playlist").fill("Verification playlist");
      await page.getByRole("button",{name:"Create playlist"}).click();
      await page.getByRole("button",{name:"Add to Verification playlist"}).first().click();
      await page.getByRole("button",{name:"Verification playlist",exact:true}).click();
      check("Playlist creation and editing",await page.locator("article").count()===1);
      await page.getByRole("article").getByRole("button",{name:"Play",exact:true}).click();
      await page.waitForFunction(()=>document.querySelector("audio")?.currentTime>0,{},{timeout:3500});
      check("Actual audio playback",await page.locator("audio").evaluate(a=>!a.paused&&a.currentTime>0));
      const track=await page.locator("#playing").textContent();
      await page.getByRole("button",{name:"Next",exact:true}).click();
      check("Playlist-aware queue",await page.locator("#playing").textContent()===track);
      await page.waitForFunction(()=>!document.querySelector("audio").paused);
      await page.getByRole("button",{name:"Repeat",exact:true}).click();
      check("Repeat playback",await page.locator("audio").evaluate(x=>x.loop));
      await page.getByRole("button",{name:"Pause",exact:true}).click();
    }else if(result.spec.extensions?.catalog){
      const records=result.spec.content.records,grid=page.locator(".catalog-grid"),names=()=>grid.locator("article h3").allTextContents();
      const search=page.getByLabel("Search products"),price=page.getByLabel("Maximum demo price"),rating=page.getByLabel("Minimum demo rating"),sort=page.getByLabel("Sort products"),clear=page.getByRole("button",{name:"Clear all",exact:true});
      check("All observed product labels rendered",JSON.stringify(await names())===JSON.stringify(records.map(r=>r.label)));
      await search.fill(records[0].label);check("Catalog search matches product",JSON.stringify(await names())===JSON.stringify([records[0].label]));await clear.click();
      const group=records[0].group;await page.getByLabel("Category: "+group,{exact:true}).check();check("Catalog category radio filter",JSON.stringify(await names())===JSON.stringify(records.filter(r=>r.group===group).map(r=>r.label)));
      const cap=Math.min(...records.filter(r=>r.group===group).map(r=>r.demoPrice));await price.fill(String(cap));check("Combined category and price cap",JSON.stringify(await names())===JSON.stringify(records.filter(r=>r.group===group&&r.demoPrice<=cap).map(r=>r.label)));
      await clear.click();await rating.selectOption("45");check("Demo rating filter",JSON.stringify(await names())===JSON.stringify(records.filter(r=>r.demoRating>=45).map(r=>r.label)));
      await clear.click();await sort.selectOption("high");check("Price descending sort",JSON.stringify(await names())===JSON.stringify([...records].sort((a,b)=>b.demoPrice-a.demoPrice).map(r=>r.label)));
      await sort.selectOption("low");check("Price ascending sort",JSON.stringify(await names())===JSON.stringify([...records].sort((a,b)=>a.demoPrice-b.demoPrice).map(r=>r.label)));
      await sort.selectOption("rating");check("Rating sort",JSON.stringify(await names())===JSON.stringify([...records].sort((a,b)=>b.demoRating-a.demoRating).map(r=>r.label)));
      await search.fill("no-such-local-product-9876");check("Empty catalog state",await grid.getByRole("heading",{name:"No products found"}).isVisible());await grid.getByRole("button",{name:"Reset filters"}).click();check("Catalog reset",JSON.stringify(await names())===JSON.stringify(records.map(r=>r.label)));
      const first=records[0],sum=n=>"Cart subtotal · $"+(first.demoPrice*n).toFixed(2);
      await grid.getByRole("button",{name:"Add to cart",exact:true}).first().click();await page.getByRole("button",{name:"Cart (1)",exact:true}).click();
      check("Catalog drawer exact total",await page.getByText(sum(1),{exact:true}).isVisible());
      await page.getByRole("button",{name:"Increase quantity",exact:true}).click();check("Catalog quantity increases",await page.getByText(sum(2),{exact:true}).isVisible());
      await page.reload();await page.getByRole("button",{name:"Cart (2)",exact:true}).click();check("Catalog cart survives reload",await page.getByText(sum(2),{exact:true}).isVisible());
      await page.getByRole("button",{name:"Decrease quantity",exact:true}).click();check("Catalog quantity decreases",await page.getByText(sum(1),{exact:true}).isVisible());
      await page.getByRole("button",{name:"Preview simulated checkout",exact:true}).click();check("Explicit demo checkout",await page.getByText("Demo checkout only. No order or payment sent.",{exact:true}).isVisible());
      await page.getByRole("button",{name:"Remove",exact:true}).click();check("Catalog remove and empty cart",await page.getByText(sum(0),{exact:true}).isVisible()&&await page.getByRole("button",{name:"Preview simulated checkout",exact:true}).isDisabled());
      await page.keyboard.press("Escape");check("Cart drawer closes on Escape",!(await page.locator(".catalog-drawer").evaluate(d=>d.open)));
      await page.evaluate(({source,id})=>localStorage.setItem("recon-catalog-v1:"+source,JSON.stringify([{id,qty:1000}])),{source:result.spec.source,id:JSON.stringify([first.label,first.group])});await page.reload();check("Tampered cart fails closed",await page.getByRole("button",{name:"Cart (0)",exact:true}).isVisible());
    }else if(profile==="commerce"){
      const expectedPrice=result.spec.content.records[0]?.demoPrice??24;
      const product=result.spec.content.records[0]?.label;
      if(product){
        await page.getByLabel("Search",{exact:true}).fill(product);
        check("Observed product label searchable",await page.locator("article").getByRole("heading",{name:product,exact:true}).isVisible());
      }
      await page.getByRole("button",{name:"Add to cart"}).first().click();
      await page.getByRole("button",{name:"Cart (1)",exact:true}).click();
      check("Cart total",await page.getByText("Cart subtotal · $"+expectedPrice).isVisible());
      await page.getByRole("button",{name:"Add to cart"}).click();
      check("Cart quantity increases",await page.getByText("Cart subtotal · $"+expectedPrice*2).isVisible()&&await page.getByText("Qty 2",{exact:true}).isVisible());
      await page.getByRole("button",{name:"Decrease quantity"}).click();
      check("Cart quantity decreases",await page.getByText("Cart subtotal · $"+expectedPrice).isVisible()&&await page.getByText("Qty 1",{exact:true}).isVisible());
      await page.getByRole("button",{name:"Place demo order"}).click();
      check("Demo order",await page.getByText("Demo order 1 saved locally. No payment made.").isVisible());
    }else if(profile==="workspace"){
      await page.getByLabel("New task").fill("Verification task");
      if(result.spec.extensions?.kanban){
        if(await page.getByText("Card fields",{exact:true}).count())await page.getByText("Card fields",{exact:true}).click();
        await page.getByLabel("Task description",{exact:true}).fill("Verification notes");
        await page.getByLabel("Task priority",{exact:true}).selectOption("high");
        await page.getByLabel("Task labels (comma separated)",{exact:true}).fill("test-label");
      }
      await page.getByRole("button",{name:"Add task"}).click();
      const status=page.getByLabel("Task status: Verification task");
      if(result.spec.extensions?.kanban){
        const todo=page.getByRole("region",{name:"To do column"}),progress=page.getByRole("region",{name:"In progress column"});
        const card=todo.locator("article").filter({has:page.getByRole("heading",{name:"Verification task",exact:true})});
        check("New task starts in To do column",await card.count()===1);
        check("Kanban description, priority, and labels",await card.getByText("Verification notes",{exact:true}).isVisible()&&await card.getByText("Priority: high",{exact:true}).isVisible()&&await card.getByText("#test-label",{exact:true}).isVisible());
        await page.getByLabel("Search",{exact:true}).fill("not-present");check("Kanban search excludes unmatched card",await card.count()===0);
        await page.getByLabel("Search",{exact:true}).fill("test-label");check("Kanban search matches labels",await card.count()===1);
        await page.getByLabel("Search",{exact:true}).fill("");
        await card.dragTo(progress);check("Kanban drag moves task",await progress.getByRole("heading",{name:"Verification task",exact:true}).count()===1&&await status.inputValue()==="In progress");
      }
      await status.selectOption("Done");
      check("Task creation and status",await status.inputValue()==="Done");
      if(result.spec.extensions?.kanban)check("Accessible status control moves card",await page.getByRole("region",{name:"Done column"}).getByRole("heading",{name:"Verification task",exact:true}).count()===1);
      await page.locator("article").filter({has:page.getByRole("heading",{name:"Verification task",exact:true})}).getByRole("button",{name:"Delete"}).click();
      check("Task deletion",await page.getByRole("heading",{name:"Verification task",exact:true}).count()===0);
      if(result.spec.extensions?.taskList){
        for(const title of ["First local task","Second local task"]){await page.getByLabel("New task").fill(title);await page.getByRole("button",{name:"Add task"}).click();}
        await page.getByRole("checkbox",{name:"Complete task: First local task"}).check();
        await page.getByRole("button",{name:"Active tasks",exact:true}).click();
        check("Active task filter",await page.locator("article h3").allTextContents().then(x=>x.length===1&&x[0]==="Second local task"));
        await page.getByRole("button",{name:"Completed tasks",exact:true}).click();
        check("Completed task filter",await page.locator("article h3").allTextContents().then(x=>x.length===1&&x[0]==="First local task"));
        await page.getByRole("button",{name:"Mark all complete"}).click();
        check("Bulk task completion",await page.getByLabel("Task progress").textContent()==="0 active · 2 completed");
        await page.getByRole("button",{name:"Clear completed"}).click();
        check("Clear completed local tasks",await page.locator("article").count()===0&&await page.getByLabel("Task progress").textContent()==="0 active · 0 completed");
        await page.getByRole("button",{name:"All tasks",exact:true}).click();
      }
    }else if(profile==="analytics"){
      const range=page.getByLabel("Metric time range");
      const visits=page.locator("article").filter({has:page.getByRole("heading",{name:"Visits",exact:true})});
      const before=Number(await visits.locator("[data-metric-value]").textContent());
      await range.selectOption("30");
      const after=Number(await visits.locator("[data-metric-value]").textContent());
      check("Metric date-range calculation",before===120&&after===456);
      await page.getByLabel("Search",{exact:true}).fill("sessions");
      check("Metric search and chart",await page.locator("article").count()===1&&await page.locator(".metric-bar").count()===1);
    }else if(result.spec.workflowOrder.includes("collection")){
      const heading=result.spec.content.headings[0];
      if(heading){
        await page.getByLabel("Search",{exact:true}).fill(heading);
        check(result.spec.content.metadataOnly?"Search synthetic metadata examples":"Search observed content",await page.locator("article").getByRole("heading",{name:heading,exact:true}).first().isVisible());
        await page.getByRole("button",{name:"Save",exact:true}).first().click();
        await page.getByRole("button",{name:"Saved",exact:true}).click();
        check("Reading list",await page.locator("article").getByRole("heading",{name:heading,exact:true}).first().isVisible());
      }else{
        check("No captured headings (content interaction not verified)",false);
      }
    }
    if(result.spec.extensions?.sortable){
      // Return to the main collection and clear any query before verifying order.
      await page.locator("aside button").first().click();
      await page.getByLabel("Search",{exact:true}).fill("");
      if(result.spec.extensions?.taskList){
        for(const title of ["Zulu local task","Alpha local task"]){await page.getByLabel("New task").fill(title);await page.getByRole("button",{name:"Add task"}).click();}
      }
      const sort=page.getByLabel("Sort items");await sort.selectOption("asc");
      const titles=await page.locator("article h3").allTextContents();
      check("Local collection sorting",titles.length>1&&titles.every((x,i)=>i===0||titles[i-1].localeCompare(x)<=0));
    }
    if(result.spec.extensions?.grouped){
      await page.locator("aside button").first().click();
      const section=page.getByLabel("Collection section");
      const group=result.spec.content.records.find(r=>r.group).group;
      await section.selectOption(group);
      const titles=await page.locator("article h3").allTextContents();
      const allowed=result.spec.content.records.filter(r=>r.group===group).map(r=>r.label);
      check("Observed collection section filter",titles.length>0&&titles.every(t=>allowed.includes(t)));
      await section.selectOption("");
    }
    if(result.spec.extensions?.paginated){
      await page.locator("aside button").first().click();
      await page.getByLabel("Search",{exact:true}).fill("");
      const first=await page.locator("article h3").allTextContents();
      await page.getByRole("button",{name:"Next page",exact:true}).click();
      const second=await page.locator("article h3").allTextContents();
      check("Collection pagination",first.length===6&&second.length>0&&second.every(t=>!first.includes(t)));
      await page.getByRole("button",{name:"Previous page",exact:true}).click();
      check("Return to first collection page",JSON.stringify(await page.locator("article h3").allTextContents())===JSON.stringify(first));
    }
    if(result.spec.extensions?.detailView){
      await page.locator("aside button").first().click();
      const title=await page.locator("article h3").first().textContent();
      await page.getByRole("button",{name:"Open details"}).first().click();
      check("Local collection details",await page.locator("article").count()===1&&await page.locator("article h3").textContent()===title);
      await page.getByRole("button",{name:"Back to collection"}).click();
      check("Return from collection details",await page.getByRole("button",{name:"Open details"}).count()>0);
    }
    if(result.spec.extensions?.chat){
      const chat=page.getByRole("region",{name:"Local chat workspace"});
      await chat.getByLabel("Channel name").fill("verification");
      await chat.getByRole("button",{name:"Create channel",exact:true}).click();
      await chat.getByLabel("Type a message").fill("Synthetic verification message");
      await chat.getByRole("button",{name:"Send",exact:true}).click();
      check("Local chat channel and send",await chat.getByRole("log").getByText("Synthetic verification message",{exact:true}).isVisible());
      await chat.getByRole("button",{name:"# general",exact:true}).click();
      check("Channel message isolation",await chat.getByRole("log").getByText("Synthetic verification message",{exact:true}).count()===0);
      await page.reload();await chat.getByRole("button",{name:"# verification",exact:true}).click();
      check("Chat reload persistence",await chat.getByRole("log").getByText("Synthetic verification message",{exact:true}).isVisible());
      await chat.getByLabel("Search messages").fill("not-present");check("Chat message search",await chat.getByRole("log").getByText("No matching messages",{exact:true}).isVisible());
      await chat.getByLabel("Search messages").fill("verification");check("Chat matching search",await chat.getByRole("log").getByText("Synthetic verification message",{exact:true}).isVisible());
      await page.setViewportSize({width:390,height:844});await chat.getByRole("button",{name:"Channels",exact:true}).click();await chat.getByRole("button",{name:"# general",exact:true}).click();
      check("Mobile chat channel navigation",await chat.getByRole("heading",{name:"# general",exact:true}).isVisible()&&await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await page.setViewportSize({width:1440,height:900});
    }
    if(result.spec.extensions?.ride){
      const region=page.getByRole("region",{name:"Simulated ride planner"}),click=name=>region.getByRole("button",{name,exact:true}).click();
      const select=async(label,q,choice)=>{await region.getByLabel(label).fill(q);await click(choice);};
      const search=region.getByRole("button",{name:"Search",exact:true});
      check("Ride requires both selected demo places",await search.isDisabled());
      await select("Pickup location","North","North Station");await select("Drop-off location","North","North Station");
      check("Identical endpoints denied",await search.isDisabled());
      await select("Drop-off location","Cedar","Cedar Library");await click("Search");
      check("Three deterministic vehicle quotes",await region.getByRole("button",{name:"Car · ₹130 demo fare",exact:true}).isVisible()&&await region.getByRole("button",{name:"Bike · ₹60 demo fare",exact:true}).isVisible()&&await region.getByRole("button",{name:"Auto · ₹90 demo fare",exact:true}).isVisible());
      await click("Car · ₹130 demo fare");check("Selected vehicle and fare",await region.getByText("Estimated demo fare: ₹130",{exact:true}).isVisible());
      await click("Change vehicle");await click("Bike · ₹60 demo fare");await click("Confirm simulated ride");
      check("Ride confirmation is explicitly simulated",await region.getByRole("heading",{name:"Looking for a simulated driver",exact:true}).isVisible());
      await page.reload();check("Saved simulation resumes without remote account",await region.getByRole("heading",{name:"Looking for a simulated driver",exact:true}).isVisible()&&await region.getByText("Estimated demo fare: ₹60",{exact:true}).isVisible());
      await click("Simulate driver match");await click("Simulate trip start");await click("Simulate trip completion");
      check("Local simulated trip lifecycle",await region.getByRole("heading",{name:"Simulated trip completed",exact:true}).isVisible());
      await click("Plan another trip");
      await select("Pickup location","West","West Market");await select("Drop-off location","River","Riverside Park");await click("Search");await click("Auto · ₹90 demo fare");await click("Confirm simulated ride");await click("Cancel simulated ride");
      check("Cancel clears simulated route",await region.getByLabel("Pickup location").inputValue()===""&&await search.isDisabled());
      await region.getByLabel("Pickup location").fill("<img src=x onerror=alert(1)>");
      check("Unrecognized free text stays inert and is not persisted",await search.isDisabled()&&await page.locator("img").count()===0&&!await page.evaluate(()=>JSON.stringify(localStorage).includes("onerror")));
      await page.evaluate(()=>{const k=Object.keys(localStorage).find(x=>x.startsWith("recon-ride-v1:"));localStorage.setItem(k,JSON.stringify({from:"external-address",to:"cedar",vehicle:"car",stage:"moving"}));});
      await page.reload();check("Corrupt local ride state rejected",await region.getByLabel("Pickup location").inputValue()===""&&await search.isDisabled());
      if(result.spec.rideGeometry?.desktop&&result.spec.rideGeometry?.mobile){
        const compare=async expected=>region.locator(".ride-panel").evaluate((n,b)=>{const r=n.getBoundingClientRect();return Math.abs(r.x-b.left)<=2&&Math.abs(r.width-b.width)<=2&&Math.abs(r.y-b.top)<=2;},expected);
        check("Ride desktop panel geometry",await compare(result.spec.rideGeometry.desktop));await page.setViewportSize({width:390,height:844});check("Ride mobile panel geometry",await compare(result.spec.rideGeometry.mobile));await page.setViewportSize({width:1440,height:900});
      }
    }
    if(result.spec.extensions?.localAudio){
      const region=page.getByRole("region",{name:"Local audio player"}),audio=region.locator("audio"),click=name=>region.getByRole("button",{name,exact:true}).click();
      await region.getByLabel("Local audio files").setInputFiles([testAudioFile("A.wav",220),testAudioFile("B.wav",330)]);
      await page.waitForFunction(()=>document.querySelector(".local-audio-panel audio")?.duration>=10);
      check("Audio file selection and queue",await region.locator(".local-audio-track").count()===2);
      await click("Play");await page.waitForFunction(()=>!document.querySelector(".local-audio-panel audio")?.paused&&document.querySelector(".local-audio-panel audio").currentTime>0.05);await click("Pause");
      check("Audio playback and pause",await audio.evaluate(n=>n.paused&&n.currentTime>0));
      await region.getByLabel("Seek",{exact:true}).evaluate(n=>{n.value=500;n.dispatchEvent(new Event("input",{bubbles:true}));});
      await page.waitForFunction(()=>Math.abs(document.querySelector(".local-audio-panel audio").currentTime-6)<.3);
      await region.getByLabel("Volume").evaluate(n=>{n.value=25;n.dispatchEvent(new Event("input",{bubbles:true}));});
      check("Audio seek and volume",await audio.evaluate(n=>Math.abs(n.currentTime-6)<.3&&Math.abs(n.volume-.25)<.01));
      await click("Next");check("Audio next track",await region.getByRole("heading",{name:"B.wav",exact:true}).isVisible());await click("Previous");
      check("Audio previous track",await region.getByRole("heading",{name:"A.wav",exact:true}).isVisible());
      await click("Repeat");check("Audio repeat",await audio.evaluate(n=>n.loop));
      await region.getByLabel("Search local tracks").fill("B.wav");check("Audio search",await region.locator(".local-audio-track").count()===1);await region.getByLabel("Search local tracks").fill("");
      await click("Remove track 2");check("Audio remove track",await region.locator(".local-audio-track").count()===1);
      if(result.spec.audioGeometry?.desktop&&result.spec.audioGeometry?.mobile){
        const compare=async expected=>region.locator(".local-audio-panel").evaluate((n,b)=>{const r=n.getBoundingClientRect();return Math.abs(r.x-b.left)<=2&&Math.abs(r.width-b.width)<=2&&Math.abs(r.y-b.top)<=2;},expected);
        check("Audio desktop geometry",await compare(result.spec.audioGeometry.desktop));await page.setViewportSize({width:390,height:844});check("Audio mobile geometry",await compare(result.spec.audioGeometry.mobile));await page.setViewportSize({width:1440,height:900});
      }
      await page.reload();check("Local audio files not persisted",await region.locator(".local-audio-track").count()===0);
    }
    if(result.spec.extensions?.blockEditor){
      const region=page.getByRole("region",{name:"Local block editor"});
      const click=name=>region.getByRole("button",{name,exact:true}).click();
      const first=region.getByLabel("Block 1 text",{exact:true});
      await first.press("/");await click("Insert Heading block");await first.fill("Independent heading");
      await click("Add block");await click("Insert Checklist block");
      await region.getByLabel("Block 2 text",{exact:true}).fill("Independent task");await region.getByLabel("Complete block 2").check();
      await click("Move block 2 up");await click("Save JSON");
      const saved=JSON.parse(await region.getByLabel("Saved document JSON").textContent());
      check("Block toolbox and editable types",saved.blocks.length===2&&saved.blocks[0].kind==="checklist"&&saved.blocks[0].done&&saved.blocks[0].text==="Independent task"&&saved.blocks[1].kind==="heading"&&saved.blocks[1].text==="Independent heading");
      await click("Read only");
      check("Read-only stops block mutation",await first.evaluate(n=>n.readOnly)&&await region.getByRole("button",{name:"Add block",exact:true}).isDisabled()&&await region.getByLabel("Complete block 1").isDisabled());
      await click("Enable editing");await page.reload();
      check("Block editor reload persistence",await first.inputValue()==="Independent task"&&await region.getByLabel("Complete block 1").isChecked());
      await click("Delete block 2");check("Block editor deletion",await region.getByLabel("Block 2 text",{exact:true}).count()===0);
      if(result.spec.blockEditorGeometry?.desktop&&result.spec.blockEditorGeometry?.mobile){
        const measure=()=>region.locator(".block-editor-page").evaluate(n=>({left:Math.round(n.getBoundingClientRect().x),width:Math.round(n.getBoundingClientRect().width)}));
        const compare=async expected=>{const b=await measure();return Math.abs(b.left-expected.left)<=2&&Math.abs(b.width-expected.width)<=2;};
        check("Block editor desktop column geometry",await compare(result.spec.blockEditorGeometry.desktop));
        await page.setViewportSize({width:390,height:844});check("Block editor mobile column geometry",await compare(result.spec.blockEditorGeometry.mobile));await page.setViewportSize({width:1440,height:900});
      }
    }
    if(result.spec.extensions?.documents){
      const region=page.getByRole("region",{name:"Local document workspace"});
      const click=label=>region.getByRole("button",{name:label,exact:true}).click();
      const title=region.getByLabel("Page title",{exact:true});
      await title.fill("Research notebook");await click("Save page title");
      await click("Add paragraph block");await region.getByLabel("Block 1 text",{exact:true}).fill("Original local note");await click("Save block 1");
      await click("New child page");await title.fill("Methods");await click("Save page title");
      await click("Add heading block");await region.getByLabel("Block 1 text",{exact:true}).fill("Experiment");await click("Save block 1");
      await click("Add checklist block");await region.getByLabel("Block 2 text",{exact:true}).fill("Collect observations");await click("Save block 2");
      await region.getByLabel("Complete block 2").check();await click("Move block 2 up");
      check("Document nested pages and block reorder",await region.getByText("Child of Research notebook",{exact:true}).isVisible()&&await region.getByLabel("Block 1 text",{exact:true}).inputValue()==="Collect observations"&&await region.getByLabel("Complete block 1").isChecked()&&await region.getByRole("heading",{name:"Experiment",exact:true}).isVisible());
      await page.reload({waitUntil:"domcontentloaded"});
      check("Document reload retains selected page, order and completion",await title.inputValue()==="Methods"&&await region.getByLabel("Block 1 text",{exact:true}).inputValue()==="Collect observations"&&await region.getByLabel("Complete block 1").isChecked());
      await click("Open page: Research notebook");
      check("Parent document isolated from child edits",await region.getByLabel("Block 1 text",{exact:true}).inputValue()==="Original local note"&&await region.getByRole("button",{name:"Delete page",exact:true}).isDisabled());
      await click("Open page: Methods");await click("Delete block 2");
      check("Document block deletion",await region.getByLabel("Block 2 text",{exact:true}).count()===0);
      page.once("dialog",dialog=>dialog.accept());await click("Delete page");
      check("Document child deletion and parent restored",await title.inputValue()==="Research notebook"&&await region.getByRole("button",{name:"Open page: Methods",exact:true}).count()===0);
    }
    if(result.spec.extensions?.videoPlayer){
      const region=page.getByRole("region",{name:"Local video player"}),player=region.locator("video");
      if(result.spec.focusedVideo){
        const dimensions=()=>player.evaluate(v=>{const r=v.getBoundingClientRect();return {width:r.width,left:r.x,top:r.y};});
        const observed=result.spec.videoGeometry;
        // Horizontal width and height are independently compared in the
        // holdout; this internal check verifies the measured centered width.
        for(const key of ["desktop","mobile"]){if(key==="mobile")await page.setViewportSize({width:390,height:844});const source=observed[key],actual=await dimensions();
          const centered=Math.abs(source.left-(source.viewport-source.width)/2)<=2;
          if(centered)check("Focused video "+key+" width",Math.abs(actual.width-source.width)<=2&&Math.abs(actual.left-source.left)<=2);
        }
        await page.setViewportSize({width:1440,height:900});
      }

      await region.getByRole("button",{name:"Play clip",exact:true}).click();
      await page.waitForFunction(()=>document.querySelector("video")?.currentTime>0.1,{},{timeout:3500});
      check("Actual offline silent video playback",await player.evaluate(v=>!v.paused&&v.videoWidth>0&&v.currentTime>0.1&&v.currentSrc.startsWith("blob:")));
      await region.getByRole("button",{name:"Pause clip",exact:true}).click();
      await region.getByRole("button",{name:"Seek to middle",exact:true}).click();
      await page.waitForFunction(()=>{const v=document.querySelector("video");return !v.seeking&&Math.abs(v.currentTime-v.duration/2)<.15;});
      check("Video seek and pause",await player.evaluate(v=>v.paused&&Math.abs(v.currentTime-v.duration/2)<.15));
      const timeline=region.getByLabel("Seek",{exact:true}),volume=region.getByLabel("Volume",{exact:true});
      await timeline.focus();await timeline.press("Home");await page.waitForFunction(()=>document.querySelector("video").currentTime<.1);
      check("Video timeline keyboard seek",await player.evaluate(v=>v.paused&&v.currentTime<.1));
      await region.getByRole("button",{name:"Mute",exact:true}).click();
      check("Video mute state",await player.evaluate(v=>v.muted));
      await region.getByRole("button",{name:"Unmute",exact:true}).click();
      await volume.focus();await volume.press("Home");await volume.press("ArrowRight");
      check("Video volume state",await player.evaluate(v=>!v.muted&&v.volume>0&&v.volume<1));
      await region.getByRole("button",{name:"Loop clip",exact:true}).click();
      check("Video loop state",await player.evaluate(v=>v.loop));
      await region.getByRole("button",{name:"Loop clip",exact:true}).click();
      await region.getByLabel("Playback speed").selectOption("1.5");
      await region.getByRole("button",{name:"Captions",exact:true}).click();
      check("Video playback rate and local captions",await player.evaluate(v=>v.playbackRate===1.5&&v.textTracks[0].mode==="showing"&&v.textTracks[0].cues.length===2));
      const first=await player.evaluate(v=>v.currentSrc);
      await region.getByRole("button",{name:"Next clip",exact:true}).click();
      await page.waitForFunction(old=>{const v=document.querySelector("video");return v.currentSrc!==old&&v.currentTime>0.1&&!v.paused;},first);
      check("Video queue switches real local media",await region.getByLabel("Playing sample").textContent()==="Hue-shift study");
      await region.getByRole("button",{name:"Pause clip",exact:true}).click();
      await region.getByLabel("Search clips").fill("Hue");
      check("Video search",await region.getByRole("button",{name:"Watch Hue-shift study",exact:true}).isVisible()&&await region.getByRole("button",{name:"Watch Color motion study",exact:true}).count()===0);
      await region.getByRole("button",{name:"Save clip: Hue-shift study",exact:true}).click();
      await region.getByLabel("Search clips").fill("");
      await region.getByRole("button",{name:"Saved clips",exact:true}).click();
      check("Video saved filter",await region.getByRole("button",{name:"Watch Hue-shift study",exact:true}).isVisible()&&await region.getByRole("button",{name:"Watch Color motion study",exact:true}).count()===0);
    }
    if(result.spec.extensions?.calculator){
      const calc=page.getByRole("region",{name:"Basic calculator"}),display=calc.getByLabel("Calculator display");
      for(const label of ["2","Add","3","Multiply","4","Equals"])await calc.getByRole("button",{name:label,exact:true}).click();
      check("Arithmetic precedence",await display.textContent()==="14");
      await calc.getByRole("button",{name:"Clear",exact:true}).click();
      await calc.focus();for(const key of ["1","2","/","0","Enter"])await calc.press(key);
      check("Division by zero handled",await display.textContent()==="Cannot divide by zero");
      await calc.press("Escape");for(const key of ["1",".","5","+","2",".","5","Enter"])await calc.press(key);
      check("Keyboard decimal calculation and reset",await display.textContent()==="4");
    }
    if(result.spec.extensions?.tableColumns?.length){
      const section=page.getByRole("region",{name:"Local data table"}),column=result.spec.extensions.tableColumns.find(c=>c.sortable);
      const sortButton=section.getByRole("button",{name:"Sort by "+column.label,exact:true}),index=result.spec.extensions.tableColumns.indexOf(column);
      const values=()=>section.locator("tbody tr").evaluateAll((rows,i)=>rows.map(row=>row.cells[i].textContent),index);
      const initial=await values();
      await sortButton.click();const asc=await values();
      await sortButton.press("Enter");const desc=await values();
      check("Independent table sorting and keyboard reversal",initial.length===6&&JSON.stringify(asc)!==JSON.stringify(initial)&&JSON.stringify(desc)===JSON.stringify([...asc].reverse())&&await sortButton.locator("..").getAttribute("aria-sort")==="descending");
      await section.getByLabel("Filter example rows").fill(asc[0]);
      check("Local table row filter",await section.locator("tbody tr").count()>0&&await section.locator("tbody tr").count()<6);
      await section.getByLabel("Filter example rows").fill("");
      check("Table filter reset",await section.locator("tbody tr").count()===6);
    }
    if(result.spec.extensions?.conversions?.length){
      const cases={temperature:["0","32 Fahrenheit","32","0 Celsius"],distance:["1.609344","1 Miles","1","1.609344 Kilometres"],mass:["0.45359237","1 Pounds","1","0.45359237 Kilograms"]};
      for(const kind of result.spec.extensions.conversions){
        const [x,y,z,w]=cases[kind],amount=page.getByLabel(kind+" amount"),direction=page.getByLabel(kind+" direction"),output=page.getByLabel(kind+" result");
        await amount.fill(x);check("Standard "+kind+" conversion",await output.textContent()===y);
        await direction.selectOption("reverse");await amount.fill(z);check("Reverse "+kind+" conversion",await output.textContent()===w);
        await amount.fill("");check("Empty "+kind+" input safely handled",await output.textContent()==="Enter a number");
      }
    }
    if(result.spec.extensions?.checklist?.length){
      const section=page.getByRole("region",{name:"Local checklist"}),boxes=section.getByRole("checkbox"),total=result.spec.extensions.checklist.length;
      const count=section.getByLabel("Checklist progress");
      check("Checklist starts with no imported state",await count.textContent()==="0 of "+total+" completed"&&await boxes.count()===total);
      await boxes.first().check();await boxes.nth(1).check();
      check("Checklist progress calculation",await count.textContent()==="2 of "+total+" completed");
      await page.locator("aside button").first().click();
      check("Checklist state survives local navigation",await boxes.first().isChecked()&&await boxes.nth(1).isChecked());
      await section.getByRole("button",{name:"Reset checklist"}).click();
      check("Checklist reset",await count.textContent()==="0 of "+total+" completed"&&!(await boxes.first().isChecked())&&!(await boxes.nth(1).isChecked()));
    }
    if(result.spec.extensions?.tabs?.length){
      const tablist=page.getByRole("tablist",{name:"Observed tabs"}),tabs=tablist.getByRole("tab"),panels=page.getByRole("tabpanel"),labels=result.spec.extensions.tabs;
      const disabled=new Set(result.spec.extensions.disabledTabIndices||[]),enabled=labels.map((_,i)=>i).filter(i=>!disabled.has(i)),first=enabled[0],second=enabled[1],last=enabled.at(-1),vertical=result.spec.extensions.tabOrientation==="vertical";
      check("Tabs start with a single local panel",await tabs.nth(first).getAttribute("aria-selected")==="true"&&await panels.count()===1);
      if(disabled.size){
        let correct=true;
        for(const index of disabled){const tab=tabs.nth(index);correct&&=await tab.isDisabled()&&await tab.getAttribute("tabindex")==="-1";await tab.evaluate(n=>n.click());}
        check("Disabled tabs cannot be activated",correct&&await tabs.nth(first).getAttribute("aria-selected")==="true");
      }
      await tabs.nth(second).click();
      check("Tab click selects the correct local panel",await tabs.nth(second).getAttribute("aria-selected")==="true"&&await panels.count()===1&&await panels.getByRole("heading",{name:labels[second],exact:true}).isVisible());
      if(vertical){check("Vertical tab orientation",await tablist.getAttribute("aria-orientation")==="vertical");const next=enabled[2]??first;await tabs.nth(second).press("ArrowDown");check("Vertical keyboard moves to the next enabled tab",await tabs.nth(next).getAttribute("aria-selected")==="true"&&await tabs.nth(next).evaluate(n=>document.activeElement===n));}
      await tabs.nth(vertical?(enabled[2]??first):second).press("Home");
      check("Keyboard tab selection and focus",await tabs.nth(first).evaluate(n=>document.activeElement===n)&&await tabs.nth(first).getAttribute("aria-selected")==="true"&&await panels.getByRole("heading",{name:labels[first],exact:true}).isVisible());
      await tabs.nth(first).press(vertical?"ArrowUp":"ArrowLeft");
      check("Keyboard tab navigation wraps",await tabs.nth(last).evaluate(n=>document.activeElement===n)&&await tabs.nth(last).getAttribute("aria-selected")==="true"&&await panels.getByRole("heading",{name:labels[last],exact:true}).isVisible());
    }
    if(result.spec.extensions?.nativeSelect){
      const data=result.spec.extensions.nativeSelect,select=page.getByRole("combobox",{name:data.label,exact:true}),out=page.getByLabel("Local selected choice");
      const enabled=Array.from({length:data.count},(_,i)=>i).filter(i=>!data.disabled.includes(i));
      const selected=()=>select.evaluate(n=>n.selectedIndex);
      check("Native selection structural count and disabled choices",await select.count()===1&&await select.locator("option").count()===data.count&&JSON.stringify(await select.locator("option").evaluateAll(os=>os.flatMap((o,i)=>o.disabled?[i]:[])))===JSON.stringify(data.disabled));
      check("Native select starts at first enabled local choice",await selected()===enabled[0]&&await out.textContent()==="Choice "+(enabled[0]+1));
      await select.press("ArrowDown");check("Native select keyboard skips disabled choices",await selected()===enabled[1]&&await out.textContent()==="Choice "+(enabled[1]+1));
      await select.press("End");check("Native select End reaches final enabled choice",await selected()===enabled.at(-1)&&await out.textContent()==="Choice "+(enabled.at(-1)+1));
      await select.press("Home");check("Native select Home reaches first enabled choice",await selected()===enabled[0]&&await out.textContent()==="Choice "+(enabled[0]+1));
    }
    if(result.spec.extensions?.nativeRange){
      const r=result.spec.extensions.nativeRange,slider=page.getByRole("slider",{name:r.label,exact:true}),out=page.getByLabel("Local range value");
      check("Native range bounds and step preserved",await slider.count()===1&&Number(await slider.getAttribute("min"))===r.min&&Number(await slider.getAttribute("max"))===r.max&&Number(await slider.getAttribute("step"))===r.step);
      check("Native range starts with a local midpoint",Math.abs(Number(await slider.inputValue())-(r.min+r.step*Math.round((r.max-r.min)/r.step/2)))<1e-8&&await out.textContent()===await slider.inputValue());
      await slider.press("Home");check("Native range Home reaches minimum",Number(await slider.inputValue())===r.min&&Number(await out.textContent())===r.min);
      await slider.press("ArrowRight");check("Native range keyboard respects step",Math.abs(Number(await slider.inputValue())-(r.min+r.step))<1e-8&&await out.textContent()===await slider.inputValue());
      await slider.press("End");check("Native range End reaches maximum",Number(await slider.inputValue())===r.max&&Number(await out.textContent())===r.max);
      await slider.press("ArrowRight");check("Native range clamps at maximum",Number(await slider.inputValue())===r.max);
    }
    if(result.spec.extensions?.faq){
      const disclosure=page.locator("details").first();
      await disclosure.locator("summary").click();check("Expandable demo help",await disclosure.evaluate(x=>x.open));
      await disclosure.locator("summary").click();check("Collapse demo help",await disclosure.evaluate(x=>!x.open));
      if(result.spec.extensions.disclosures?.length){
        const topics=page.getByRole("region",{name:result.spec.extensions.disclosureKind==="standalone"?"Observed disclosure topics":"Observed FAQ topics"}).locator("details");
        check("Observed disclosure labels preserved",JSON.stringify(await topics.locator("summary").allTextContents())===JSON.stringify(result.spec.extensions.disclosures));
        await topics.nth(0).locator("summary").press("Enter");await topics.nth(1).locator("summary").press("Space");
        if(result.spec.extensions.disclosureExclusive===true){
          check("Exclusive keyboard disclosure activation",!(await topics.nth(0).evaluate(x=>x.open))&&await topics.nth(1).evaluate(x=>x.open));
          await topics.nth(1).locator("summary").press("Enter");
          check("Exclusive disclosure can close without opening another",!(await topics.nth(0).evaluate(x=>x.open))&&!(await topics.nth(1).evaluate(x=>x.open)));
          await topics.nth(0).locator("summary").click();
          check("Exclusive disclosure can reopen",await topics.nth(0).evaluate(x=>x.open)&&!(await topics.nth(1).evaluate(x=>x.open)));
        }else{
          check("Independent keyboard disclosure activation",await topics.nth(0).evaluate(x=>x.open)&&await topics.nth(1).evaluate(x=>x.open));
          await topics.nth(0).locator("summary").press("Enter");
          check("Disclosure collapse preserves other open topic",!(await topics.nth(0).evaluate(x=>x.open))&&await topics.nth(1).evaluate(x=>x.open));
        }
      }
    }
    if(result.spec.routes?.length){
      const route=result.spec.routes.find(r=>r.records?.length)||result.spec.routes[0];
      await page.locator(`button[data-route="${route.id}"]`).click();
      check("Observed page navigation",await page.locator("main").getByRole("heading",{name:route.title,exact:true}).first().isVisible());
      if(route.records?.length){
        const label=route.records[0].label,searchRoute=page.getByLabel("Search this page"),records=page.getByRole("region",{name:"Observed page records"});
        await searchRoute.fill(label);
        check("Search observed secondary-page labels",await records.getByRole("heading",{name:label,exact:true}).first().isVisible());
        await records.getByRole("button",{name:"Save label: "+label,exact:true}).first().click();
        await page.getByRole("button",{name:"Saved route items"}).click();
        check("Save and filter secondary-page labels",await records.locator("article").count()===1);
        await page.getByRole("button",{name:"Return to prototype"}).click();
        await page.locator(`button[data-route="${route.id}"]`).click();
        await page.getByRole("button",{name:"Saved route items"}).click();
        check("Secondary-page saved labels survive navigation",await records.getByRole("heading",{name:label,exact:true}).first().isVisible()&&await records.locator("article").count()===1);
      }
      await page.getByRole("button",{name:"Return to prototype"}).click();
      check("Return from observed page",await page.getByRole("button",{name:"Return to prototype"}).count()===0);
    }
    await page.setViewportSize({width:390,height:844});
    const mobile=await typography();measured.mobileBody=mobile.body;measured.mobileHeading=mobile.heading;
    check("Mobile layout",await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    check("No outbound network",outbound.length===0);
    check("No uncaught runtime errors",errors.length===0);
    return {status:checks.every(c=>c.passed)?"local-checks-passed":"local-checks-failed",checks,visualAudit:compareTypography(result.spec.visualReference,measured),paletteAudit:comparePalette(result.spec.paletteReference,palette),collectionAudit:compareCollection(result.spec.collectionReference,collection)};
  };
  try{
    return await withVerificationBrowser({launch:()=>chromium.launch({headless:true,executablePath:process.env.RECON_CHROMIUM_PATH||undefined,timeout:8000}),execute:run});
  }catch(error){
    // Never expose browser/provider errors, paths, or captured page text.
    // Report a fixed lifecycle category; completed checks are not a pass
    // unless the entire owned process was also closed successfully.
    const reason=error instanceof VerificationLifecycleError?({
      "execution-deadline":"Browser verification exceeded its time budget",
      "launch-failed":"Browser could not launch",
      "cleanup-deadline":"Browser cleanup exceeded its time budget",
      "cleanup-failed":"Browser cleanup failed",
    })[error.code]:undefined;
    return {status:"local-checks-incomplete",checks:[...checks,{name:"Browser verification could not complete",passed:false},...(reason?[{name:reason,passed:false}]:[])],visualAudit:compareTypography(result.spec.visualReference,measured),paletteAudit:comparePalette(result.spec.paletteReference,palette),collectionAudit:compareCollection(result.spec.collectionReference,collection)};
  }
}
