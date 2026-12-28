// A single network budget spans all source requests for one capture. DNS
// lookup itself is not cancellable; late answers are discarded before a socket
// can be opened. HTTP callers pass the same signal to node:http(s).
export const SOURCE_BUDGET_MS=45_000;
export const SOURCE_BUDGET_ERROR="Source network budget exhausted.";
export function checkSourceBudget(signal){
  if(signal?.aborted)throw Error(SOURCE_BUDGET_ERROR);
}
export async function withSourceBudget(operation,signal,timeoutMs=5000){
  checkSourceBudget(signal);
  let timer,abort;
  try{
    return await Promise.race([
      Promise.resolve().then(()=>{checkSourceBudget(signal);return operation();}),
      new Promise((_,reject)=>{
        abort=()=>reject(Error(SOURCE_BUDGET_ERROR));
        signal?.addEventListener("abort",abort,{once:true});
        timer=setTimeout(()=>reject(Error("Source DNS lookup timed out.")),timeoutMs);
      })
    ]);
  }finally{clearTimeout(timer);if(abort)signal?.removeEventListener("abort",abort);}
}
