(function(){'use strict';
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const inline=BookInline.html,plain=BookInline.plain;
const status=s=>{$('#book-status').textContent=plain(s);};
const prefix=document.body.dataset.prefix||'';
const previews=$('.book-previews');
if(previews){
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape' && previews.querySelector('a:is(:hover,:focus-visible)')){
      previews.setAttribute('data-dismissed','');
    }
  });
  for(const link of $$('a',previews)){
    for(const event of ['pointerenter','focus'])link.addEventListener(event,()=>previews.removeAttribute('data-dismissed'));
  }
}
const models=new Map(),jobs=new Map(),labEpoch=new WeakMap();
function invalidateLab(el){const revision=(labEpoch.get(el)||0)+1;labEpoch.set(el,revision);const job=jobs.get(el);jobs.delete(el);job?.cancel();const button=$('[data-lab-action=cancel]',el);if(button)button.disabled=true;return revision;}
function clearLabOutput(el){$('.lab-feedback',el).replaceChildren();const panel=$('.lab-simulation',el);panel.hidden=true;panel.replaceChildren();}
function download(name,content){const blob=new Blob([typeof content==='string'?content:JSON.stringify(content,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function pause(){for(const c of models.values())stop(c);window.TinyBookView?.pause();for(const video of $$('video'))video.pause();}
window.BookTools={esc,status,download,prefix,pause,mountModels:root=>mountModels(root),presetModel,releaseModels};
function scopeIds(markup,id){const names=[...markup.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);for(const old of names){markup=markup.replaceAll('id="'+old+'"','id="'+id+'-'+old+'"').replaceAll('url(#'+old+')','url(#'+id+'-'+old+')');}return markup;}
function fields(def,id){return def.fields.map(f=>{const fid=id+'-'+f.key;let input='';if(f.type==='select')input='<select id="'+fid+'" name="'+f.key+'">'+f.options.map(o=>{const val=typeof o==='object'?o.value:o,label=typeof o==='object'?o.label:o;return '<option value="'+esc(val)+'" '+(String(val)===String(f.value)?'selected':'')+'>'+esc(label)+'</option>';}).join('')+'</select>';else if(f.type==='textarea')input='<textarea id="'+fid+'" name="'+f.key+'" spellcheck="false">'+esc(f.value)+'</textarea>';else input='<input id="'+fid+'" name="'+f.key+'" type="'+(f.type==='number'?'number':'text')+'" value="'+esc(f.value)+'" '+(f.step!==undefined?'step="'+esc(f.step)+'" ':'')+(f.min!==undefined?'min="'+f.min+'" ':'')+(f.max!==undefined?'max="'+f.max+'" ':'')+'>';return '<label for="'+fid+'">'+esc(f.label)+input+'</label>';}).join('');}
function metricTable(metrics){return '<table class="metrics-table"><caption>Results for these inputs</caption><thead><tr><th scope="col">Quantity</th><th scope="col">Value</th></tr></thead><tbody>'+Object.entries(metrics).map(([k,v])=>'<tr><th scope="row">'+esc(k)+'</th><td>'+esc(v)+'</td></tr>').join('')+'</tbody></table>';}
function stateText(data){return '<dl class="state-data">'+Object.entries(data||{}).map(([k,v])=>'<dt>'+esc(k)+'</dt><dd>'+esc(typeof v==='object'?JSON.stringify(v,null,2):v)+'</dd>').join('')+'</dl>';}
function adder(frame){const d=frame.data;if(frame.view!=='flow')return SystemsVisuals.render(frame);const values=d.nodes.map(x=>x.match(/(?:Sum|Carry|XOR|Cin)=([01])/)),a=Number(d.nodes[0].match(/A=(\d)/)[1]),b=Number(d.nodes[0].match(/B=(\d)/)[1]),cin=Number(values[2][1]),x=a^b,sum=x^cin,carry=(a&b)|(x&cin);return '<svg class="adder-board" viewBox="0 0 640 290" role="img" aria-label="Full adder: A '+a+', B '+b+', carry in '+cin+', sum '+sum+', carry out '+carry+'. Two XOR gates form the sum; two AND gates and an OR gate form carry."><path class="wire '+(a?'on':'')+'" d="M60 50H150V80H200M120 50V190H200"/><path class="wire '+(b?'on':'')+'" d="M60 110H180V110H200M150 110V220H200"/><path class="wire '+(x?'on':'')+'" d="M290 95H370V80H420M340 95V185H370"/><path class="wire '+(cin?'on':'')+'" d="M60 150H400V110H420M320 150V215H370"/><rect x="200" y="65" width="90" height="60"/><text x="215" y="101">XOR</text><rect x="420" y="65" width="90" height="60"/><text x="435" y="101">XOR</text><rect x="200" y="175" width="90" height="60"/><text x="215" y="211">AND</text><rect x="370" y="165" width="90" height="60"/><text x="385" y="201">AND</text><path class="wire '+((a&b)?'on':'')+'" d="M290 205H325V255H490V220H520"/><path class="wire '+((x&cin)?'on':'')+'" d="M460 195H520"/><rect x="520" y="175" width="65" height="60"/><text x="535" y="211">OR</text><text x="10" y="45">A '+a+'</text><text x="10" y="105">B '+b+'</text><text x="10" y="145">Cin '+cin+'</text><text x="520" y="100">Sum '+sum+'</text><text x="505" y="265">Carry '+carry+'</text></svg>';}
function runModel(c){stop(c);try{const data=Object.fromEntries(new FormData($('form',c.el)));c.result=SystemsEngine.run(c.id,data);if(!c.result?.frames?.length)throw Error('This input produced no states.');c.index=0;$('.model-error',c.el).textContent='';$('.model-metrics',c.el).innerHTML=metricTable(c.result.metrics);$('.trace-list',c.el).innerHTML=c.result.frames.map((f,i)=>'<li><strong>'+esc((i+1)+'. '+f.title)+'</strong><p>'+esc(f.detail)+'</p><details><summary>State values</summary>'+stateText(f.data)+'</details></li>').join('');drawModel(c);return true;}catch(e){c.result=null;for(const selector of ['.model-view','.model-caption','.model-metrics','.trace-list'])$(selector,c.el).replaceChildren();for(const control of $$('[data-model-action],[data-model-scrub]',c.el))control.disabled=true;$('[data-model-count]',c.el).textContent='No valid state';$('.model-error',c.el).textContent=e.message;status(e.message);return false;}}
function drawModel(c){if(!c.result?.frames?.length)return;$('[data-model-action=reset]',c.el).disabled=false;$('[data-model-scrub]',c.el).disabled=false;const f=c.result.frames[c.index];$('.model-view',c.el).innerHTML=scopeIds(c.id==='gates'?adder(f):(window.FilePermissions?.render(f,{interactive:c.id==='file-permissions'})??window.X86Models?.render(f)??SystemsVisuals.render(f,{interactive:c.id==='bits'})),c.el.id);$('.model-caption',c.el).innerHTML='<h4>'+esc(f.title)+'</h4><p>'+esc(f.detail)+'</p>';const scrub=$('[data-model-scrub]',c.el);scrub.max=c.result.frames.length-1;scrub.value=c.index;$('[data-model-count]',c.el).textContent=(c.index+1)+' / '+c.result.frames.length;$('[data-model-action=back]',c.el).disabled=c.index===0;$('[data-model-action=next]',c.el).disabled=c.index===c.result.frames.length-1;$('[data-model-action=play]',c.el).disabled=c.result.frames.length<2;$('[data-model-action=play]',c.el).textContent=c.timer?'Pause':'Play';c.el.dispatchEvent(new CustomEvent('model-state-change',{bubbles:true,detail:{inputs:c.result.params,step:c.index}}));}
function stop(c){if(c.timer){clearInterval(c.timer);c.timer=null;}const b=$('[data-model-action=play]',c.el);if(b)b.textContent='Play';}
function move(c,delta){c.index=Math.max(0,Math.min(c.result.frames.length-1,c.index+delta));drawModel(c);if(c.index===c.result.frames.length-1)stop(c);}
function updatePermissions(c,button){
  const bit=button.dataset.permissionBit,preset=button.dataset.permissionPreset;
  const reset=button.dataset.modelAction==='reset';
  if(bit===undefined&&preset===undefined&&!reset)return false;
  const before=c.result?.frames[0].data;
  let mode=preset||(reset?'0644':null),message='';
  if(bit!==undefined){
    if(!before)return true;
    const index=Number(bit),mask=1<<index;
    mode=(before.value^mask).toString(8).padStart(4,'0');
    const group=before.groups.find(group=>group.bits.some(item=>item.index===index));
    const permission=group.bits.find(item=>item.index===index);
    message=group.label+' '+permission.label+': '+Number(permission.enabled)+' → '+Number(!permission.enabled)+'. Mask '+mask.toString(8).padStart(4,'0')+' selects bit '+index+'. Only this bit changed; mode '+before.mode+' → '+mode+'.';
  }
  $('form',c.el).elements.mode.value=mode;
  if(runModel(c)){
    const after=c.result.frames[0].data;
    message=message||'Mode '+after.mode+'. '+after.summary;
    $('.permission-change',c.el).textContent=message;
    status(message);
    const selector=bit!==undefined?'[data-permission-bit="'+bit+'"]':preset?'[data-permission-preset="'+preset+'"]':'[data-model-action="reset"]';
    $(selector,c.el)?.focus();
  }
  return true;
}
function mountModels(root=document){for(const el of $$('[data-model]',root)){if(el.dataset.modelMounted)continue;el.dataset.modelMounted='true';const id=el.dataset.model,def=SystemsEngine.registry[id];if(!def){el.innerHTML+='<p class="model-error">This figure is unavailable.</p>';continue;}el.innerHTML='<p class="eyebrow">INTERACTIVE FIGURE</p><h3>'+esc(def.title)+'</h3><p>'+esc(def.description)+'</p><form class="model-form">'+fields(def,el.id)+'<button type="submit">Apply inputs</button></form><p class="model-error" role="status"></p><div class="model-view" role="region" tabindex="0" aria-label="'+esc(def.title)+' state diagram"></div><div class="model-caption"></div><div class="model-transport"><button data-model-action="reset">Reset</button><button data-model-action="back">Back</button><button data-model-action="play">Play</button><button data-model-action="next">Next</button><label>Step <input type="range" data-model-scrub min="0" max="1" value="0"><output data-model-count></output></label></div><div class="model-metrics"></div><details><summary>Read the complete trace</summary><ol class="trace-list"></ol></details>';const c={el,id,index:0,timer:null,result:null};models.set(el,c);$('form',el).addEventListener('submit',ev=>{ev.preventDefault();if(runModel(c))status('Updated '+def.title+'.');});el.addEventListener('click',ev=>{const b=ev.target.closest('button');if(!b)return;if(id==='file-permissions'&&updatePermissions(c,b))return;const action=b.dataset.modelAction;if(action&&!c.result)return;if(action==='reset'){stop(c);c.index=0;drawModel(c);}else if(action==='back'||action==='next'){stop(c);move(c,action==='back'?-1:1);status(c.result.frames[c.index].detail);}else if(action==='play'){if(c.timer)stop(c);else if(matchMedia('(prefers-reduced-motion: reduce)').matches)move(c,1);else{if(c.index===c.result.frames.length-1)c.index=0;c.timer=setInterval(()=>move(c,1),1800);drawModel(c);}}else if(b.dataset.bit!==undefined&&id==='bits'){const n=BigInt(c.result.metrics.Unsigned)^(1n<<BigInt(b.dataset.bit));$('form',el).elements.value.value=String(n);runModel(c);$('[data-bit="'+b.dataset.bit+'"]',el)?.focus();}});$('[data-model-scrub]',el).addEventListener('input',ev=>{stop(c);c.index=Number(ev.target.value);drawModel(c);});runModel(c);}}
function presetModel(el,inputs={},step=0){const c=models.get(el);if(!c)return false;const form=$('form',el);for(const [key,value] of Object.entries(inputs)){const field=form.elements[key];if(field)field.value=String(value);}if(!runModel(c))return false;c.index=Math.max(0,Math.min(c.result.frames.length-1,Number(step)||0));drawModel(c);return true;}
function releaseModels(root){for(const [el,c] of models)if(root.contains(el)){stop(c);models.delete(el);}}
function feedback(el,res){const diagnostics=res.diagnostics||res.tests||[];$('.lab-feedback',el).innerHTML='<h4>Local check results</h4><p>'+esc(res.passed)+' of '+esc(res.total)+' behavioral checks passed. This is feedback on the checks below, not a grade or submission.</p><ul>'+diagnostics.map(d=>'<li><strong class="'+(d.passed||d.pass?'':'failed')+'">'+(d.passed||d.pass?'Pass':'Check')+'</strong> '+esc(d.name||d.title||d.test||'Case')+': '+esc(d.message||d.detail||d.reason||'')+'</li>').join('')+'</ul>';}
function mountLabs(){for(const el of $$('[data-lab]')){
  const def=TinyLabs.definitions.find(d=>d.id===el.dataset.lab);if(!def)continue;
  el.innerHTML='<p class="project-meta">BUILD PROJECT · '+esc(def.component)+'</p><h3>'+esc(def.title)+'</h3><p>'+inline(def.brief)+'</p><div class="lab-contract"><p><strong>Connection to the machine.</strong> '+inline(def.integration)+'</p><h4>Required behavior</h4><ul>'+def.constraints.concat(def.invariants).map(t=>'<li>'+inline(t)+'</li>').join('')+'</ul></div><p class="small">Your work stays in this browser tab. Download your source to keep a copy.</p><label for="'+def.id+'-code">Your component implementation</label><textarea id="'+def.id+'-code" spellcheck="false" wrap="soft" autocapitalize="off">'+esc(def.starter)+'</textarea>'+
    '<label for="'+def.id+'-reflection">Reflection (included in your download)</label><p class="small" id="'+def.id+'-reflection-guide">Explain your invariants and use a trace or counterexample to justify what happens at a boundary (15 points). Describe an independent test or performance observation and its limitations (5 points).</p><textarea class="lab-reflection" id="'+def.id+'-reflection" aria-describedby="'+def.id+'-reflection-guide" spellcheck="true"></textarea>'+
    '<div class="lab-actions"><button data-lab-action="check">Run local checks</button><button data-lab-action="simulate">Use in the computer</button><button data-lab-action="cancel" disabled>Stop</button><button data-lab-action="download">Download source</button><button data-lab-action="reset">Restore starter</button></div><label>Open a downloaded project <input type="file" accept=".json,application/json" data-lab-import></label><p class="lab-error" role="status"></p><div class="lab-feedback"></div><div class="lab-simulation" hidden></div>';
  el.addEventListener('click',ev=>{
    const action=ev.target.closest('[data-lab-action]')?.dataset.labAction;if(!action)return;
    const source=$('textarea',el).value;
    if(action==='download'){
      try{
        const {text}=TinyLabs.prepareDownload(def.id,source,$('.lab-reflection',el).value);
        download(def.id+'.json',text);
        $('.lab-error',el).textContent='';
        status('Source downloaded.');
      }catch(e){$('.lab-error',el).textContent=e.message||String(e);}
    }else if(action==='reset'){invalidateLab(el);$('textarea',el).value=def.starter;$('.lab-reflection',el).value='';$('.lab-error',el).textContent='';clearLabOutput(el);}
    else if(action==='cancel'){invalidateLab(el);$('.lab-error',el).textContent='Checks stopped.';}
    else runLabJob(el,def,source,action);
  });
  $('textarea',el).addEventListener('input',()=>{invalidateLab(el);clearLabOutput(el);$('.lab-error',el).textContent='Source changed. Run local checks for this version.';});
  $('[data-lab-import]',el).addEventListener('change',async ev=>{
    const input=ev.target,revision=invalidateLab(el);
    try{
      const file=input.files[0];if(!file)return;
      TinyLabs.checkSubmissionSize(file.size);
      const text=await file.text();if(revision!==labEpoch.get(el))return;
      const submission=TinyLabs.parseSubmission(text);
      if(submission.labId!==def.id)throw Error('This file belongs to '+submission.labId+', not '+def.id+'.');
      $('textarea',el).value=submission.source;$('.lab-reflection',el).value=submission.reflection||'';clearLabOutput(el);$('.lab-error',el).textContent='Source opened in this page only.';
    }catch(e){if(revision===labEpoch.get(el))$('.lab-error',el).textContent=e.message;}
    finally{if(revision===labEpoch.get(el))input.value='';}
  });
}}
function labDemo(component){
  if(component==='bitOps'||component==='fullAdder'){
    return {language:'assembly',source:'LDI r0, 63\nLDI r1, 2\nADD r0, r1\nOUT r0\nHALT',
      title:'The program adds 63 and 2 and sends the sum to the console. The expected byte is 65, the character A.'};
  }
  if(component==='optimize'){
    return {language:'tiny',source:'putc((250 + 10) + 61);',
      title:'In putc((250 + 10) + 61), the first sum wraps to 4. Folding both sums lets the compiler load 65 directly and print A.'};
  }
  const id={rippleAdder:'sum',alu:'sum',ram:'hello',decode:'hello',control:'count',
    encode:'hello',cache:'hello',translate:'hello',allocator:'heap'}[component];
  const sample=TinyComputer.samples.find(x=>x.id===id);
  if(!sample)throw Error('No example program for '+component);
  return sample;
}
async function runLabJob(el,def,source,action){
  const revision=invalidateLab(el);
  $('.lab-error',el).textContent='';
  clearLabOutput(el);
  const stop=$('[data-lab-action=cancel]',el);
  stop.disabled=false;
  let job;
  try{
    const demo=action==='simulate'?labDemo(def.component):null;
    job=demo?TinyLabClient.simulate(def.id,source,demo.source,{language:demo.language,maxInstructions:2000}):TinyLabClient.check(def.id,source);
    jobs.set(el,job);
    const res=await job.promise;
    if(revision!==labEpoch.get(el)||jobs.get(el)!==job)return;
    if(demo){
      const panel=$('.lab-simulation',el);
      panel.hidden=false;
      window.TinyBookView.renderSnapshot(panel,res.state,def.title);
      const explanation=document.createElement('p');
      explanation.textContent=demo.id==='sum'?'The program adds 1 through 5. The expected sum is 15. Address 513 contains '+res.state.memory[513]+'.':
        demo.id==='count'?'The loop prints digits 0 through 9. The conditional jump lets the loop continue until the counter reaches 10.':demo.title;
      $('h4',panel).after(explanation);
      if(def.component==='optimize'){
        const heading=document.createElement('h4'),assembly=document.createElement('pre');
        heading.textContent='Assembly generated with your optimizer';
        assembly.textContent=res.program.assembly;
        panel.append(heading,assembly);
      }
      status('Finished the computer run with your '+def.component+' component.');
    }else{
      feedback(el,res);
      status('Local checks finished. No grade or submission was recorded.');
    }
  }catch(e){
    if(revision===labEpoch.get(el))$('.lab-error',el).textContent=e.message||String(e);
  }finally{
    if(revision===labEpoch.get(el)){jobs.delete(el);stop.disabled=true;}
  }
}
function search(query){const panel=$('#search-results');if(!query){panel.hidden=true;return;}const words=plain(query).toLowerCase().split(/\s+/);const hits=BookData.chapters.flatMap(c=>c.sections.map(s=>({c,s,text:s.title+' '+s.blocks.map(b=>[b.text,b.term,b.title,b.prompt,...(b.paragraphs||[])].filter(Boolean).join(' ')).join(' ')}))).filter(x=>words.every(w=>plain(x.text).toLowerCase().includes(w))).slice(0,25);panel.hidden=false;panel.innerHTML='<h2>Concept search</h2><p>'+hits.length+' matching sections</p><ul>'+hits.map(({c,s})=>'<li><a href="'+prefix+'chapters/'+String(c.number).padStart(2,'0')+'-'+c.id+'.html#'+s.id+'">'+c.number+'. '+inline(s.title)+'</a><p>'+inline(c.title)+'</p></li>').join('')+'</ul><button type="button" id="close-search">Close results</button>';$('button',panel).onclick=()=>{panel.hidden=true;$('#concept-search').focus();};status(hits.length+' matching sections.');$('h2',panel).tabIndex=-1;$('h2',panel).focus();}
document.addEventListener('DOMContentLoaded',()=>{document.documentElement.dataset.theme=matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light';$('#appearance')?.addEventListener('click',()=>{document.documentElement.dataset.theme=document.documentElement.dataset.theme==='dark'?'light':'dark';});$('#book-search')?.addEventListener('submit',ev=>{ev.preventDefault();const q=$('#concept-search').value.trim();search(q);});mountModels();mountLabs();window.TinyBookView?.mount();window.ProjectReference?.mount();});
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});window.addEventListener('pagehide',()=>{pause();for(const el of $$('[data-lab]'))invalidateLab(el);jobs.clear();});
})();
