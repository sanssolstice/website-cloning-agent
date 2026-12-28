import {parse,serialize,defaultTreeAdapter as adapter} from "parse5";

// Parse on the server, before Chromium sees the source. Browsers may start
// speculative connectivity for resource hints without an ordinary fetch event.
// Keep stylesheet references and source script evidence, but strip network
// hints, automatic refresh and base changes. Never execute or sanitize for
// public rendering; this document is only for restricted observation.
const CSP="default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; img-src 'none'; font-src 'none'; connect-src 'none'; object-src 'none'; frame-src 'none'; media-src 'none'; base-uri 'none'; form-action 'none'";
export function inertObservationMarkup(html){
  const document=parse(html,{scriptingEnabled:false});
  const stack=[document];let head;
  while(stack.length){
    const node=stack.pop(),tag=node.tagName;
    if(tag==="head"&&!head)head=node;
    const attrs=node.attrs||[],attr=name=>attrs.find(a=>a.name===name);
    if(tag==="base"||(tag==="meta"&&attr("http-equiv")?.value.trim().toLowerCase()==="refresh")){
      adapter.detachNode(node);continue;
    }
    if(tag==="link"){
      const rel=attr("rel"),tokens=rel?.value.toLowerCase().split(/\s+/)||[];
      if(!tokens.includes("stylesheet")){adapter.detachNode(node);continue;}
      // A mixed rel cannot preserve a speculative connection directive.
      rel.value="stylesheet";
    }
    if(node.childNodes)for(let i=node.childNodes.length-1;i>=0;i--)stack.push(node.childNodes[i]);
    if(node.content)stack.push(node.content);
  }
  if(!head)throw Error("Source markup could not be prepared.");
  const policy=adapter.createElement("meta","http://www.w3.org/1999/xhtml",[{name:"http-equiv",value:"Content-Security-Policy"},{name:"content",value:CSP}]);
  if(head.childNodes.length)adapter.insertBefore(head,policy,head.childNodes[0]);else adapter.appendChild(head,policy);
  return serialize(document,{scriptingEnabled:false});
}
