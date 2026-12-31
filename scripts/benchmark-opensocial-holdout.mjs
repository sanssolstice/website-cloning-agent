// Run only against the reviewed, pinned MIT OpenSocial demo as described in
// docs/eight-site-benchmark.md. No source credentials, remote media or accounts.
import {chromium} from "playwright";
import {captureRenderedSnapshot} from "../lib/reconstruction/capture.mjs";
import {planReconstruction} from "../lib/reconstruction/model.mjs";
import {renderStandalone} from "../lib/reconstruction/runtime.mjs";
import {verifyStandalone} from "../lib/reconstruction/verify.mjs";
import {writeFile,mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import assert from "node:assert/strict";
const origin=process.argv[2]||"http://127.0.0.1:3743";
assert.match(origin,/^http:\/\/127\.0\.0\.1:\d{4,5}$/);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true});
const source=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:"block"}),outbound=[],errors=[];
await source.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin===origin)return r.continue();outbound.push(u.origin);return r.abort();});
const page=await source.newPage();page.on("pageerror",e=>errors.push(e.name));
page.setDefaultTimeout(15000);
const dismiss=async()=>{const dialog=page.getByRole("dialog",{name:"You are looking at demo data"});if(await dialog.count())await page.getByRole("button",{name:"Keep looking around"}).click();};
const sourceMetrics=async()=>{const a=page.locator("article[data-feed-card]").first();return a.evaluate(n=>{const b=n.getBoundingClientRect(),s=getComputedStyle(n);return {x:b.x,y:b.y,width:b.width,height:b.height,bg:s.backgroundColor,text:s.color};});};
let dir;
try{
  await page.goto(origin,{timeout:180000});await page.locator("article[data-feed-card]").first().waitFor({timeout:180000});await dismiss();const desktop=await sourceMetrics();await page.setViewportSize({width:390,height:844});const mobile=await sourceMetrics();await page.setViewportSize({width:1440,height:900});
  // CSS is included only in the inert snapshot observer, never emitted.
  const rendered=await page.evaluate(()=>{const css=Array.from(document.styleSheets).map(s=>{try{return Array.from(s.cssRules).map(r=>r.cssText).join("\n");}catch{return "";}}).join("\n");const clone=document.documentElement.cloneNode(true);clone.querySelectorAll("script,link,style").forEach(x=>x.remove());clone.querySelectorAll("video").forEach(x=>{x.removeAttribute("src");x.removeAttribute("poster");});clone.querySelector("head").append(Object.assign(document.createElement("style"),{textContent:css}));return "<!doctype html>"+clone.outerHTML;});
  const first=page.locator("article[data-feed-card]").first(),id=await first.getAttribute("data-feed-card"),post=()=>page.locator('article[data-feed-card="'+id+'"]');
  const engage=async(name,action)=>{const response=page.waitForResponse(r=>r.url()===origin+"/api/engage"&&r.request().method()==="POST"&&r.request().postDataJSON()?.action===action);await post().getByRole("button",{name,exact:true}).click();const res=await response;assert(res.ok());const json=await res.json();assert.equal(json.ok,true);return json;};
  const beforeLike=await post().getByRole("button",{name:/^(?:Undo like|Like)$/}).getAttribute("aria-pressed");
  if(beforeLike==="true")await engage("Undo like","like");
  const like=await engage("Like","like");assert(like.viewerActions.includes("like"));
  const beforeSaved=await post().getByRole("button",{name:/^(?:Remove bookmark|Bookmark)$/}).getAttribute("aria-pressed");
  if(beforeSaved==="true")await engage("Remove bookmark","bookmark");
  const save=await engage("Bookmark","bookmark");assert(save.viewerActions.includes("bookmark"));
  const beforeRepost=await post().getByRole("button",{name:/^(?:Undo repost|Repost)$/}).getAttribute("aria-pressed");
  if(beforeRepost==="true")await engage("Undo repost","repost");
  const repost=await engage("Repost","repost");assert(repost.viewerActions.includes("repost"));
  await page.reload();await post().waitFor({state:"attached",timeout:60000});await dismiss();assert.equal(await post().getByRole("button",{name:"Undo like"}).getAttribute("aria-pressed"),"true");assert.equal(await post().getByRole("button",{name:"Remove bookmark"}).getAttribute("aria-pressed"),"true");assert.equal(await post().getByRole("button",{name:"Undo repost"}).getAttribute("aria-pressed"),"true");
  await post().getByRole("link",{name:"Reply to this post"}).click();await page.locator("textarea").waitFor({timeout:60000});await dismiss();await page.locator("textarea").fill("Local holdout reply");const replyResponse=page.waitForResponse(r=>r.url()===origin+"/api/compose"&&r.request().method()==="POST");await page.getByRole("button",{name:"Reply",exact:true}).click();assert((await replyResponse).ok());await page.getByText("Local holdout reply",{exact:true}).first().waitFor({timeout:30000});
  await page.getByRole("navigation",{name:"Primary"}).filter({visible:true}).getByRole("link",{name:"Compose",exact:true}).click();await page.getByLabel("Post text").waitFor({timeout:60000});await dismiss();await page.getByLabel("Post text").fill("Original independent holdout post");const postResponse=page.waitForResponse(r=>r.url()===origin+"/api/compose"&&r.request().method()==="POST");await page.getByRole("button",{name:"Post",exact:true}).click();assert((await postResponse).ok());
  await page.getByRole("navigation",{name:"Primary"}).filter({visible:true}).getByRole("link",{name:"Profile",exact:true}).click();await dismiss();await page.getByText("Original independent holdout post",{exact:true}).first().waitFor({timeout:60000});assert.deepEqual(outbound,[]);assert.deepEqual(errors,[]);
  console.log(JSON.stringify({source:"Open Social",pin:"8f15d09554be96a9f779c72ea394243233c7c852",sourceChecks:["like","bookmark","repost","reload","reply","compose","profile"],desktop,mobile,outbound:outbound.length}));
  const evidence=await captureRenderedSnapshot("https://independent-social.invalid/",rendered);
  assert(evidence.socialSignals?.postCount>=2);assert.equal(evidence.links.length,0);assert.equal(evidence.records.length,0);assert.equal(evidence.images.length,0);assert.deepEqual(evidence.metadata,[]);
  const plan=await planReconstruction(evidence,{env:{RECON_MODEL_ENABLED:"1"},fetchImpl:()=>{throw Error("Unexpected model call");}});assert.equal(plan.planning.modelAttempted,false);
  const result=renderStandalone(evidence,plan),verification=await verifyStandalone(result);assert.equal(verification.status,"local-checks-passed",JSON.stringify(verification.checks));
  console.log(JSON.stringify({generated:result.spec.socialGeometry,checks:verification.checks,planning:plan.planning}));
  // Test actual downloadable file, not just a virtual browser origin.
  dir=await mkdtemp(join(tmpdir(),"recon-social-export-"));const path=join(dir,"feed.html");await writeFile(path,result.html);const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:"block"});try{
    const requests=[];await ctx.route("**/*",r=>r.request().url().startsWith("file:")?r.continue():(requests.push(r.request().url()),r.abort()));const p=await ctx.newPage();await p.goto(pathToFileURL(path).href);await p.getByRole("button",{name:"Compose",exact:true}).click();await p.getByLabel("Post text").fill("Offline file test");await p.getByRole("button",{name:"Post locally"}).click();await p.reload();await p.getByRole("button",{name:"Profile",exact:true}).click();assert.equal(await p.getByText("Offline file test",{exact:true}).count(),2);assert.deepEqual(requests,[]);console.log("PASS standalone file composition and reload; zero outbound requests");
  }finally{await ctx.close();}
}finally{await source.close();await browser.close();if(dir)await rm(dir,{recursive:true,force:true});}
