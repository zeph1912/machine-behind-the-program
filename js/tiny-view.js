(function(root){
  'use strict';
  const views=new Set(),$=(selector,element)=>element.querySelector(selector);
  const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const hex=(value,width=2)=>value===null||value===undefined?'—':'0x'+Number(value).toString(16).toUpperCase().padStart(width,'0');
  const reducedMotion=()=>root.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const WORKER_PHASE_LIMIT=30000;
  const descriptions={
    control:'The control unit interprets the decoded instruction. Conditional jumps inspect flags; a change of PC affects the next fetch, not the current instruction bytes.',
    registers:'Four byte registers hold operands and results. Their values are bit patterns. The same pattern can be interpreted as signed or unsigned when you reason about an operation.',
    alu:'Bit truth tables feed full adders, a ripple adder, and the ALU. Carry and signed overflow answer different questions. Arithmetic affects the flags shown below the diagram.',
    translation:'Every instruction fetch, load, store, and stack access first checks address translation and permission. The default page map is identity; the translation lab can replace it.',
    cache:'Four direct-mapped lines hold eight bytes each. Hits and misses describe this memory path. Writes update backing RAM; MMIO bypasses the cache.',
    memory:'Physical addresses 0 through 1007 select RAM. Addresses 1008 through 1023 are reserved for devices. The inspector shows the contents of RAM and highlights the last physical address accessed.',
    io:'Writing physical byte 1023 appends a character to the console. This memory-mapped output device connects ordinary instruction execution to visible output.'
  };
  function status(message){if(root.BookTools)root.BookTools.status(message);}
  function showBoard(v,mode){
    const use3D=mode==='3d'&&v.renderer?.available&&!v.gpuFailed;
    $('.tiny-three-host',v.el).hidden=!use3D;$('.tiny-board',v.el).hidden=use3D;
    for(const button of v.el.querySelectorAll('[data-board-view]'))button.setAttribute('aria-pressed',String((button.dataset.boardView==='3d')===use3D));
    $('[data-board-view="3d"]',v.el).disabled=!v.renderer?.available||v.gpuFailed;
    if(use3D)v.renderer.update(v.state,{selected:v.part});
  }
  function mountBoard3D(v){
    if(!root.TinyBoard3D)return;v.gpuFailed=false;
    v.renderer=root.TinyBoard3D.mount($('.tiny-three-host',v.el),{onSelect(part){if(descriptions[part]){v.part=part;$('.tiny-component-detail',v.el).textContent=descriptions[part];for(const group of v.el.querySelectorAll('[data-part]'))group.classList.toggle('selected',group.dataset.part===part);}},onUnavailable(reason){v.gpuFailed=true;$('.tiny-3d-note',v.el).textContent=reason;showBoard(v,'diagram');}});
    showBoard(v,v.renderer.available?'3d':'diagram');
  }
  function board(s,part,identifier){
    const arithmetic=['ADD','SUB','AND','OR','XOR','CMP','SHL','SHR'];
    const memoryOps=['LOAD','STORE','PUSH','POP','CALL','RET','OUT','GET','PUT'];
    const latest=s.trace.at(-1),lastAccess=[...s.trace].reverse().find(t=>t.phase==='fetch'&&t.event==='Fetch four instruction bytes'||t.phase==='execute'&&memoryOps.includes(t.event)&&t.buses.source!=='fetch');
    const operation=s.current?.decoded?.name||'—',stopped=s.halted||!!s.fault;
    const recentAccess=!stopped&&latest===lastAccess&&!!lastAccess;
    const fetching=recentAccess&&s.buses.source==='fetch',device=recentAccess&&s.buses.source==='mmio';
    const ordinary=recentAccess&&!device,writing=ordinary&&s.buses.write;
    const reading=ordinary&&!s.buses.write&&!fetching&&['LOAD','POP','GET'].includes(latest?.event),returning=ordinary&&!s.buses.write&&latest?.event==='RET';
    const calculating=!stopped&&latest?.phase==='execute'&&arithmetic.includes(latest.event);
    const decoding=!stopped&&latest?.phase==='decode';
    const text=(x,y,value,cls='',anchor='start')=>'<text x="'+x+'" y="'+y+'" class="'+cls+'" text-anchor="'+anchor+'">'+esc(value)+'</text>';
    const component=(id,label,body)=>'<g role="button" tabindex="0" data-part="'+id+'" aria-label="Inspect '+esc(label)+'" class="tb-component '+(id===part?'selected':'')+'">'+body+'</g>';
    const wire=(name,path,active=false,signal=false)=>'<g class="tb-route '+(active?'tb-route-active ':'')+(signal?'tb-signal':'')+'" data-route="'+name+'"><path class="tb-wire-halo" d="'+path+'"/><path class="tb-wire" d="'+path+'" marker-end="url(#'+identifier+(active?'-arrow-active':'-arrow')+')"/></g>';
    const bytes=s.current?.bytes||[],shownConsole=s.console.slice(-15).replace(/\n/g,'↵').replace(/[^\x20-\x7e↵]/g,'·');
    const recordedBus=lastAccess?.buses||s.buses;
    const accessText=lastAccess?'Clock '+lastAccess.cycle+' · '+(recordedBus.source==='fetch'?'instruction fetch':recordedBus.source==='mmio'?'device access':'data / stack')+' · '+(recordedBus.write?'write':'read'):'No memory access since reset';
    const statusText=s.fault?'FAULT · execution stopped':s.halted?'HALTED · stored state shown':latest?'Latest clock: '+latest.phase.toUpperCase()+' · next: '+s.phase.toUpperCase():'Ready · next: FETCH';
    return '<svg class="machine-board" viewBox="0 0 960 850" role="group" aria-label="Architecture of the 8-bit teaching computer. Select any of the seven components to inspect it. Highlighted routes describe the latest completed clock; the last access is recorded separately.">'+
      '<desc>Control selects registers and ALU operations. Processor addresses pass through translation, then cache and backing RAM. Cache returns instruction bytes to control and data bytes to registers. Device addresses bypass cached storage and reach the console. Arrowheads show direction; a dot marks the physical-address branch.</desc>'+
      '<defs><marker id="'+identifier+'-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path class="tb-arrow" d="M1 1L9 5L1 9Z"/></marker><marker id="'+identifier+'-arrow-active" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path class="tb-arrow-active" d="M1 1L9 5L1 9Z"/></marker></defs>'+
      text(28,35,statusText,'tb-status')+text(932,35,'8-bit data · 10-bit addresses','tb-small tb-mono','end')+
      '<rect class="tb-region" x="24" y="76" width="556" height="474" rx="12"/><rect class="tb-region tb-memory-region" x="636" y="76" width="300" height="686" rx="12"/>'+
      text(48,108,'PROCESSOR','tb-eyebrow')+text(660,108,'MEMORY PATH','tb-eyebrow')+
      wire('register-select','M158 264V326',decoding&&!['none','target'].includes(s.current?.decoded?.format),true)+wire('operation-select','M448 264V336',decoding&&arithmetic.includes(operation),true)+
      wire('operand-a','M268 354H370',calculating)+wire('operand-b','M268 420H370',calculating&&!['SHL','SHR'].includes(operation))+
      wire('writeback','M528 384H558V516H158V492',calculating&&operation!=='CMP')+
      wire('logical-address','M556 201H660',recentAccess)+
      wire('physical-address','M786 244V290',ordinary)+
      wire('ram-request','M750 484V590',writing)+wire('ram-return','M822 590V484')+
      wire('instruction-return','M660 350H596V243H556',fetching||returning)+
      wire('data-return','M660 428H630V580H158V492',reading)+
      wire('mmio-bypass','M786 263H610V697H556',device)+
      wire('device-return','M532 644V605H116V492',device&&!s.buses.write)+
      '<circle class="tb-junction '+(recentAccess?'tb-junction-active':'')+'" cx="786" cy="263" r="4"/>'+
      text(174,289,'select','tb-small')+text(462,289,'operation','tb-small')+text(462,307,'/ shift','tb-small')+
      text(318,345,'A','tb-wire-label','middle')+text(318,411,'B / shift','tb-small','middle')+
      text(366,538,operation==='CMP'?'CMP updates flags only':'ALU result → register','tb-small','middle')+
      text(606,188,'10-bit VA','tb-small tb-mono','middle')+text(604,234,returning?'return bytes':'fetch bytes','tb-small','middle')+
      text(802,282,'PA','tb-small tb-mono')+text(702,255,'MMIO ≥ 0x3F0','tb-small tb-mono','middle')+
      text(736,530,'miss / write','tb-small','end')+text(836,554,'RAM bytes','tb-small')+
      text(315,596,'read data → registers','tb-small','middle')+
      text(130,637,'device read','tb-small')+
      component('control','Control and instruction register',
        '<rect class="tb-outline tb-control" x="48" y="152" width="508" height="112" rx="6"/>'+text(66,181,'Control & instruction','tb-title')+text(538,181,operation,'tb-operation tb-mono','end')+
        text(66,208,'PC '+hex(s.pc,3),'tb-mono')+text(228,208,'SP '+hex(s.sp,3),'tb-mono')+
        [0,1,2,3].map((_,i)=>'<rect class="tb-byte" x="'+(66+i*48)+'" y="226" width="42" height="26" rx="2"/>'+text(87+i*48,245,bytes[i]===undefined?'—':hex(bytes[i]).slice(2),'tb-small tb-mono','middle')).join('')+
        text(274,245,'4-byte instruction','tb-small'))+
      component('registers','Four byte registers',text(66,312,'Register file','tb-title')+'<rect class="tb-outline tb-register-frame" x="48" y="326" width="220" height="166" rx="4"/>'+
        Array.from(s.regs,(value,i)=>'<path class="tb-divider" d="M48 '+(326+i*41.5)+'H268"/>'+text(66,353+i*41.5,'r'+i,'tb-mono')+text(124,353+i*41.5,hex(value),'tb-mono tb-register-value')+text(250,353+i*41.5,value,'tb-small tb-mono','end')).join(''))+
      component('alu','Arithmetic and logic unit and flags','<path class="tb-outline tb-alu-shape" d="M370 336L528 356V412L370 438V402L397 384L370 370Z"/>'+text(449,379,'ALU','tb-alu-title','middle')+text(449,403,arithmetic.includes(operation)?operation:'8-bit','tb-small tb-mono','middle')+
        ['z','n','c','v'].map((key,i)=>'<rect class="tb-flag" x="'+(340+i*51)+'" y="461" width="47" height="28" rx="4"/>'+text(363.5+i*51,480,key.toUpperCase()+' '+s.flags[key],'tb-small tb-mono','middle')).join('')+text(442,455,'flags → control','tb-small','middle'))+
      component('translation','Address translation and permissions','<path class="tb-outline tb-translation-shape" d="M684 125H888L912 147V222L888 244H684L660 222V147Z"/>'+text(786,156,'Address translation','tb-title','middle')+text(786,185,hex(s.buses.address,3)+' → '+hex(s.buses.physical,3),'tb-mono','middle')+text(786,215,'permissions · 64-byte pages','tb-small','middle'))+
      component('cache','Direct-mapped cache','<rect class="tb-outline tb-cache-frame" x="660" y="290" width="252" height="194" rx="5"/>'+text(678,318,'Direct-mapped cache','tb-title')+text(678,338,'4 lines × 8 bytes','tb-small')+
        s.cache.lines.map((line,i)=>'<rect class="tb-cache-row '+(line.valid?'tb-valid':'')+'" x="672" y="'+(346+i*27)+'" width="228" height="24" rx="2"/>'+text(682,363+i*27,''+i,'tb-small tb-mono')+text(713,363+i*27,'tag '+(line.valid?hex(line.tag):'—'),'tb-small tb-mono')+text(886,363+i*27,line.valid?'valid':'empty','tb-small','end')).join('')+
        text(678,474,'Hits '+s.cache.hits+' · misses '+s.cache.misses,'tb-small tb-mono'))+
      component('memory','Backing RAM','<path class="tb-memory-back" d="M674 580H922V734H912V590H674Z"/><rect class="tb-outline tb-ram-frame" x="660" y="590" width="252" height="154" rx="4"/>'+text(678,620,'Backing RAM','tb-title')+text(678,646,'0x000–0x3EF','tb-mono')+
        ['program + variables','heap + stack'].map((label,i)=>'<rect class="tb-memory-bank" x="678" y="'+(662+i*32)+'" width="216" height="26"/>'+text(786,680+i*32,label,'tb-small','middle')).join(''))+
      component('io','Memory-mapped console output',text(306,630,'Console device','tb-title')+'<rect class="tb-outline tb-terminal" x="306" y="644" width="250" height="110" rx="7"/>'+text(326,675,'> '+(shownConsole||'…'),'tb-terminal-text tb-mono')+text(326,708,'write 0x3FF → output','tb-terminal-text tb-small tb-mono')+text(326,735,'0x3FE length = '+(s.console.length&255),'tb-terminal-text tb-small tb-mono')+text(306,778,'MMIO bypasses cache and RAM.','tb-small'))+
      '<path class="tb-footer-rule" d="M28 793H932"/>'+text(28,817,'LAST ACCESS','tb-eyebrow')+text(170,817,accessText,'tb-small')+
      text(28,841,'VA '+hex(recordedBus.address,3)+' → PA '+hex(recordedBus.physical,3)+' · byte '+hex(recordedBus.data),'tb-small tb-mono')+
      text(932,841,stopped?'Routes quiet: execution stopped.':'Highlighted routes: latest completed clock.','tb-small','end')+'</svg>';
  }
  function summary(s){
    return '<div class="tiny-state">'+[['PC',hex(s.pc,3)],['Stack pointer',hex(s.sp,3)],['Clock phases',s.cycles],['Instructions',s.instructions]].map(([key,value])=>'<div><span>'+key+'</span><b>'+esc(value)+'</b></div>').join('')+'</div>'+
      '<p class="tiny-flags">'+Array.from(s.regs,(value,index)=>'r'+index+' = '+hex(value)+' ('+value+')').join(' · ')+'</p>'+
      '<p class="tiny-flags">Z='+s.flags.z+' · N='+s.flags.n+' · C='+s.flags.c+' · V='+s.flags.v+' · '+(s.fault?'Fault':s.halted?'Halted':'Next phase: '+s.phase)+'</p>';
  }
  function trace(s){
    return '<ol class="trace-list">'+s.trace.map(t=>'<li><strong>Clock '+t.cycle+': '+esc(t.event)+'</strong><p>PC '+hex(t.pc,3)+'; registers '+t.regs.join(', ')+'; stack '+hex(t.sp,3)+'; console length '+t.consoleLength+'.</p><p>Bus '+esc(t.buses.source)+', logical address '+hex(t.buses.address,3)+', physical address '+hex(t.buses.physical,3)+', data '+hex(t.buses.data)+'.</p></li>').join('')+'</ol>';
  }
  function stop(v){
    clearTimeout(v.timer);v.timer=null;v.playing=false;
    const button=$('[data-tiny-action=play]',v.el);if(button)button.textContent=reducedMotion()?'Advance clock':'Play clock';
    const diagram=$('.tiny-board',v.el);if(diagram)diagram.dataset.playing='false';
  }
  function cancelPending(v){
    v.generation++;const old=v.job;v.job=null;v.busy=false;if(old)old.cancel();return v.generation;
  }
  function physicalForVariable(s,address){
    const map=s.translation,entry=map.pages[Math.floor(address/map.pageSize)];
    if(!entry?.present||!Number.isInteger(entry.frame))return null;
    const physical=entry.frame*map.pageSize+address%map.pageSize;
    return physical>=0&&physical<s.memory.length?physical:null;
  }
  function describeMemory(v){
    if(v.selectedAddress===null)return '';
    const address=v.selectedAddress,region=TinyComputer.definition.regions.find(r=>address>=r.start&&address<=r.end);
    const device=address>=TinyComputer.definition.mmio.start;
    return 'Physical address '+hex(address,3)+': backing byte '+v.state.memory[address]+' ('+hex(v.state.memory[address])+'), '+(region?.name||'unmapped')+'.'+(device?' This is a device address; the backing byte is not a device read. Selecting it performs no memory access.':' Selecting it does not change memory or cache counters.');
  }
  function draw(v){
    const s=v.state;
    $('.tiny-state-area',v.el).innerHTML=summary(s);
    const diagram=$('.tiny-board',v.el);diagram.innerHTML=board(s,v.part,v.boardId);diagram.dataset.playing=String(v.playing&&!reducedMotion());
    v.renderer?.update(s,{selected:v.part});
    $('.tiny-component-detail',v.el).textContent=descriptions[v.part];
    $('.tiny-console',v.el).textContent=s.console||'(no output yet)';
    $('.tiny-event',v.el).textContent=v.notice||s.trace.at(-1)?.event||'Loaded. The first clock fetches the instruction at PC 0.';
    $('.tiny-error',v.el).textContent=v.error||s.fault||'';
    $('.tiny-trace',v.el).innerHTML=trace(s);
    $('.tiny-cache',v.el).textContent=JSON.stringify({cache:s.cache,translation:s.translation,heap:s.heap},null,2);
    const start=v.memoryPage*64;
    $('.tiny-memory',v.el).innerHTML=Array.from(s.memory.slice(start,start+64),(byte,index)=>'<button type="button" data-address="'+(start+index)+'" aria-label="Physical address '+hex(start+index,3)+', backing byte '+hex(byte)+', decimal '+byte+'" class="'+(s.buses.physical===start+index?'active':'')+'"><small>'+hex(start+index,3)+'</small>'+hex(byte).slice(2)+'</button>').join('');
    $('.tiny-memory-description',v.el).textContent=describeMemory(v);
    const variables=v.program?.variables||{};
    $('.tiny-variables',v.el).textContent=Object.keys(variables).length?Object.entries(variables).map(([name,address])=>{
      const physical=physicalForVariable(s,address);
      return name+' at logical '+hex(address,3)+(physical===null?' is unmapped':(physical===address?'':' → physical '+hex(physical,3))+' = '+s.memory[physical]);
    }).join('\n'):v.ready?'No compiled variables: inspect physical addresses directly.':'No program is loaded.';
    const cannotRun=!v.ready||!!s.fault||s.halted||v.limitReached;
    for(const button of v.el.querySelectorAll('[data-tiny-action=phase],[data-tiny-action=instruction],[data-tiny-action=run]'))button.disabled=cannotRun||v.busy;
    const play=$('[data-tiny-action=play]',v.el);play.disabled=cannotRun||(v.busy&&!v.playing);play.textContent=v.playing?'Pause':reducedMotion()?'Advance clock':'Play clock';
    $('.tiny-motion-note',v.el).textContent=reducedMotion()?'Reduced motion is enabled. Advance clock performs one phase; Run to stop executes without animation.':'Playback starts only when you select Play clock. Pause or Reset stops it.';
    $('.tiny-assembly',v.el).textContent=v.program?(v.program.assembly||v.loaded?.source||''):'(Translate and load a program to inspect its assembly.)';
  }
  function clearProgram(v,notice){
    v.ready=false;v.machine=null;v.program=null;v.loaded=null;v.steps=0;v.limitReached=false;v.error='';v.notice=notice;v.state=TinyComputer.snapshot(TinyComputer.create());
  }
  async function compile(v){
    stop(v);const generation=cancelPending(v);
    const loaded={language:$('[data-language]',v.el).value,source:$('textarea',v.el).value};
    clearProgram(v,'Translating and loading…');
    try{
      if(v.submissions.length){
        v.busy=true;draw(v);v.job=TinyLabClient.project(v.submissions,loaded.source,{language:loaded.language,steps:0});
        const result=await v.job.promise;if(v.generation!==generation)return;
        v.state=result.state;v.program=result.program;
      }else{
        v.program=loaded.language==='tiny'?TinyComputer.compile(loaded.source):TinyComputer.assemble(loaded.source);
        v.machine=TinyComputer.create();TinyComputer.load(v.machine,v.program.bytes);v.state=TinyComputer.snapshot(v.machine);
      }
      if(v.generation!==generation)return;
      v.loaded=loaded;v.ready=true;v.notice='Loaded. The first clock fetches the instruction at PC 0.';
    }catch(error){
      if(v.generation!==generation)return;
      clearProgram(v,'Program could not be loaded. Correct the source and translate again.');v.error=error.message||String(error);status(v.error);
    }finally{
      if(v.generation===generation){v.job=null;v.busy=false;draw(v);}
    }
  }
  function dirty(v){stop(v);cancelPending(v);clearProgram(v,'Source changed. Translate and load before executing.');draw(v);}
  async function advance(v,mode){
    if(v.busy||!v.ready||v.state.halted||v.state.fault||v.limitReached)return;
    const generation=v.generation;v.error='';v.notice='';
    try{
      if(v.submissions.length){
        v.busy=true;draw(v);
        const requested=mode==='phase'?v.steps+1:mode==='instruction'?Math.floor(v.steps/3)*3+3:(v.state.instructions+2000)*3;
        const steps=Math.min(requested,WORKER_PHASE_LIMIT);
        v.job=TinyLabClient.project(v.submissions,v.loaded.source,{language:v.loaded.language,steps});
        const result=await v.job.promise;if(v.generation!==generation)return;
        v.state=result.state;v.program=result.program;v.steps=v.state.cycles;
        if(v.steps>=WORKER_PHASE_LIMIT&&!v.state.halted&&!v.state.fault){v.limitReached=true;v.notice='Reached the cumulative 10,000-instruction worker limit. Reset to start again.';stop(v);}
      }else{
        if(mode==='phase')TinyComputer.step(v.machine);
        else if(mode==='instruction'){let phases=0;do{TinyComputer.step(v.machine);phases++;}while(v.machine.phase!=='fetch'&&!v.machine.halted&&!v.machine.fault&&phases<3);}
        else TinyComputer.run(v.machine,{maxInstructions:2000});
        v.state=TinyComputer.snapshot(v.machine);v.steps=v.state.cycles;
      }
      if(v.state.halted||v.state.fault)stop(v);
      else if(mode==='run'&&!v.limitReached)v.notice='Paused after the 2,000-instruction run budget. Continue or inspect the state.';
      if(!v.playing)status(v.notice||v.state.trace.at(-1)?.event||'Computer state updated.');
    }catch(error){
      if(v.generation!==generation)return;
      stop(v);v.error=error.message||String(error);status(v.error);
    }finally{
      if(v.generation===generation){v.job=null;v.busy=false;draw(v);}
    }
  }
  function play(v){
    if(v.playing){stop(v);cancelPending(v);draw(v);return;}
    if(reducedMotion()){advance(v,'phase');return;}
    if(v.busy||!v.ready||v.state.halted||v.state.fault||v.limitReached)return;
    v.playing=true;draw(v);const generation=v.generation;
    const tick=async()=>{
      if(!v.playing||v.generation!==generation)return;
      if(reducedMotion()){stop(v);draw(v);return;}
      await advance(v,'phase');
      if(v.playing&&v.generation===generation)v.timer=setTimeout(tick,850);
    };
    v.timer=setTimeout(tick,850);
  }
  function markup(){
    return '<p class="eyebrow">BUILD PROJECTS</p><h2>The 8-bit teaching computer</h2><p>The computer has four 8-bit registers and 1024 byte addresses. The last 16 physical addresses are reserved for devices. Follow each instruction through fetch, decode, and execute. Select a component to inspect its role.</p>'+
      '<div class="tiny-program"><label>Program <select data-program>'+TinyComputer.samples.map(p=>'<option value="'+p.id+'">'+esc(p.title)+'</option>').join('')+'</select></label><details><summary>Edit the program and inspect its translation</summary><label>Language <select data-language><option value="tiny">Project source language</option><option value="assembly">Assembly language</option></select></label><label>Program source <textarea class="tiny-source" spellcheck="false" wrap="soft"></textarea></label><button type="button" data-tiny-action="compile">Translate and load</button><h3>Generated assembly</h3><pre class="tiny-assembly"></pre><p class="small">Project source language is a small teaching language, not C. Its byte values wrap modulo 256. C and x86-64 examples in the chapter have their own stated rules.</p></details></div>'+
      '<div class="tiny-controls"><button data-tiny-action="phase">Clock one phase</button><button data-tiny-action="instruction">One instruction</button><button data-tiny-action="play">Play clock</button><button data-tiny-action="run">Run to stop</button><button data-tiny-action="reset">Reset</button></div><p class="small tiny-motion-note"></p><p class="tiny-error" role="status"></p><div class="tiny-state-area"></div><div class="tiny-board-views" role="group" aria-label="Computer view"><button type="button" data-board-view="3d" aria-pressed="false" disabled>3D board</button><button type="button" data-board-view="diagram" aria-pressed="true">Architecture diagram</button></div><p class="small tiny-3d-note">The board shows functional modules and signal bundles. Drag empty space to orbit; inspect a chip or pin without changing the computer.</p><div class="tiny-three-host" hidden></div><div class="tiny-board" tabindex="0" role="region" aria-label="Scrollable computer diagram"></div><p class="small tiny-board-guide">In the architecture diagram, solid arrows carry addresses or data and dashed arrows are control signals. On narrow screens, scroll across the diagram.</p><p class="tiny-component-detail"></p><p class="tiny-event"></p>'+
      '<h3>Console output</h3><pre class="tiny-console"></pre><details><summary>Memory, variables, cache, and page map</summary><pre class="tiny-variables"></pre><label class="tiny-memory-label">Physical memory window <select data-memory-page>'+Array.from({length:16},(_,index)=>'<option value="'+index+'">'+hex(index*64,3)+'–'+hex(index*64+63,3)+'</option>').join('')+'</select></label><div class="tiny-memory" role="group" aria-label="Physical backing memory bytes"></div><p class="tiny-memory-description"></p><pre class="tiny-cache"></pre></details>'+
      '<details><summary>Read the clock trace</summary><p class="small">The latest 120 clock events are shown. Reset and step to inspect an earlier part of a long run.</p><div class="tiny-trace"></div></details>'+
      '<details><summary>Run the computer with your completed components</summary><p>Open one or more downloaded build-project files. They replace those components together in an isolated worker, including the compiler and assembler when supplied. Other components use the book’s reference model. Files remain only in this page. Each worker step replays deterministic component code from reset.</p><label>Component files <input type="file" multiple accept=".json,application/json" data-components></label><p class="tiny-installed">Using the book’s reference components.</p><button data-tiny-action="reference">Remove imported components</button></details>';
  }
  function mount(){
    for(const el of document.querySelectorAll('[data-tiny]')){
      if(el.dataset.tinyMounted==='true')continue;el.dataset.tinyMounted='true';el.innerHTML=markup();
      const v={el,boardId:'machine-board-'+views.size,renderer:null,gpuFailed:false,machine:null,state:null,program:null,loaded:null,timer:null,playing:false,part:'control',memoryPage:0,selectedAddress:null,submissions:[],steps:0,busy:false,ready:false,limitReached:false,job:null,generation:0,error:'',notice:''};views.add(v);
      const sampleId=el.dataset.tinyProgram||{1:'hello',2:'assembly',3:'sum',4:'assembly',5:'assembly',6:'count',7:'call',8:'sum',9:'sum',10:'assembly',11:'count',12:'sum',13:'sum',14:'heap'}[Number(el.dataset.tiny)]||'hello';
      const sample=TinyComputer.samples.find(p=>p.id===sampleId)||TinyComputer.samples[0];
      $('textarea',el).value=sample.source;$('[data-language]',el).value=sample.language;$('[data-program]',el).value=sample.id;compile(v);mountBoard3D(v);
      $('textarea',el).addEventListener('input',()=>dirty(v));
      $('[data-language]',el).onchange=()=>dirty(v);
      $('[data-program]',el).onchange=event=>{const next=TinyComputer.samples.find(p=>p.id===event.target.value);if(!next)return;$('textarea',el).value=next.source;$('[data-language]',el).value=next.language;compile(v);};
      $('[data-memory-page]',el).onchange=event=>{v.memoryPage=Number(event.target.value);v.selectedAddress=null;draw(v);};
      el.addEventListener('click',event=>{
        const boardView=event.target.closest('[data-board-view]')?.dataset.boardView;if(boardView&&root.TinyBoard3D){showBoard(v,boardView);return;}
        const part=event.target.closest('[data-part]')?.dataset.part;
        if(part&&descriptions[part]){v.part=part;$('.tiny-component-detail',el).textContent=descriptions[part];for(const group of el.querySelectorAll('[data-part]'))group.classList.toggle('selected',group.dataset.part===part);v.renderer?.update(v.state,{selected:part});return;}
        const address=event.target.closest('[data-address]')?.dataset.address;
        if(address!==undefined){v.selectedAddress=Number(address);$('.tiny-memory-description',el).textContent=describeMemory(v);return;}
        const action=event.target.closest('[data-tiny-action]')?.dataset.tinyAction;
        if(action==='compile'||action==='reset')compile(v);
        else if(action==='reference'){v.submissions=[];$('.tiny-installed',el).textContent='Using the book’s reference components.';compile(v);}
        else if(action==='play')play(v);
        else if(['phase','instruction','run'].includes(action)){stop(v);advance(v,action);}
      });
      el.addEventListener('keydown',event=>{const group=event.target.closest('[data-part]');if(group&&(event.key==='Enter'||event.key===' ')){event.preventDefault();group.dispatchEvent(new MouseEvent('click',{bubbles:true}));}});
      $('[data-components]',el).onchange=async event=>{
        stop(v);const generation=cancelPending(v),files=Array.from(event.target.files||[]);event.target.value='';
        if(!files.length){draw(v);return;}
        v.busy=true;v.error='';draw(v);
        try{
          if(files.length>12)throw Error('Open at most 12 component files.');const parts=[];
          for(const file of files){TinyLabs.checkSubmissionSize(file.size);parts.push(TinyLabs.parseSubmission(await file.text()));if(v.generation!==generation)return;}
          if(new Set(parts.map(p=>TinyLabs.definition(p.labId).component)).size!==parts.length)throw Error('Open only one file for each component.');
          v.submissions=parts;$('.tiny-installed',el).textContent='Imported: '+parts.map(p=>TinyLabs.definition(p.labId).component).join(', ')+'. Translation and clock controls now use these components in a worker.';
          await compile(v);
        }catch(error){if(v.generation===generation){v.error=error.message||String(error);status(v.error);}}
        finally{if(v.generation===generation){v.busy=false;draw(v);}}
      };
    }
  }
  function renderSnapshot(el,s,title){el.innerHTML='<h4>'+esc(title)+' in the running computer</h4>'+summary(s)+'<p>'+esc(s.fault||s.trace.at(-1)?.event||'Run complete')+'</p><h4>Console</h4><pre>'+esc(s.console||'(no output)')+'</pre><details><summary>Inspect the execution evidence</summary>'+trace(s)+'</details>';}
  root.TinyBookView={mount,renderSnapshot,pause(){for(const v of views){stop(v);cancelPending(v);if(!v.ready)v.notice='Translation paused. Translate and load to continue.';draw(v);}},dispose(){for(const v of views){stop(v);cancelPending(v);v.renderer?.dispose();v.renderer=null;}},disposeWithin(container){for(const v of [...views])if(container.contains(v.el)){stop(v);cancelPending(v);v.renderer?.dispose();v.renderer=null;views.delete(v);}}};
  root.addEventListener?.('pagehide',()=>root.TinyBookView.dispose());
  root.addEventListener?.('pageshow',event=>{if(event.persisted)for(const v of views)if(!v.renderer)mountBoard3D(v);});
})(globalThis);
