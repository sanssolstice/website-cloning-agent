// A verification owns its browser, including a launch that resolves after
// the deadline. A timeout must not leave a later browser running a job.
export async function withVerificationBrowser({launch,execute,timeoutMs=25000,cleanupMs=2000}){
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
      reject(Error("Verification deadline exceeded"));
    },timeoutMs);
  });
  const work=(async()=>{
    browser=await launch();
    if(expired){
      await closeOnce();
      throw Error("Verification expired before browser became available");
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
        const budget=new Promise((_,reject)=>{cleanupTimer=setTimeout(()=>reject(Error("Verification cleanup deadline exceeded")),cleanupMs);});
        await Promise.race([closeOnce(),budget]);
      }finally{clearTimeout(cleanupTimer);}
    }
  }
}
