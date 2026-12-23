/**
 * Public JSON-LD schema observation only. No hydration stores, arbitrary JS,
 * object values, URLs, IDs, personal details, source descriptions or offers.
 */
const types=new Set(["Product","ProductGroup","ItemList","CollectionPage","MusicPlaylist","MusicAlbum","MusicRecording","PodcastSeries","PodcastEpisode","Article","NewsArticle","BlogPosting","FAQPage","HowTo","WebSite","SearchAction","SoftwareApplication","WebApplication","VideoObject","Book","Course"]);
export function summarizeMetadata(blocks){
  const counts=Object.create(null);let parsed=0,bad=0,nodes=0;
  for(const raw of Array.isArray(blocks)?blocks.slice(0,8):[]){
    if(typeof raw!=="string"||Buffer.byteLength(raw)>128*1024){bad++;continue;}
    let data;try{data=JSON.parse(raw);parsed++;}catch{bad++;continue;}
    const queue=[data];
    while(queue.length&&nodes<200){
      const item=queue.shift();nodes++;
      if(Array.isArray(item)){queue.push(...item.slice(0,30));continue;}
      if(!item||typeof item!=="object")continue;
      const values=Array.isArray(item["@type"])?item["@type"].slice(0,8):[item["@type"]];
      for(const type of values)if(typeof type==="string"&&types.has(type))counts[type]=Math.min(30,(counts[type]||0)+1);
      // Only schema containers, not arbitrary fields or private hydration data.
      for(const key of ["@graph","mainEntity","itemListElement","item","hasPart","track","potentialAction"])if(Object.hasOwn(item,key))queue.push(item[key]);
    }
  }
  return {types:Object.entries(counts).map(([type,count])=>({type,count})),parsed,malformed:bad};
}
const map={Product:"product catalog",ProductGroup:"product catalog",MusicPlaylist:"music playlist",MusicAlbum:"music album",MusicRecording:"music track",PodcastSeries:"podcast",PodcastEpisode:"podcast",Article:"article",NewsArticle:"article",BlogPosting:"article",FAQPage:"FAQ",SearchAction:"search",CollectionPage:"collection",ItemList:"list",Book:"book",Course:"course",HowTo:"guide",WebSite:"website",SoftwareApplication:"application",WebApplication:"application",VideoObject:"video"};
export function metadataSignals(summary){
 return Array.isArray(summary?.types)?summary.types.slice(0,20).flatMap(x=>x&&typeof x.type==="string"&&Object.hasOwn(map,x.type)?[map[x.type]]:[]):[];
}
export function captureCoverage(metadata,shape){
 const content=Number(shape?.visibleMainChars)||0,client=Number(shape?.executableScripts)||0;
 const metadataObserved=Array.isArray(metadata?.types)&&metadata.types.length>0;
 // Not a proof of rendering framework behavior; conservative possible shell indicator.
 const possibleShell=client>0&&(content<240||Boolean(shape?.emptyMount));
 return {mode:possibleShell?metadataObserved?"metadata-assisted":"possible-client-shell":"static-visible",
   possibleClientShell:possibleShell,metadataTypes:metadataObserved?metadata.types.length:0,sourceInteractionsObserved:false};
}
