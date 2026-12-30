// Permissioned raster evidence only. Never accept SVG, remote references,
// audio/video, animation, or opaque source bytes into an exported application.
export const MAX_RASTER_BYTES=512*1024;
export const MAX_RASTER_COUNT=3;
export function rasterType(bytes){
  if(!Buffer.isBuffer(bytes)||bytes.length<24||bytes.length>MAX_RASTER_BYTES)return null;
  let width,height,type;
  if(bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))&&bytes.readUInt32BE(8)===13&&bytes.toString("ascii",12,16)==="IHDR"){
    width=bytes.readUInt32BE(16);height=bytes.readUInt32BE(20);type="image/png";
    // Reject animated PNG data (and malformed/truncated chunk lengths).
    let cursor=8,ended=false;
    while(cursor+12<=bytes.length){
      const len=bytes.readUInt32BE(cursor),tag=bytes.toString("ascii",cursor+4,cursor+8);
      if(len>bytes.length-cursor-12||["acTL","fcTL","fdAT"].includes(tag))return null;
      cursor+=len+12;if(tag==="IEND"){ended=len===0&&cursor===bytes.length;break;}
    }
    if(!ended)return null;
  }else if(bytes[0]===255&&bytes[1]===216&&bytes.at(-2)===255&&bytes.at(-1)===217){
    type="image/jpeg";let cursor=2;
    while(cursor+4<bytes.length&&bytes[cursor]===255){
      while(bytes[cursor]===255)cursor++;
      const marker=bytes[cursor++];if(marker===0xda||marker===0xd9)break;
      if(cursor+2>bytes.length)break;
      const len=bytes.readUInt16BE(cursor);if(len<2||cursor+len>bytes.length)break;
      if([0xc0,0xc1,0xc2].includes(marker)&&len>=8){height=bytes.readUInt16BE(cursor+3);width=bytes.readUInt16BE(cursor+5);break;}
      cursor+=len;
    }
  }
  if(!type||!width||!height||width>4096||height>4096||width*height>4_000_000)return null;
  return {type,width,height};
}
export function rasterData(value){
  if(typeof value!=="string"||value.length>Math.ceil(MAX_RASTER_BYTES/3)*4+24)return null;
  const match=/^data:(image\/(?:png|jpeg));base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if(!match)return null;
  const bytes=Buffer.from(match[2],"base64"),info=rasterType(bytes);
  return info?.type===match[1]&&bytes.toString("base64")===match[2]?value:null;
}
export async function normalizeRaster(page,bytes,declaredType){
  const info=rasterType(bytes);if(!info||info.type!==declaredType)return null;
  try{
    const result=await page.evaluate(async ({bytes,type,width,height})=>{
      const bitmap=await createImageBitmap(new Blob([new Uint8Array(bytes)],{type}),{imageOrientation:"none"});
      try{
        if(bitmap.width!==width||bitmap.height!==height)return null;
        const scale=Math.min(1,1200/Math.max(width,height)),canvas=document.createElement("canvas");
        canvas.width=Math.max(1,Math.round(width*scale));canvas.height=Math.max(1,Math.round(height*scale));
        const ctx=canvas.getContext("2d");if(!ctx)return null;
        ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);return canvas.toDataURL(type,0.85);
      }finally{bitmap.close();}
    },{bytes:Array.from(bytes),...info});
    return rasterData(result);
  }catch{return null;}
}
