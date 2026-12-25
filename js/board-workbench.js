(function(root){
  'use strict';
  const B=root.TinyBoardBench,esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const titles={addition:'Wire a full adder',memory:'Write a byte at a clock edge',io:'Route a byte to memory or output'};
  const views=new Set();
  function mount(){for(const host of document.querySelectorAll('[data-board-bench]')){
    if(host.dataset.mounted)continue;host.dataset.mounted='true';
    const mode=host.dataset.boardBench,uid='bench-'+mode,b=B.create(mode),v={b,host,pending:null,renderer:null};views.add(v);
    const fields=Object.entries(b.inputs).map(([key,val])=>'<label>'+esc(({a:'A bit',b:'B bit',cin:'Carry in',address:'Address (decimal)',data:'Data byte (decimal)',write:'Write enable'})[key])+'<input data-bench-input="'+key+'" type="number" min="0" max="'+(key==='address'?(mode==='memory'?1007:1023):key==='data'?255:1)+'" step="1" value="'+val+'"></label>').join('');
    const option=p=>'<option value="'+p[0]+'">'+esc(p[0])+' · '+p[2]+' bit'+(p[2]===1?'':'s')+'</option>';
    host.innerHTML='<h3>'+titles[mode]+'</h3><p class="bench-scope">'+(mode==='addition'?'A combinational circuit: outputs change with the inputs.':'A clocked experiment: setting an input prepares a request; Advance clock applies it.')+' Pins represent labelled signal bundles, not an electrical circuit simulation.</p><div class="bench-inputs">'+fields+'</div><div class="bench-board"></div><p>Drag an output pin to an input, or select the two pins in order. The connection form below performs the same operation. Disconnect an occupied input before giving it a different driver.</p><form class="bench-connect"><label>Output pin<select name="from" aria-label="Output pin">'+B.pins[mode].filter(p=>p[1]==='out').map(option).join('')+'</select></label><label>Input pin<select name="to" aria-label="Input pin">'+B.pins[mode].filter(p=>p[1]==='in').map(option).join('')+'</select></label><button type="submit">Connect pins</button><button type="button" data-bench-action="cancel">Cancel pin selection</button></form><div class="bench-actions">'+(mode==='addition'?'':'<button type="button" data-bench-action="edge">Advance clock</button>')+'<button type="button" data-bench-action="clear">Disconnect all</button><button type="button" data-bench-action="restore">Restore example wiring</button><button type="button" data-bench-action="reset">Reset experiment</button></div><p class="bench-status" role="status" aria-live="polite"></p><p class="bench-error" role="alert"></p><div class="bench-reading"><h4>Read the circuit</h4><p class="bench-explanation"></p><p class="bench-event"></p><pre class="bench-console" hidden></pre></div><details class="bench-details" open><summary>Connections and exact pin values</summary><div class="bench-table-scroll" role="region" aria-label="Pin values" tabindex="0"><table><caption>Current connections; open means unknown</caption><thead><tr><th scope="col">Input</th><th scope="col">Driver</th><th scope="col">Value</th><th scope="col">Connection</th></tr></thead><tbody class="bench-connections"></tbody></table></div><dl class="bench-values"></dl></details><p class="small">This experiment uses reference components. Use the build project below to implement your own component, then load it into the running computer. Nothing here is graded or saved.</p>';
    const $=s=>host.querySelector(s),say=text=>{$('.bench-status').textContent=text;},act=fn=>{try{fn();$('.bench-error').textContent='';render(v);}catch(e){$('.bench-error').textContent=e.message;}};
    const link=(from,to)=>act(()=>{B.connect(v.b,from,to);v.pending=null;say('Connected '+from+' to '+to+'.');});
    if(root.TinyBoard3D)v.renderer=root.TinyBoard3D.mount($('.bench-board'),{mode,onConnect:link,onPin:id=>say(id+' selected. Choose the other end of the connection.'),onSelect:id=>say('Inspect '+id+'. Exact pin values are listed below.'),onUnavailable:()=>say('The 3D view is unavailable. All connections and experiments remain operable below.')});
    for(const input of host.querySelectorAll('[data-bench-input]'))input.addEventListener('change',()=>act(()=>{if(input.value.trim()==='')throw Error('Enter an integer; an empty field is not zero.');B.setInput(v.b,input.dataset.benchInput,Number(input.value));say('Input changed; '+(mode==='addition'?'the circuit has settled.':'no clock edge applied.'));}));
    $('.bench-connect').addEventListener('submit',e=>{e.preventDefault();link($('[name=from]').value,$('[name=to]').value);});
    host.addEventListener('click',e=>{
      const remove=e.target.closest('[data-disconnect]');if(remove)act(()=>{B.disconnect(v.b,remove.dataset.disconnect);say('Disconnected '+remove.dataset.disconnect+'.');$('[name=to]').value=remove.dataset.disconnect;$('[name=to]').focus();});
      const a=e.target.closest('[data-bench-action]')?.dataset.benchAction;if(!a)return;
      act(()=>{
        if(a==='edge'){for(const input of host.querySelectorAll('[data-bench-input]')){if(!input.validity.valid||input.value.trim()==='')throw Error('Correct the input fields before advancing the clock.');B.setInput(v.b,input.dataset.benchInput,Number(input.value));}B.edge(v.b);say(v.b.event);}
        if(['cancel','clear','restore','reset'].includes(a))v.renderer?.cancelConnection?.();
        if(a==='cancel'){v.pending=null;say('Pin selection cancelled.');}
        if(a==='clear'){v.b.wires=[];v.b.sample=null;v.pending=null;say('All wires removed. Open inputs are unknown.');}
        if(a==='restore'){v.b.wires=B.defaults[mode].map(([from,to])=>({from,to}));v.b.sample=null;v.pending=null;say('Example wiring restored. Stored memory is unchanged.');}
        if(a==='reset'){v.b=B.create(mode);v.pending=null;for(const input of host.querySelectorAll('[data-bench-input]'))input.value=v.b.inputs[input.dataset.benchInput];say('Inputs, wiring and stored state reset.');}
      });
    });
    host.addEventListener('keydown',e=>{if(e.key==='Escape'){v.pending=null;v.renderer?.cancelConnection?.();say('Pin selection cancelled.');}});
    render(v);
  }}
  function render(v){
    const {b,host}=v,result=B.evaluate(b),$=s=>host.querySelector(s),format=value=>value===null?'open':String(value);
    $('.bench-explanation').textContent=result.explanation;$('.bench-event').textContent=b.mode==='addition'?'No clock is needed.':result.event;
    const output=$('.bench-console');output.hidden=b.mode!=='io';output.textContent='Console: '+(result.snapshot.console||'(empty)');
    $('.bench-connections').innerHTML=B.pins[b.mode].filter(p=>p[1]==='in').map(p=>{const w=b.wires.find(w=>w.to===p[0]);return '<tr><th scope="row">'+p[0]+'</th><td>'+esc(w?.from||'not connected')+'</td><td>'+format(result.signals[p[0]])+'</td><td>'+(w?'<button type="button" data-disconnect="'+p[0]+'" aria-label="Disconnect '+p[0]+'">Disconnect</button>':'open')+'</td></tr>';}).join('');
    $('.bench-values').innerHTML=B.pins[b.mode].filter(p=>p[1]==='out').map(p=>'<dt>'+p[0]+' ('+p[2]+' bit'+(p[2]===1?'':'s')+')</dt><dd>'+format(result.signals[p[0]])+'</dd>').join('');
    v.renderer?.update(result.snapshot,{mode:b.mode,wires:b.wires,signals:result.signals,status:result.explanation});
  }
  root.TinyBoardWorkbench={mount,dispose(){for(const v of views)v.renderer?.dispose();views.clear();},disposeWithin(container){for(const v of [...views])if(container.contains(v.host)){v.renderer?.dispose();views.delete(v);}}};
  document.addEventListener('DOMContentLoaded',mount);
  root.addEventListener('pagehide',()=>{for(const v of views)v.renderer?.dispose();});
  root.addEventListener('pageshow',e=>{if(e.persisted){for(const v of views){v.host.removeAttribute('data-mounted');v.renderer?.dispose();}views.clear();mount();}});
})(globalThis);
