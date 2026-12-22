import test from "node:test";
import assert from "node:assert/strict";
import { inferSpec } from "../lib/reconstruction/spec.mjs";
import { renderStandalone } from "../lib/reconstruction/runtime.mjs";
test("classifies evidence without hardcoded domain",()=>{
  for(const [title,profile] of [["Music and playlists","music"],["Shop products","commerce"],["Tasks and boards","workspace"],["Welcome","content"]])assert.equal(inferSpec({url:"https://example.com",title}).profile,profile);
});
test("records unsupported private integrations and strips source query",()=>{
  const s=inferSpec({url:"https://example.com/music?secret=x",title:"Music",buttons:["Play"]});
  assert.equal(s.source,"https://example.com/music");
  assert.equal(s.capabilities.find(x=>x.id==="play").basis,"observed-signal");
  assert.equal(s.capabilities.find(x=>x.id==="external").implementation,"unavailable");
});
test("source injection is inert",()=>{
  const result=renderStandalone({url:"https://example.com",title:"</script><script>alert(1)</script>",colors:{accent:"red;bad"}});
  assert(!result.html.includes("</script><script>alert(1)</script>"));assert.equal(result.spec.theme.accent,"#5b6cf0");
  assert(result.html.includes("connect-src 'none'"));
});
test("rejects credentials and non-web schemes",()=>{
  for(const url of ["file:///etc/passwd","https://user:pass@example.com"])assert.throws(()=>inferSpec({url}));
});
import { publicIPv4, validateUrl } from "../lib/reconstruction/capture.mjs";
test("capture rejects internal/special routes",()=>{
 for(const ip of ["127.0.0.1","169.254.169.254","10.0.0.1","192.168.1.1","100.64.2.3","198.18.0.1","::1"])assert.equal(publicIPv4(ip),false);
 assert.equal(publicIPv4("8.8.8.8"),true);
 for(const u of ["http://127.0.0.1","http://localhost","http://example.com:8080"])assert.throws(()=>validateUrl(u));
});
