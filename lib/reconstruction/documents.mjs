// Independent document workspace. No source content, backend, or HTML is imported.
// This function is serialized into the controlled offline runtime.
export function documentWorkspace({e,button,key}){
  const section=e("section","","help local-documents");
  section.setAttribute("aria-label","Local document workspace");
  const storageKey=key+":documents:v1", kinds=["paragraph","heading","checklist"];
  const initial=()=>({pages:[{id:1,parent:null,title:"Untitled page",blocks:[]}],active:1,next:2});
  let data=initial(),storageOK=true,expectedRaw=null;
  const preview=location.href==="about:srcdoc"&&self.origin==="null";
  const valid=x=>{
    if(!x||!Array.isArray(x.pages)||x.pages.length<1||x.pages.length>40||!Number.isSafeInteger(x.next)||x.next<2)return false;
    const ids=new Set();
    for(const p of x.pages){
      if(!p||!Number.isSafeInteger(p.id)||p.id<1||p.id>=x.next||ids.has(p.id)||typeof p.title!=="string"||!p.title.trim()||p.title.length>100||!Array.isArray(p.blocks)||p.blocks.length>60)return false;
      ids.add(p.id);
      for(const b of p.blocks)if(!b||!kinds.includes(b.kind)||typeof b.text!=="string"||b.text.length>2000||typeof b.done!=="boolean"||(b.kind!=="checklist"&&b.done))return false;
    }
    if(!ids.has(x.active))return false;
    for(const p of x.pages){
      let cursor=p,depth=0,visited=new Set([p.id]);
      while(cursor.parent!==null){
        if(!Number.isSafeInteger(cursor.parent)||visited.has(cursor.parent)||++depth>4)return false;
        visited.add(cursor.parent);cursor=x.pages.find(q=>q.id===cursor.parent);if(!cursor)return false;
      }
    }
    return true;
  };
  try{
    const raw=preview?null:localStorage.getItem(storageKey);expectedRaw=raw;
    if(raw!==null){if(raw.length>6_000_000)throw Error();const parsed=JSON.parse(raw);if(!valid(parsed))throw Error();data=parsed;}
  }catch{storageOK=false;}
  const status=e("p");status.setAttribute("role","status");
  const fail=()=>{storageOK=false;draw();status.textContent="Document storage is unavailable or invalid. No changes were saved. Existing data was not overwritten.";};
  const commit=mutate=>{
    if(!storageOK)return;
    try{
      // Re-read before editing, never overwrite a newer state from another tab.
      const raw=preview?null:localStorage.getItem(storageKey);
      if(raw!==expectedRaw){fail();return;}
      const next=JSON.parse(JSON.stringify(data));mutate(next);
      if(!valid(next)){status.textContent="Workspace limit reached or invalid edit.";return;}
      if(!preview){const serialized=JSON.stringify(next);localStorage.setItem(storageKey,serialized);expectedRaw=serialized;}data=next;draw();status.textContent=preview?"Changed in this temporary preview. Download for persistent edits.":"Saved on this browser.";
    }catch{fail();}
  };
  const pageOf=x=>x.pages.find(p=>p.id===x.active);
  const field=(tag,label,value,max)=>{const n=e(tag);n.setAttribute("aria-label",label);n.value=value;n.maxLength=max;n.disabled=!storageOK;return n;};
  const action=(label,fn,disabled=false)=>{const n=button(label,fn);n.disabled=!storageOK||disabled;return n;};
  function depth(p){let d=0;while(p.parent!==null){p=data.pages.find(q=>q.id===p.parent);d++;}return d;}
  function draw(){
    section.replaceChildren(e("h2","Local document workspace"),e("p","Create your own pages and blocks. Source documents and accounts are not imported. Changes stay in this browser."),status);
    if(preview)section.append(e("p","Temporary preview only. Download and open the export for persistent editing."));
    if(!storageOK){status.textContent="Document storage is unavailable or invalid. Reload after resolving storage. Existing data was not overwritten.";return;}
    const layout=e("div","","document-layout"),tree=e("nav","","document-tree"),editor=e("div","","document-editor");
    tree.setAttribute("aria-label","Document pages");
    function children(parent,level){
      for(const p of data.pages.filter(q=>q.parent===parent)){
        const row=e("div","","document-tree-row");row.classList.add("depth-"+level);
        const open=action(p.title,()=>commit(x=>{x.active=p.id;}));open.setAttribute("aria-label","Open page: "+p.title);if(p.id===data.active)open.setAttribute("aria-current","page");row.append(open);tree.append(row);children(p.id,level+1);
      }
    }
    children(null,0);
    const selected=pageOf(data),create=parent=>commit(x=>{const id=x.next++;x.pages.push({id,parent,title:"Untitled page "+id,blocks:[]});x.active=id;});
    tree.append(action("New root page",()=>create(null),data.pages.length>=40),action("New child page",()=>create(selected.id),data.pages.length>=40||depth(selected)>=4));
    editor.append(e("h3",selected.title),e("p",selected.parent===null?"Root page":"Child of "+data.pages.find(p=>p.id===selected.parent).title));
    const rename=field("input","Page title",selected.title,100);
    editor.append(rename,action("Save page title",()=>{if(rename.value.trim())commit(x=>{pageOf(x).title=rename.value.trim();});}));
    const hasChildren=data.pages.some(p=>p.parent===selected.id);
    editor.append(action("Delete page",()=>{if(confirm("Delete this local page and its blocks?"))commit(x=>{x.pages=x.pages.filter(p=>p.id!==selected.id);x.active=selected.parent??x.pages[0].id;});},hasChildren||data.pages.length===1));
    if(hasChildren)editor.append(e("p","Move or delete child pages first."));
    const blockList=e("div","","document-blocks");blockList.setAttribute("aria-label","Document blocks");
    selected.blocks.forEach((b,i)=>{
      const row=e("div","","document-block");row.setAttribute("role","group");row.setAttribute("aria-label","Block "+(i+1)+" · "+b.kind);
      row.append(e("p",b.kind==="heading"?"Heading":b.kind==="checklist"?"Checklist":"Paragraph","eyebrow"));
      const value=field("textarea","Block "+(i+1)+" text",b.text,2000);
      value.rows=b.kind==="heading"?1:3;row.append(value);
      if(b.kind==="heading")row.append(e("h4",b.text));
      if(b.kind==="checklist"){const label=e("label"),box=e("input");box.type="checkbox";box.checked=b.done;box.setAttribute("aria-label","Complete block "+(i+1));box.onchange=()=>commit(x=>{pageOf(x).blocks[i].done=box.checked;});label.append(box,e("span","Complete"));row.append(label);}
      const actions=e("div","","filters");
      actions.append(action("Save block "+(i+1),()=>commit(x=>{pageOf(x).blocks[i].text=value.value;})),action("Move block "+(i+1)+" up",()=>commit(x=>{const a=pageOf(x).blocks;[a[i-1],a[i]]=[a[i],a[i-1]];}),i===0),action("Move block "+(i+1)+" down",()=>commit(x=>{const a=pageOf(x).blocks;[a[i],a[i+1]]=[a[i+1],a[i]];}),i===selected.blocks.length-1),action("Delete block "+(i+1),()=>commit(x=>{pageOf(x).blocks.splice(i,1);})));
      row.append(actions);blockList.append(row);
    });
    editor.append(blockList);
    const add=e("div","","filters");
    for(const kind of kinds)add.append(action("Add "+kind+" block",()=>commit(x=>{pageOf(x).blocks.push({kind,text:"",done:false});}),selected.blocks.length>=60));
    editor.append(add);layout.append(tree,editor);section.append(layout);
  }
  draw();return section;
}
