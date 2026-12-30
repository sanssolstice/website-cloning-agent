// Holdout examples of intentionally unsupported source controls. This gate
// tests honest coverage reporting, not reconstruction of the original widget.
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {chromium} from "playwright";
import {capturePublicWebsite,observeHtml} from "../lib/reconstruction/capture.mjs";
import {renderStandalone} from "../lib/reconstruction/runtime.mjs";
import {verifyStandalone} from "../lib/reconstruction/verify.mjs";
const cases=[
 {name:"combobox",url:"https://www.w3.org/WAI/ARIA/apg/patterns/combobox/examples/combobox-select-only/",id:"selectionControls",label:"Source selection menus, listboxes or radio controls"},
 {name:"slider",url:"https://www.w3.org/WAI/ARIA/apg/patterns/slider/examples/slider-rating/",id:"rangeControls",label:"Source range or numeric controls"},
 {name:"accordion",url:"https://www.w3.org/WAI/ARIA/apg/patterns/accordion/examples/accordion/",id:"unmappedDisclosures",label:"Source disclosure or accordion controls"}
];
const fixtureDir=process.env.RECON_HOLDOUT_HTML_DIR;
for(const c of cases){
 const evidence=fixtureDir?await observeHtml(await readFile(join(fixtureDir,c.name+".html"),"utf8"),c.url):await capturePublicWebsite(c.url);
 const result=renderStandalone(evidence);
 const limitation=result.spec.interfaceLimits.find(x=>x.id===c.id);
 assert(limitation&&limitation.count>=1&&limitation.status==="source-behavior-not-reconstructed",JSON.stringify({case:c.name,limits:result.spec.interfaceLimits}));
 const verification=await verifyStandalone(result);
 assert.equal(verification.status,"local-checks-passed",JSON.stringify(verification));
 const browser=await chromium.launch({executablePath:process.env.RECON_CHROMIUM_PATH||undefined,headless:true});
 try{
  const context=await browser.newContext({offline:true,viewport:{width:390,height:844}}),page=await context.newPage();
  const requests=[];page.on("request",r=>{if(/^https?:/i.test(r.url()))requests.push(r.url());});
  await page.setContent(result.html);
  assert(await page.getByText("Source behavior not reconstructed:",{exact:false}).isVisible());
  assert(await page.getByText(c.label,{exact:false}).isVisible());
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.deepEqual(requests,[]);
  await context.close();
 }finally{await browser.close();}
 console.log("PASS: "+(fixtureDir?"downloaded public HTML observation":"direct public URL")+" "+c.name+" reports unsupported "+c.id+" ("+limitation.count+"); independent runtime checks pass without source behavior claims");
}
