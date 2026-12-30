// Conservative root-only benchmark access policy. This is not a license to
// copy a site. Explicit disallow rules for either this agent or user-directed
// ChatGPT fetches take precedence; ambiguous robots documents are not fetched.
export function rootRobotsDecision(body) {
  if(typeof body!=="string"||!body.trim()||Buffer.byteLength(body)>512*1024||/<html|<!doctype/i.test(body))return "unknown";
  const groups=[];let group=null;
  for(const raw of body.split(/\r?\n/)){
    const line=raw.split("#",1)[0].trim();
    const match=/^(user-agent|allow|disallow)\s*:\s*(.*)$/i.exec(line);
    if(!match)continue;
    const key=match[1].toLowerCase(),value=match[2].trim().toLowerCase();
    if(key==="user-agent"){
      if(!group||group.rules.length){group={agents:[],rules:[]};groups.push(group);}
      group.agents.push(value);
    }else if(group)group.rules.push({key,path:value});
  }
  if(!groups.length)return "unknown";
  const matches=(path)=>{
    if(!path)return false;
    const end=path.endsWith("$"),p=end?path.slice(0,-1):path;
    const escaped=p.split("*").map(x=>x.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")).join(".*");
    try{return new RegExp("^"+escaped+(end?"$":"")).test("/");}catch{return true;}
  };
  // Also honor explicit user-fetch agent restrictions, even when generic
  // crawler access is allowed. Do not impersonate another user agent.
  for(const agent of ["reconstructionlab","chatgpt-user","oai-searchbot"]){
    const applicable=groups.flatMap(g=>g.agents.filter(a=>a==="*"||agent.startsWith(a)).map(a=>({specificity:a==="*"?0:a.length,rules:g.rules})));
    if(!applicable.length)continue;
    const specificity=Math.max(...applicable.map(x=>x.specificity));
    const rules=applicable.filter(x=>x.specificity===specificity).flatMap(x=>x.rules).filter(x=>matches(x.path));
    const max=Math.max(-1,...rules.map(x=>x.path.replace(/[*$]/g,"").length));
    if(rules.some(x=>x.key==="disallow"&&x.path.replace(/[*$]/g,"").length===max)&&!rules.some(x=>x.key==="allow"&&x.path.replace(/[*$]/g,"").length===max))return "disallowed";
  }
  return "allowed";
}
