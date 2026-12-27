// Bound body intake before allocating a reconstruction slot. Cancellation is
// deliberately not awaited: an underlying stream may never finish cancelling.
export const BODY_TIMEOUT_MS=5000;
export class BodyReadError extends Error{
  constructor(code){super("Invalid request body.");this.name="BodyReadError";this.code=code;}
}
export async function readJsonBody(request,maxBytes,timeoutMs=BODY_TIMEOUT_MS){
  if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get("content-type")||""))throw new BodyReadError("type");
  if(Number(request.headers.get("content-length")||0)>maxBytes)throw new BodyReadError("size");
  if(!request.body)throw new BodyReadError("missing");
  const reader=request.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});
  let raw="",size=0,ended=false,closed=false;
  const stop=()=>{if(!closed){closed=true;void reader.cancel().catch(()=>{});}};
  let timer;
  let expire;
  const deadline=new Promise((_,reject)=>{expire=()=>reject(new BodyReadError("timeout"));timer=setTimeout(expire,timeoutMs);});
  const abort=()=>{expire();stop();};
  request.signal.addEventListener("abort",abort,{once:true});
  const consume=async()=>{
    while(!closed){
      const chunk=await reader.read();
      if(closed)throw new BodyReadError("timeout");
      if(chunk.done){ended=true;break;}
      size+=chunk.value.byteLength;
      if(size>maxBytes)throw new BodyReadError("size");
      raw+=decoder.decode(chunk.value,{stream:true});
    }
    return JSON.parse(raw+decoder.decode());
  };
  try{
    if(request.signal.aborted)throw new BodyReadError("timeout");
    return await Promise.race([consume(),deadline]);
  }finally{
    clearTimeout(timer);
    request.signal.removeEventListener("abort",abort);
    if(!ended)stop();
    reader.releaseLock();
  }
}
