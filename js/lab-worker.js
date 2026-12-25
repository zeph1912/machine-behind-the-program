'use strict';
importScripts('tiny-computer.js','labs.js');
(function(){
  const engine=TinyComputer,labs=TinyLabs,send=self.postMessage.bind(self),compileFunction=Function,extensions=Object.freeze(self.TinyLabWorkerExtensions||{});
  for(const name of ['fetch','XMLHttpRequest','WebSocket','EventSource','Worker','SharedWorker','importScripts','indexedDB','caches','BroadcastChannel']) {
    try { Object.defineProperty(self,name,{value:undefined,writable:false,configurable:false}); } catch(error) { try{self[name]=undefined;}catch(ignored){} }
  }
  try { Object.defineProperty(self,'postMessage',{value:undefined,writable:false,configurable:false}); } catch(error) {}
  function evaluate(source){
    if(typeof source!=='string'||!source.trim()||source.length>50000)throw Error('Source must be nonempty text under 50000 characters');
    const body='"use strict"; return ('+source+'\n);';
    const makeFunction=compileFunction(body);
    if(/\bimport\b/.test(source)){
      try { compileFunction(body.replace(/\bimport\b/g,'\\u0069mport')); }
      catch { throw Error('A lab function cannot import a module.'); }
    }
    const fn=makeFunction();
    if(typeof fn!=='function')throw Error('Source must evaluate to one synchronous function');
    if(fn.constructor.name==='AsyncFunction'||fn.constructor.name==='GeneratorFunction'||fn.constructor.name==='AsyncGeneratorFunction')throw Error('Submit a synchronous, nongenerator function');
    return fn;
  }
  function simulate(data,components,installed){
    const options=data.options||{};
    if(typeof data.program!=='string'||data.program.length>50000)throw Error('Program must be text under 50000 characters');
    if(options.language!==undefined&&!['tiny','assembly'].includes(options.language))throw Error('Language must be tiny or assembly');
    const compile=options.language==='tiny'?engine.compile:engine.assemble,program=compile(data.program,{components}),machine=engine.create({components});
    engine.load(machine,program.bytes);
    if(options.steps!==undefined){if(!Number.isInteger(options.steps)||options.steps<0||options.steps>30000)throw Error('Steps must be an integer from 0 to 30000');for(let i=0;i<options.steps&&!machine.halted&&!machine.fault;i++)engine.step(machine);}
    else engine.run(machine,{maxInstructions:options.maxInstructions===undefined?2000:options.maxInstructions});
    return {state:engine.snapshot(machine),program:{assembly:program.assembly||data.program,listing:program.listing,symbols:program.symbols,variables:program.variables||{}},installed};
  }
  function job(data){
    if(!data||typeof data!=='object')throw Error('Malformed worker request');
    if(Object.prototype.hasOwnProperty.call(extensions,data.type))return extensions[data.type](data,{labs,evaluate});
    if(data.type==='project'){
      if(!Array.isArray(data.submissions)||data.submissions.length<1||data.submissions.length>labs.definitions.length)throw Error('Project needs 1–12 submission artifacts');
      const components={},installed=[];
      for(const raw of data.submissions){
        const submission=labs.parseSubmission(typeof raw==='string'?raw:JSON.stringify(raw)),lab=labs.definition(submission.labId);
        if(Object.prototype.hasOwnProperty.call(components,lab.component))throw Error('Duplicate component in project: '+lab.component);
        components[lab.component]=evaluate(submission.source);installed.push({labId:lab.id,component:lab.component});
      }
      return simulate(data,components,installed);
    }
    const lab=labs.definition(data.labId),fn=evaluate(data.source);
    if(data.type==='check')return labs.runTests(lab.id,fn);
    if(data.type==='install'){
      const result=labs.runTests(lab.id,fn);
      return {installed:{labId:lab.id,component:lab.component},checks:result,notice:'Component is prepared for worker simulation. No student function is installed on the UI thread.'};
    }
    if(data.type==='simulate'){
      return simulate(data,{[lab.component]:fn},{labId:lab.id,component:lab.component});
    }
    throw Error('Unknown worker operation');
  }
  self.onmessage=event=>{try{send({ok:true,result:job(event.data)});}catch(error){send({ok:false,error:String(error.message||error).slice(0,2000)});}};
})();
