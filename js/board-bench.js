(function(root,factory){
  const api=factory(typeof module==='object'&&module.exports?require('./tiny-computer.js'):root.TinyComputer);
  if(typeof module==='object'&&module.exports)module.exports=api;else root.TinyBoardBench=api;
})(globalThis,function(T){
  'use strict';
  const pins={
    addition:[['source.a','out',1],['source.b','out',1],['source.cin','out',1],['adder.a','in',1],['adder.b','in',1],['adder.cin','in',1],['adder.sum','out',1],['adder.carry','out',1],['lamp.sum','in',1],['lamp.carry','in',1]],
    memory:[['source.address','out',10],['source.data','out',8],['source.write','out',1],['ram.address','in',10],['ram.data','in',8],['ram.write','in',1],['ram.out','out',8],['display.data','in',8]],
    io:[['source.address','out',10],['source.data','out',8],['source.write','out',1],['decoder.address','in',10],['decoder.data','in',8],['decoder.write','in',1],['decoder.out','out',8],['display.data','in',8]]
  };
  const defaults={addition:[['source.a','adder.a'],['source.b','adder.b'],['source.cin','adder.cin'],['adder.sum','lamp.sum'],['adder.carry','lamp.carry']],memory:[['source.address','ram.address'],['source.data','ram.data'],['source.write','ram.write'],['ram.out','display.data']],io:[['source.address','decoder.address'],['source.data','decoder.data'],['source.write','decoder.write'],['decoder.out','display.data']]};
  function create(mode){if(!pins[mode])throw Error('Unknown board experiment');return {mode,inputs:mode==='addition'?{a:1,b:1,cin:0}:{address:mode==='io'?1023:600,data:65,write:1},wires:defaults[mode].map(([from,to])=>({from,to})),machine:T.create(),edges:0,sample:null,event:'No clock edge yet.'};}
  function pin(b,id){const p=pins[b.mode].find(p=>p[0]===id);if(!p)throw Error('Unknown pin '+id);return p;}
  function connect(b,from,to){
    const a=pin(b,from),z=pin(b,to);
    if(a[1]!=='out'||z[1]!=='in')throw Error('Connect one output to one input.');
    if(a[2]!==z[2])throw Error('Widths differ: '+a[2]+' bits cannot drive '+z[2]+' bits.');
    if(!from.startsWith('source.')&&!/^(lamp|display)\./.test(to))throw Error('A combinational output cannot feed an earlier stage.');
    const old=b.wires.find(w=>w.to===to);
    if(old){if(old.from===from)return;throw Error(to+' already has a driver. Disconnect it first.');}
    b.wires.push({from,to});b.sample=null;
  }
  function disconnect(b,to){pin(b,to);b.wires=b.wires.filter(w=>w.to!==to);b.sample=null;}
  function setInput(b,key,value){
    if(!Object.hasOwn(b.inputs,key))throw Error('Unknown input');
    const max=key==='address'?(b.mode==='memory'?1007:1023):key==='data'?255:1;
    if(!Number.isInteger(value)||value<0||value>max)throw Error(key+' must be an integer from 0 to '+max+'.');
    b.inputs[key]=value;b.sample=null;
  }
  function evaluate(b){
    const signals=Object.fromEntries(pins[b.mode].map(p=>[p[0],null]));
    for(const [key,val] of Object.entries(b.inputs))signals['source.'+key]=val;
    const input=id=>{const w=b.wires.find(w=>w.to===id);return signals[id]=w?(signals[w.from]??null):null;};
    let explanation;
    if(b.mode==='addition'){
      const a=input('adder.a'),bb=input('adder.b'),c=input('adder.cin');
      if([a,bb,c].every(v=>v!==null)){
        const out=T.context(T.componentSet()).fullAdder(a,bb,c);
        signals['adder.sum']=out.sum;signals['adder.carry']=out.carry;
        explanation=a+' + '+bb+' + '+c+' = '+out.sum+' + 2 × '+out.carry+'. The sum stays in this bit position; carry enters the next position.';
      }else explanation='The adder has an open input. An open connection is unknown, not zero.';
      const sum=input('lamp.sum'),carry=input('lamp.carry');
      explanation+=' Sum lamp: '+(sum??'open')+'. Carry lamp: '+(carry??'open')+'.';
    }else{
      const part=b.mode==='memory'?'ram':'decoder',address=input(part+'.address'),data=input(part+'.data'),write=input(part+'.write');
      if(b.mode==='memory'){
        signals['ram.out']=address===null?null:T.reference.ram(b.machine.memory,address,false,0);
        explanation=address===null?'RAM address is open.':'Address '+address+' currently holds '+signals['ram.out']+'. Changing the data input does not write memory.';
      }else{
        signals['decoder.out']=b.sample;
        signals['ram.selected']=address!==null&&address<1008?1:0;
        signals['console.selected']=address===1023?1:0;
        explanation=address===null?'Decoder address is open.':address<1008?'Address '+address+' selects RAM.':address===1023?'Address 1023 selects character output. A write edge appends one byte as a character.':address===1022?'Address 1022 returns console length modulo 256 on a read edge.':'This reserved device address reads zero and ignores writes.';
        explanation+=' The displayed bus byte is sampled only by a clock edge: write data on a write, returned data on a read.';
      }
      input('display.data');
      if(write===null||address===null||write===1&&data===null)explanation+=' Connect the required inputs before advancing the clock.';
    }
    return {signals,explanation,open:pins[b.mode].filter(p=>p[1]==='in'&&signals[p[0]]===null).map(p=>p[0]),snapshot:T.snapshot(b.machine),event:b.event,edges:b.edges};
  }
  function edge(b){
    if(b.mode==='addition')throw Error('Combinational addition has no clocked state.');
    const s=evaluate(b).signals,p=b.mode==='memory'?'ram':'decoder',address=s[p+'.address'],data=s[p+'.data'],write=s[p+'.write'];
    if(address===null||write===null||write===1&&data===null)throw Error('A required input is open; no clock edge was applied.');
    if(b.mode==='memory')b.sample=T.reference.ram(b.machine.memory,address,!!write,data??0);
    else {const returned=T.access(b.machine,address,!!write,data??0);b.sample=write?data:returned;}
    b.edges++;b.event='Edge '+b.edges+': '+(write?'write '+data+' to ':'read from ')+address+'.';
    return evaluate(b);
  }
  return {pins,defaults,create,connect,disconnect,setInput,evaluate,edge};
});
