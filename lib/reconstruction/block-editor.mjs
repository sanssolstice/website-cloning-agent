// Independent plaintext block editor. No original text, HTML, source script,
// arbitrary embedded URLs or provider code is imported. Serialized by runtime.
export function blockEditorWorkspace({e,button,key,geometry}){
 const region=e("section","","block-editor-workspace");region.setAttribute("aria-label","Local block editor");
 const page=e("div","","block-editor-page"),output=e("pre","","block-editor-output");output.setAttribute("aria-label","Saved document JSON");output.hidden=true;
 const storageKey=key+":block-editor:v1",kinds=["paragraph","heading","checklist"],preview=location.href==="about:srcdoc"&&self.origin==="null";
 const blank=kind=>({kind,text:"",done:false});
 let blocks=[blank("paragraph")],expected=null,validStorage=true,readonly=false,menu=null;
 const valid=x=>Array.isArray(x)&&x.length>=1&&x.length<=60&&x.every(b=>b&&Object.keys(b).length===3&&kinds.includes(b.kind)&&typeof b.text==="string"&&b.text.length<=2000&&typeof b.done==="boolean"&&(b.kind==="checklist"||!b.done));
 try{expected=preview?null:localStorage.getItem(storageKey);if(expected!==null){if(expected.length>500000)throw Error();const x=JSON.parse(expected);if(!valid(x))throw Error();blocks=x;}}catch{validStorage=false;}
 const d=geometry?.desktop,m=geometry?.mobile;
 if(d)page.style.setProperty("--block-width",d.width+"px");
 if(m)page.style.setProperty("--block-gutter",m.left+"px");
 const status=e("p","","block-editor-status");status.setAttribute("role","status");
 const label=kind=>kind==="paragraph"?"Text":kind==="heading"?"Heading":"Checklist";
 const fail=()=>{validStorage=false;draw();status.textContent="Document storage could not be safely updated. Existing data was not overwritten.";};
 function commit(fn,redraw=true){
  if(readonly||!validStorage)return false;
  try{
   if(!preview&&localStorage.getItem(storageKey)!==expected){fail();return false;}
   const next=JSON.parse(JSON.stringify(blocks));fn(next);if(!valid(next)){status.textContent="Document block or length limit reached.";return false;}
   if(!preview){const raw=JSON.stringify(next);localStorage.setItem(storageKey,raw);expected=raw;}
   blocks=next;if(redraw)draw();
   status.textContent=preview?"Temporary preview; download to retain edits.":"Saved on this browser.";
   return true;
  }catch{fail();return false;}
 }
 function closeMenu(){menu?.remove();menu=null;}
 function openMenu(index,replace=false){
  if(readonly||!validStorage)return;
  closeMenu();menu=e("div","","block-menu");menu.setAttribute("role","group");menu.setAttribute("aria-label","Insert block type");
  for(const kind of kinds){const choose=button(label(kind),()=>{
   const target=replace?index:index+1;
   if(commit(x=>{if(replace)x[index]=blank(kind);else x.splice(target,0,blank(kind));})){
    closeMenu();page.querySelectorAll("textarea")[target]?.focus();
   }
  });choose.setAttribute("aria-label","Insert "+label(kind)+" block");menu.append(choose);}
  const cancel=button("Close block menu",()=>{closeMenu();page.querySelectorAll("textarea")[index]?.focus();});menu.append(cancel);
  const rows=page.querySelectorAll(".block-editor-row");(rows[index]||page).append(menu);menu.querySelector("button")?.focus();
 }
 function draw(){
  closeMenu();
  page.replaceChildren();
  if(!validStorage){page.append(status,e("p","Existing data is unavailable; reload after resolving storage."));return;}
  for(let i=0;i<blocks.length;i++){
   const b=blocks[i],row=e("div","","block-editor-row block-kind-"+b.kind);row.setAttribute("role","group");row.setAttribute("aria-label","Block "+(i+1)+" · "+b.kind);
   const toolbar=e("div","","block-editor-tools");
   const add=button("+",()=>openMenu(i));add.setAttribute("aria-label","Add block after "+(i+1));add.disabled=readonly||blocks.length>=60;
   const up=button("↑",()=>commit(x=>{[x[i-1],x[i]]=[x[i],x[i-1]];}));up.setAttribute("aria-label","Move block "+(i+1)+" up");up.disabled=readonly||i===0;
   const down=button("↓",()=>commit(x=>{[x[i],x[i+1]]=[x[i+1],x[i]];}));down.setAttribute("aria-label","Move block "+(i+1)+" down");down.disabled=readonly||i===blocks.length-1;
   const del=button("×",()=>commit(x=>{x.splice(i,1);if(!x.length)x.push(blank("paragraph"));}));del.setAttribute("aria-label","Delete block "+(i+1));del.disabled=readonly;
   toolbar.append(add,up,down,del);row.append(toolbar);
   const field=e("textarea");field.setAttribute("aria-label","Block "+(i+1)+" text");field.maxLength=2000;field.value=b.text;field.placeholder=b.kind==="heading"?"Heading":b.kind==="checklist"?"Checklist item":"Type text or / for blocks";field.rows=b.kind==="heading"?1:Math.max(1,Math.min(6,b.text.split("\n").length+Math.floor(b.text.length/75)));field.readOnly=readonly;
   field.oninput=()=>{if(commit(x=>{x[i].text=field.value;},false))field.rows=b.kind==="heading"?1:Math.max(1,Math.min(6,field.value.split("\n").length+Math.floor(field.value.length/75)));};
   field.onkeydown=ev=>{
    if(!readonly&&ev.key==="/"&&!field.value){ev.preventDefault();openMenu(i,true);}
    if(!readonly&&ev.key==="Enter"&&!ev.shiftKey&&b.kind==="heading"){ev.preventDefault();if(commit(x=>{x.splice(i+1,0,blank("paragraph"));}))page.querySelectorAll("textarea")[i+1]?.focus();}
   };
   const content=e("div","","block-editor-content");
   if(b.kind==="checklist"){const box=e("input");box.type="checkbox";box.checked=b.done;box.disabled=readonly;box.setAttribute("aria-label","Complete block "+(i+1));box.onchange=()=>commit(x=>{x[i].done=box.checked;},false);content.append(box);}
   content.append(field);row.append(content);page.append(row);
  }
  const actions=e("div","","block-editor-actions");
  const add=button("Add block",()=>openMenu(blocks.length-1));add.disabled=readonly||blocks.length>=60;
  const save=button("Save JSON",()=>{output.textContent=JSON.stringify({version:1,blocks},null,2);output.hidden=false;status.textContent="Local document JSON generated.";});
  const toggle=button(readonly?"Enable editing":"Read only",()=>{readonly=!readonly;draw();});toggle.setAttribute("aria-pressed",String(readonly));
  actions.append(add,save,toggle);page.append(actions,status);
 }
 region.addEventListener("keydown",ev=>{if(ev.key==="Escape"&&menu){ev.preventDefault();closeMenu();}});
 region.append(page,output);draw();return region;
}
