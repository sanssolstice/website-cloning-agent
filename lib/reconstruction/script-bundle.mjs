// Shared structural allowlist; host capture separately resolves/pins public IPs.
export const MAX_SCRIPT_BYTES=256*1024,MAX_SCRIPTS=3;
export function safeScript(raw,root){
  try{
    const base=new URL(root),u=new URL(raw,base);
    if(!["http:","https:"].includes(base.protocol)||base.username||base.password||base.port||u.origin!==base.origin||u.username||u.password||u.search||u.hash||u.pathname.length>240||!/^\/[a-z0-9/_.-]+\.m?js$/i.test(u.pathname))return null;
    if(/(?:^|[\/_-])(?:login|logout|auth|account|admin|api|token|password|checkout|payment|delete|download)(?:[\/._-]|$)/i.test(u.pathname))return null;
    return u.href;
  }catch{return null;}
}
export function validateBundle(bundle){
  if(!bundle||typeof bundle.url!=="string"||!Array.isArray(bundle.scripts)||bundle.scripts.length>MAX_SCRIPTS||Object.keys(bundle).some(k=>!["url","scripts"].includes(k)))throw Error("Invalid bundle");
  const base=new URL(bundle.url);
  if(!["http:","https:"].includes(base.protocol)||base.username||base.password||base.port||base.search||base.hash||base.href.length>2048)throw Error("Invalid document URL");
  const seen=new Set();
  for(const script of bundle.scripts){
    if(!script||typeof script.url!=="string"||safeScript(script.url,base.href)!==script.url||typeof script.body!=="string"||Buffer.byteLength(script.body)>MAX_SCRIPT_BYTES||seen.has(script.url)||script.url===base.href||Object.keys(script).some(k=>!["url","body"].includes(k)))throw Error("Invalid script resource");
    seen.add(script.url);
  }
  return {url:base.href,scripts:bundle.scripts};
}
