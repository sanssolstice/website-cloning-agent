// A verification owns its browser, including a launch that resolves after
// the deadline. A timeout must not leave a later browser running a job.
// The complete functional-check deadline is unchanged. Browser teardown has
// a separate finite grace period, including on slower Windows process exits.
export const VERIFICATION_CLEANUP_MS=6000;
export class VerificationLifecycleError extends Error{
  constructor(code,message){super(message);this.name="VerificationLifecycleError";this.code=code;}
}
export async function withVerificationBrowser({launch,execute,timeoutMs=25000,cleanupMs=VERIFICATION_CLEANUP_MS}){
  let browser,expired=false,timer,closePromise;
  function closeOnce(){
    if(!browser)return Promise.resolve();
    if(!closePromise)closePromise=Promise.resolve().then(()=>browser.close());
    return closePromise;
  }
  // The launch itself is asynchronous. Keep observing its eventual outcome
  // even after the outer verification returned an incomplete result.
  const timeout=new Promise((_,reject)=>{
    timer=setTimeout(()=>{
      expired=true;
      reject(new VerificationLifecycleError("execution-deadline","Verification deadline exceeded"));
    },timeoutMs);
  });
  const work=(async()=>{
    try{browser=await launch();}catch{throw new VerificationLifecycleError("launch-failed","Verification browser launch failed");}
    if(expired){
      await closeOnce();
      throw new VerificationLifecycleError("execution-deadline","Verification expired before browser became available");
    }
    return execute(browser);
  })();
  try{
    return await Promise.race([work,timeout]);
  }finally{
    expired=true;
    clearTimeout(timer);
    if(browser){
      // Closing normally interrupts in-flight Playwright operations. Do
      // not wait indefinitely if the browser transport itself is broken.
      let cleanupTimer;
      try{
        const budget=new Promise((_,reject)=>{cleanupTimer=setTimeout(()=>reject(new VerificationLifecycleError("cleanup-deadline","Verification cleanup deadline exceeded")),cleanupMs);});
        await Promise.race([closeOnce().catch(()=>{throw new VerificationLifecycleError("cleanup-failed","Verification browser cleanup failed");}),budget]);
      }finally{clearTimeout(cleanupTimer);}
    }
  }
}
