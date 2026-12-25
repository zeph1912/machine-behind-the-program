(function(root,factory){'use strict';const api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;else root.TinyLabClient=api;})(typeof globalThis!=='undefined'?globalThis:this,function(root){
  'use strict';
  const currentScript=root.document&&root.document.currentScript;
  const defaultURL=currentScript&&currentScript.src?new URL('lab-worker.js',currentScript.src).href:'js/lab-worker.js';
  function createClient(config={}){
    const WorkerConstructor=config.Worker||root.Worker,workerURL=config.workerURL||defaultURL,timeoutMs=config.timeoutMs||3500;
    function request(message){
      let worker,timer,settled=false,rejectPromise;
      const promise=new Promise((resolve,reject)=>{
        rejectPromise=reject;
        if(typeof WorkerConstructor!=='function'){settled=true;reject(Error('This browser does not support workers. Serve the site over HTTP and use a current browser.'));return;}
        function finish(error,result){if(settled)return;settled=true;clearTimeout(timer);if(worker)worker.terminate();if(error)reject(error);else resolve(result);}
        try{worker=new WorkerConstructor(workerURL);worker.onmessage=event=>{const data=event.data;if(!data||typeof data.ok!=='boolean')finish(Error('Malformed worker response'));else if(!data.ok)finish(Error(data.error||'Worker failed'));else finish(null,data.result);};worker.onerror=event=>finish(Error(event.message||'Worker could not load. Serve the site over HTTP.'));timer=setTimeout(()=>finish(Error('Execution stopped after '+timeoutMs+' ms. Check for an infinite loop or excessive work.')),timeoutMs);worker.postMessage(message);}catch(error){finish(error);}
      });
      return {promise,cancel(){if(settled)return;settled=true;clearTimeout(timer);if(worker)worker.terminate();rejectPromise(Error('Execution cancelled.'));}};
    }
    return {
      check:(labId,source)=>request({type:'check',labId,source}),
      request,
      install:(machine,labId,source)=>request({type:'install',labId,source}),
      simulate:(labId,source,program,options={})=>request({type:'simulate',labId,source,program,options}),
      project:(submissions,program,options={})=>request({type:'project',submissions,program,options}),
      simulateProject:(submissions,program,options={})=>request({type:'project',submissions,program,options})
    };
  }
  return {...createClient(),createClient};
});
