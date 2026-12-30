// Convert bounded measured rectangles into a portable responsive grid.
// No selectors, CSS declarations, source scripts, or arbitrary strings.
export function pageGeometry(raw,blocks,viewport=1440){
  if(!raw||!Number.isFinite(viewport)||viewport<320||viewport>2000||!Array.isArray(blocks)||blocks.length<2)return null;
  const range=(n,min,max)=>typeof n==="number"&&Number.isFinite(n)&&n>=min&&n<=max;
  const nav=raw.nav;
  if(!nav||!range(nav.x,-2,viewport)||!range(nav.y,-2,2000)||!range(nav.width,64,viewport+4)||!range(nav.height,20,3000))return null;
  const sidebarCandidate=nav.width<viewport*.38&&nav.height>100;
  const col=(x)=>Math.round(x/viewport*100);
  const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
  const entries=blocks.map(b=>b.box);
  if(entries.some(b=>!b||!range(b.x,-2,viewport)||!range(b.y,0,12000)||!range(b.width,80,viewport+4)||!range(b.height,40,2000)||b.x+b.width>viewport+4))return null;
  // Script-disabled source navigation may expose a collapsed flyout as
  // a tall, narrow box over a full-width hero. Do not turn it into a sidebar.
  const sidebar=sidebarCandidate&&entries.every(b=>b.x>=nav.x+nav.width-8||b.x+b.width<=nav.x+8);
  const uncertainNav=sidebarCandidate&&!sidebar;
  const navBox=uncertainNav?{x:0,y:0,width:viewport,height:44}:nav;
  let priorBottom=sidebar?0:navBox.y+navBox.height,row=null;
  const positions=[];
  for(const box of entries){
    if(!row||Math.abs(box.y-row.top)>10){
      if(row&&box.y<row.bottom-12)return null; // overlapping/masonry, no claim of measured grid
      if(row)priorBottom=row.bottom;
      row={index:row?row.index+1:1,top:box.y,bottom:box.y+box.height,right:0};
    }
    if(box.x<row.right-8)return null;
    row.right=box.x+box.width;row.bottom=Math.max(row.bottom,box.y+box.height);
    const start=clamp(col(box.x),0,99)+1,span=clamp(col(box.width),1,101-start);
    positions.push({start,span,row:row.index,gap:clamp(Math.round(row.top-priorBottom),0,180)});
  }
  return {sidebar,nav:{uncertain:uncertainNav,start:clamp(col(navBox.x),0,99),span:clamp(col(navBox.width),5,100),height:clamp(Math.round(navBox.height),28,180),top:clamp(Math.round(navBox.y),0,180),align:uncertainNav?"center":["left","center","right"].includes(raw.align)?raw.align:"center"},positions,viewport};
}
