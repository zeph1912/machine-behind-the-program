(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.TinyComputer = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const SIZE = 1024, MMIO = 1008, OUTPUT = 1023;
  const operations = [
    ['HALT', 'none'], ['LDI', 'ri'], ['MOV', 'rr'], ['LOAD', 'ra'], ['STORE', 'ra'],
    ['ADD', 'rr'], ['SUB', 'rr'], ['AND', 'rr'], ['OR', 'rr'], ['XOR', 'rr'],
    ['CMP', 'rr'], ['SHL', 'rs'], ['SHR', 'rs'], ['JMP', 'target'], ['JZ', 'target'],
    ['JNZ', 'target'], ['JC', 'target'], ['JN', 'target'], ['PUSH', 'r'], ['POP', 'r'],
    ['CALL', 'target'], ['RET', 'none'], ['OUT', 'r'], ['GET', 'rp'], ['PUT', 'rp'],
    ['ALLOC', 'pr'], ['FREE', 'p'], ['NOP', 'none']
  ].map((item, code) => ({code, name:item[0], format:item[1]}));
  const byName = Object.fromEntries(operations.map(o => [o.name,o]));
  function integer(v, lo, hi, name) { if (!Number.isInteger(v) || v < lo || v > hi) throw Error((name || 'value') + ' must be an integer in ' + lo + '–' + hi); return v; }
  function number(token, symbols) {
    if (Object.prototype.hasOwnProperty.call(symbols || {}, token)) return symbols[token];
    if (/^0x[0-9a-f]+$/i.test(token) || /^\d+$/.test(token)) return Number(token);
    if (/^'(?:[^'\\]|\\[nrt0'\\])'$/.test(token)) {
      const c = token.slice(1,-1); return c[0] === '\\' ? ({n:10,r:13,t:9,'0':0,"'":39,'\\':92})[c[1]] : c.charCodeAt(0);
    }
    throw Error('Unknown number or label: ' + token);
  }
  function register(token) { if (!/^r[0-3]$/i.test(token)) throw Error('Expected register r0–r3, got ' + token); return Number(token[1]); }
  const reference = {
    bitOps(a,b) { a &= 1; b &= 1; return {and:a & b,or:a | b,xor:a ^ b,notA:a ^ 1}; },
    fullAdder(a,b,carry,ctx) { const ab = ctx.bitOps(a,b); const pc = ctx.bitOps(ab.xor,carry); return {sum:pc.xor,carry:ctx.bitOps(ab.and,pc.and).or}; },
    rippleAdder(a,b,carry,width,ctx) {
      let value=0; for (let bit=0;bit<width;bit++) { const out=ctx.fullAdder((a>>>bit)&1,(b>>>bit)&1,carry); value |= out.sum<<bit; carry=out.carry; }
      return {value,carry};
    },
    alu(op,a,b,ctx) {
      a &= 255; b &= 255; let value,carry=0,overflow=0;
      if (op==='ADD' || op==='SUB' || op==='CMP') {
        const sub=op!=='ADD', out=ctx.rippleAdder(a,sub ? b^255:b,sub?1:0,8);
        value=out.value; carry=out.carry;
        overflow=((sub ? ((a^b)&(a^value)) : ((~(a^b))&(a^value)))>>>7)&1;
      } else if (op==='AND'||op==='OR'||op==='XOR') {
        value=0; for(let bit=0;bit<8;bit++) value |= ctx.bitOps((a>>>bit)&1,(b>>>bit)&1)[op.toLowerCase()]<<bit;
      } else if (op==='SHL') { value=(a<<b)&255; carry=b ? (a>>>(8-b))&1:0; }
      else if (op==='SHR') { value=a>>>b; carry=b ? (a>>>(b-1))&1:0; }
      else throw Error('Unknown ALU operation '+op);
      return {value:value&255,z:(value&255)===0?1:0,n:(value>>>7)&1,c:carry,v:overflow};
    },
    ram(memory,address,write,value) { integer(address,0,1023,'RAM address'); if(write) memory[address]=integer(value,0,255,'RAM byte'); return memory[address]; },
    decode(bytes) {
      if (!(Array.isArray(bytes)||bytes instanceof Uint8Array) || bytes.length!==4) throw Error('Instruction needs four bytes');
      for(let i=0;i<4;i++) integer(bytes[i],0,255,'instruction byte');
      const [op,a,b,c]=bytes, meta=operations[op]; if(!meta) throw Error('Unknown opcode '+op);
      const fmt=meta.format, word=b+(c<<8);
      if (['r','ri','rr','ra','rs','rp','pr','p'].includes(fmt)) integer(a,0,3,'register');
      if (['rr','rp','pr'].includes(fmt)) integer(b,0,3,'register');
      if (['p','pr'].includes(fmt) && a!==0 && a!==2) throw Error('Address pair must start at r0 or r2');
      if (fmt==='rp' && b!==0 && b!==2) throw Error('Address pair must start at r0 or r2');
      if (fmt==='rs') integer(b,0,7,'shift count');
      if (fmt==='none' && (a||b||c)) throw Error('Reserved instruction operands must be zero');
      if (['r','p'].includes(fmt) && (b||c)) throw Error('Reserved instruction operands must be zero');
      if (['ri','rr','rs','rp','pr'].includes(fmt) && c) throw Error('Reserved instruction operand must be zero');
      if (fmt==='target' && (a || word>=MMIO || word%4)) throw Error('Branch target must be aligned below MMIO');
      if (fmt==='ra' && word>=SIZE) throw Error('Address exceeds 10 bits');
      return {op,a,b,c,word,name:meta.name,format:fmt};
    },
    control(decoded,flags) {
      const name=decoded.name;
      const take=name==='JMP'||name==='CALL'||(name==='JZ'&&!!flags.z)||(name==='JNZ'&&!flags.z)||(name==='JC'&&!!flags.c)||(name==='JN'&&!!flags.n);
      return {operation:name,branch:!!take};
    },
    encode(instruction,symbols,ctx) {
      const meta=byName[instruction.op.toUpperCase()]; if(!meta) throw Error('Unknown mnemonic '+instruction.op);
      const args=instruction.args, fmt=meta.format;
      const count=fmt==='none'?0:['r','p','target'].includes(fmt)?1:2;
      if(args.length!==count) throw Error(meta.name+' expects '+count+' operand(s)');
      let a=0,b=0,c=0;
      if(fmt==='target') { const address=ctx.number(args[0],symbols); integer(address,0,MMIO-1,'branch target'); if(address%4) throw Error('Unaligned branch target'); b=address&255;c=address>>>8; }
      else if(fmt!=='none') {
        a=ctx.register(args[0]);
        if(['rr','rp','pr'].includes(fmt)) b=ctx.register(args[1]);
        else if(['ri','ra','rs'].includes(fmt)) { const value=ctx.number(args[1],symbols); integer(value,0,fmt==='ra'?1023:fmt==='rs'?7:255,'operand'); b=value&255;c=value>>>8; }
      }
      const bytes=[meta.code,a,b,c]; reference.decode(bytes); return bytes;
    },
    optimize(node) {
      if(node.type!=='binary') return {...node};
      const left=reference.optimize(node.left),right=reference.optimize(node.right);
      if(left.type==='number'&&right.type==='number') {
        const a=left.value,b=right.value; const value={'+':()=>a+b,'-':()=>a-b,'&':()=>a&b,'|':()=>a|b,'^':()=>a^b}[node.op]();
        return {type:'number',value:value&255};
      }
      return {type:'binary',op:node.op,left,right};
    },
    cache(cache,address,write,value,backing) {
      if(address>=MMIO) { cache.bypasses++; return backing(address,write,value); }
      const block=Math.floor(address/cache.lineSize),index=block%cache.lines.length,tag=Math.floor(block/cache.lines.length),offset=address%cache.lineSize;
      const line=cache.lines[index];
      if(line.valid && line.tag===tag) cache.hits++;
      else { cache.misses++; const base=address-offset; for(let i=0;i<cache.lineSize;i++) line.data[i]=backing(base+i,false,0);line.tag=tag;line.valid=true; }
      if(write) { backing(address,true,value);line.data[offset]=value; }
      return line.data[offset];
    },
    translate(address,state,mode) {
      integer(address,0,1023,'logical address'); const page=Math.floor(address/state.pageSize),offset=address%state.pageSize,entry=state.pages[page];
      if(!entry || !entry.present) throw Error('Page fault at logical address '+address);
      if(!entry[mode]) throw Error('Protection fault: '+mode+' at '+address);
      integer(entry.frame,0,SIZE/state.pageSize-1,'physical frame');
      const physical=integer(entry.frame*state.pageSize+offset,0,1023,'physical address');
      entry.accessed=true; if(mode==='write') entry.dirty=true;
      return physical;
    },
    allocator(heap,operation,value) {
      if(operation==='alloc') {
        integer(value,1,heap.end-heap.start,'allocation size'); const size=(value+1)&~1;
        for(let i=0;i<heap.blocks.length;i++) { const block=heap.blocks[i]; if(!block.free||block.size<size) continue;
          if(block.size>size) heap.blocks.splice(i+1,0,{address:block.address+size,size:block.size-size,free:true});
          block.size=size;block.free=false;return block.address;
        } return null;
      }
      if(operation!=='free') throw Error('Unknown heap operation');
      const index=heap.blocks.findIndex(b=>b.address===value&&!b.free);if(index<0) throw Error('Invalid or double free');
      heap.blocks[index].free=true;
      for(let i=0;i<heap.blocks.length-1;) { const a=heap.blocks[i],b=heap.blocks[i+1]; if(a.free&&b.free) { a.size+=b.size;heap.blocks.splice(i+1,1); } else i++; }
      return value;
    }
  };
  function componentSet(overrides) { const components={...reference}; for(const [name,fn] of Object.entries(overrides||{})) { if(!Object.hasOwn(reference,name)||typeof fn!=='function') throw Error('Unknown or invalid component '+name); components[name]=fn; } return components; }
  function context(components) { const ctx={number,register,operations}; for(const name of Object.keys(reference)) ctx[name]=(...args)=>components[name](...args,ctx); return ctx; }
  function cacheState() { return {lineSize:8,lines:Array.from({length:4},()=>({valid:false,tag:0,data:new Uint8Array(8)})),hits:0,misses:0,bypasses:0}; }
  function translationState() { return {pageSize:64,pages:Array.from({length:16},(_,frame)=>({frame,present:true,read:true,write:true,execute:true,accessed:false,dirty:false}))}; }
  function create(options={}) { const machine={components:componentSet(options.components)}; return reset(machine); }
  function reset(m) {
    Object.assign(m,{regs:new Uint8Array(4),pc:0,sp:992,flags:{z:0,n:0,c:0,v:0},memory:new Uint8Array(SIZE),console:'',phase:'fetch',halted:false,fault:null,cycles:0,instructions:0,buses:{address:null,data:null,write:false,source:'idle'},current:null,trace:[],cache:cacheState(),translation:translationState(),heap:{start:640,end:768,blocks:[{address:640,size:128,free:true}]}});
    return m;
  }
  function install(m,name,fn) { if(!Object.hasOwn(reference,name)||typeof fn!=='function') throw Error('Unknown or invalid component '+name); m.components[name]=fn; return m; }
  function restore(m,name) { return install(m,name,reference[name]); }
  function load(m,bytes,options={}) {
    if(!bytes || bytes.length>MMIO) throw Error('Program must fit below MMIO');
    Array.from(bytes).forEach(x=>integer(x,0,255,'program byte'));
    const entry=options.entry||0; integer(entry,0,MMIO-1,'entry');if(entry%4) throw Error('Entry must be aligned');
    reset(m);m.memory.set(bytes);m.pc=entry;return m;
  }
  function access(m,address,write,value,mode) {
    integer(address,0,SIZE-1,'bus address');if(write) integer(value,0,255,'bus byte');
    const ctx=context(m.components),physical=ctx.translate(address,m.translation,mode||(write?'write':'read'));
    integer(physical,0,SIZE-1,'translated address');
    if(mode==='execute'&&physical>=MMIO)throw Error('Cannot execute an MMIO address');
    const backing=(addr,wr,val)=>{
      if(addr>=MMIO) { if(wr&&addr===OUTPUT) m.console+=String.fromCharCode(val);return !wr&&addr===1022?m.console.length&255:0; }
      return ctx.ram(m.memory,addr,wr,val);
    };
    const data=ctx.cache(m.cache,physical,!!write,value||0,backing);
    integer(data,0,255,'memory read'); m.buses={address,physical,data:write?value:data,write:!!write,source:mode==='execute'?'fetch':physical>=MMIO?'mmio':'memory'};
    return data;
  }
  function record(m,event) { m.trace.push({cycle:m.cycles,phase:m.phase,pc:m.pc,regs:Array.from(m.regs),flags:{...m.flags},sp:m.sp,consoleLength:m.console.length,event,buses:{...m.buses}});if(m.trace.length>120)m.trace.shift(); }
  function push(m,value) { if(m.sp<=768) throw Error('Stack overflow');access(m,m.sp-1,true,value);m.sp--; }
  function pop(m) { if(m.sp>=992) throw Error('Stack underflow');const value=access(m,m.sp,false,0);m.sp++;return value; }
  function transferReturnAddress(m,write,word) {
    const base=write?m.sp-2:m.sp;
    if(base<768) throw Error('Stack overflow');
    if(base+2>992) throw Error('Stack underflow');

    const pending={
      components:m.components, console:m.console, memory:m.memory.slice(),
      cache:{...m.cache,lines:m.cache.lines.map(line=>({...line,data:line.data.slice()}))},
      translation:{...m.translation,pages:m.translation.pages.map(page=>page&&{...page})}
    };
    if(write) {
      access(pending,base+1,true,word>>>8);
      access(pending,base,true,word&255);
    } else {
      const low=access(pending,base,false,0),high=access(pending,base+1,false,0);
      word=low+(high<<8);
      if(word>=MMIO||word%4)throw Error('Invalid return address');
    }
    if(write)m.memory.set(pending.memory);
    Object.assign(m.cache,pending.cache);
    m.translation.pages.forEach((page,i)=>{if(page)Object.assign(page,pending.translation.pages[i]);});
    m.console=pending.console;
    m.buses=pending.buses;
    m.sp=write?base:base+2;
    return word;
  }
  function pair(m,r) { return integer(m.regs[r]+m.regs[r+1]*256,0,1023,'register address'); }
  function execute(m) {
    const d=m.current.decoded,c=m.current.control,name=c.operation,ctx=context(m.components),r=m.regs;
    if(!byName[name] || name!==d.name) throw Error('Control operation must match decoded instruction');
    let next=(m.pc+4)&1023;
    if(name==='HALT')m.halted=true;
    else if(name==='LDI')r[d.a]=d.b;
    else if(name==='MOV')r[d.a]=r[d.b];
    else if(name==='LOAD')r[d.a]=access(m,d.word,false,0);
    else if(name==='STORE')access(m,d.word,true,r[d.a]);
    else if(['ADD','SUB','AND','OR','XOR','CMP','SHL','SHR'].includes(name)) {
      const out=ctx.alu(name,r[d.a],['SHL','SHR'].includes(name)?d.b:r[d.b]);integer(out.value,0,255,'ALU result');
      for(const key of ['z','n','c','v']) integer(out[key],0,1,'ALU flag '+key);
      m.flags={z:out.z,n:out.n,c:out.c,v:out.v};if(name!=='CMP')r[d.a]=out.value;
    } else if(['JMP','JZ','JNZ','JC','JN'].includes(name)) { if(c.branch)next=d.word; }
    else if(name==='PUSH')push(m,r[d.a]);
    else if(name==='POP')r[d.a]=pop(m);
    else if(name==='CALL') { if(c.branch) {transferReturnAddress(m,true,next);next=d.word;} }
    else if(name==='RET')next=transferReturnAddress(m,false);
    else if(name==='OUT')access(m,OUTPUT,true,r[d.a]);
    else if(name==='GET')r[d.a]=access(m,pair(m,d.b),false,0);
    else if(name==='PUT')access(m,pair(m,d.b),true,r[d.a]);
    else if(name==='ALLOC') { const address=ctx.allocator(m.heap,'alloc',r[d.b]);if(address!==null)integer(address,640,767,'heap address');const result=address===null?1023:address;r[d.a]=result&255;r[d.a+1]=result>>>8; }
    else if(name==='FREE')ctx.allocator(m.heap,'free',pair(m,d.a));
    m.pc=next;
    m.instructions++;
  }
  function step(m) {
    if(m.halted||m.fault)return m;
    m.cycles++;
    try {
      if(m.phase==='fetch') { if(m.pc>=MMIO||m.pc%4)throw Error('PC must be aligned below MMIO');m.current={address:m.pc,bytes:[],decoded:null,control:null};for(let i=0;i<4;i++)m.current.bytes.push(access(m,m.pc+i,false,0,'execute'));record(m,'Fetch four instruction bytes');m.phase='decode'; }
      else if(m.phase==='decode') { const ctx=context(m.components);m.current.decoded=ctx.decode(m.current.bytes);m.current.control=ctx.control(m.current.decoded,m.flags);record(m,'Decode '+m.current.decoded.name);m.phase='execute'; }
      else { execute(m);record(m,m.current.decoded.name);m.phase='fetch'; }
    } catch(error) { m.fault=error.message||String(error);record(m,'Fault: '+m.fault); }
    return m;
  }
  function run(m,options={}) { const budget=options.maxInstructions===undefined?10000:integer(options.maxInstructions,1,1000000,'instruction budget');const limit=m.instructions+budget;let phases=0;while(!m.halted&&!m.fault&&m.instructions<limit&&phases++<budget*3+3)step(m);return m; }
  function splitArguments(text) {
    if(!text.trim())return [];const parts=[];let start=0,quote=null,escape=false;
    for(let i=0;i<text.length;i++){const char=text[i];if(escape){escape=false;continue;}if(quote){if(char==='\\')escape=true;else if(char===quote)quote=null;}else if(char==='"'||char==="'")quote=char;else if(char===','){parts.push(text.slice(start,i).trim());start=i+1;}}
    if(quote)throw Error('Unclosed quoted operand');parts.push(text.slice(start).trim());if(parts.some(part=>!part))throw Error('Empty operand');return parts;
  }
  function stripComment(text) { let quote=null,escape=false;for(let i=0;i<text.length;i++){const c=text[i];if(escape){escape=false;continue;}if(c==='\\'&&quote){escape=true;continue;}if(quote){if(c===quote)quote=null;}else if(c==='"'||c==="'")quote=c;else if(c===';')return text.slice(0,i);}return text; }
  function assemble(source,options={}) {
    if(typeof source!=='string'||source.length>100000)throw Error('Assembly source must be text under 100000 characters');
    const ctx=context(componentSet(options.components)),symbols=Object.create(null),entries=[];let offset=0;
    source.split(/\r?\n/).forEach((raw,index)=>{
      let text=stripComment(raw).trim();if(!text)return;
      const label=text.match(/^([A-Za-z_]\w*):/);if(label){if(Object.hasOwn(symbols,label[1]))throw Error('Duplicate label '+label[1]);symbols[label[1]]=offset;text=text.slice(label[0].length).trim();if(!text)return;}
      const match=text.match(/^(\S+)(?:\s+(.*))?$/),op=match[1],rest=match[2]||'';let data=null,length=4,args=[];
      if(op==='.byte'){args=splitArguments(rest);if(!args.length)throw Error('Empty .byte');length=args.length;}
      else if(op==='.string'){try {const value=JSON.parse(rest);if(typeof value!=='string')throw Error();data=Array.from(value,c=>integer(c.charCodeAt(0),0,255,'string byte')).concat(0);length=data.length;}catch(e){throw Error('Line '+(index+1)+': .string requires a JSON string of byte characters');}}
      else if(op==='.align'){if(rest!=='4')throw Error('Only .align 4 is supported');data=Array((4-offset%4)%4).fill(0);length=data.length;}
      else {if(offset%4)throw Error('Line '+(index+1)+': instruction must be aligned; use .align 4');args=splitArguments(rest);}
      entries.push({op,args,data,address:offset,line:index+1,text});offset+=length;if(offset>MMIO)throw Error('Program overlaps MMIO');
    });
    const bytes=[],listing=[];
    for(const entry of entries) {let data;try{data=entry.data!==null?entry.data:entry.op==='.byte'?entry.args.map(x=>integer(number(x,symbols),0,255,'data byte')):ctx.encode(entry,symbols);if(!data||data.length!==(entry.op.startsWith('.')?data.length:4))throw Error('Encoder must return four bytes');Array.from(data).forEach(x=>integer(x,0,255,'encoded byte'));}catch(e){throw Error('Line '+entry.line+': '+e.message);}bytes.push(...data);listing.push({...entry,bytes:Array.from(data)});}
    return {bytes:new Uint8Array(bytes),entry:0,listing,symbols:{...symbols},source};
  }
  function tokenize(source) {
    const tokens=[];let pos=0;
    while(pos<source.length){const tail=source.slice(pos);let m;if((m=tail.match(/^\s+/))||(m=tail.match(/^\/\/[^\n]*/))){pos+=m[0].length;continue;}
      if((m=tail.match(/^"(?:[^"\\]|\\.)*"/))||(m=tail.match(/^(?:0x[0-9a-fA-F]+|\d+)/))||(m=tail.match(/^[A-Za-z_]\w*/))||(m=tail.match(/^(?:==|!=|>=|[{}();=+\-&|^<])/))){tokens.push({value:m[0],position:pos});pos+=m[0].length;}else throw Error('Unexpected character at '+pos+': '+source[pos]);
    } tokens.push({value:'<eof>',position:pos});return tokens;
  }
  function parse(source) {
    const tokens=tokenize(source);let cursor=0;const variables=new Set();const peek=()=>tokens[cursor].value;
    function take(expected){const token=tokens[cursor++];if(expected&&token.value!==expected)throw Error('Expected '+expected+' at '+token.position+', got '+token.value);return token.value;}
    function atom(){if(peek()==='('){take('(');const node=expression();take(')');return node;}const token=take();if(/^(0x[0-9a-fA-F]+|\d+)$/.test(token))return {type:'number',value:integer(Number(token),0,255,'literal')};if(!variables.has(token))throw Error('Unknown variable '+token);return {type:'variable',name:token};}
    const precedence={'|':1,'^':2,'&':3,'+':4,'-':4};
    function expression(min=1){let left=atom();while(precedence[peek()]>=min){const op=take(),right=expression(precedence[op]+1);left={type:'binary',op,left,right};}return left;}
    function condition(){take('(');const left=expression(),op=take();if(!['==','!=','<','>='].includes(op))throw Error('Condition needs ==, !=, <, or >=');const right=expression();take(')');return {left,op,right};}
    function block(){take('{');const body=[];while(peek()!=='}'){if(peek()==='<eof>')throw Error('Unclosed block');body.push(statement());}take('}');return body;}
    function statement(){const start=take();if(start==='let'){const name=take();if(!/^[A-Za-z_]\w*$/.test(name)||['let','while','if','else','putc','print','halt'].includes(name))throw Error('Invalid variable name');if(variables.has(name))throw Error('Duplicate variable '+name);if(variables.size===64)throw Error('At most 64 variables');take('=');const value=expression();variables.add(name);take(';');return {type:'let',name,value};}
      if(start==='while'){const test=condition();return {type:'while',test,body:block()};}
      if(start==='if'){const test=condition(),body=block(),otherwise=peek()==='else'?(take('else'),block()):[];return {type:'if',test,body,otherwise};}
      if(start==='print'){take('(');let text;try{text=JSON.parse(take());}catch(e){throw Error('print requires a string literal');}if(typeof text!=='string'||Array.from(text).some(c=>c.charCodeAt(0)>255))throw Error('print requires byte characters');take(')');take(';');return {type:'print',text};}
      if(start==='putc'){take('(');const value=expression();take(')');take(';');return {type:'putc',value};}
      if(start==='halt'){take(';');return {type:'halt'};}
      if(!variables.has(start))throw Error('Unknown statement or variable '+start);take('=');const value=expression();take(';');return {type:'assign',name:start,value};
    }
    const body=[];while(peek()!=='<eof>')body.push(statement());return {type:'program',body,variables:Array.from(variables)};
  }
  function compile(source,options={}) {
    if(typeof source!=='string'||source.length>20000)throw Error('Compiler input must be text under 20000 characters');
    const ast=parse(source),ctx=context(componentSet(options.components)),lines=[],slots=Object.fromEntries(ast.variables.map((name,i)=>[name,512+i]));let labels=0;
    const emit=line=>lines.push(line),label=()=>`_L${labels++}`;
    function expr(raw,depth=0){if(depth>100)throw Error('Expression nesting exceeds limit');const node=ctx.optimize(raw);if(node.type==='number')emit('LDI r0, '+integer(node.value,0,255,'optimized literal'));else if(node.type==='variable'){if(!Object.hasOwn(slots,node.name))throw Error('Optimizer introduced unknown variable');emit('LOAD r0, '+slots[node.name]);}else if(node.type==='binary'){expr(node.left,depth+1);emit('PUSH r0');expr(node.right,depth+1);emit('MOV r1, r0');emit('POP r0');const op={'+':'ADD','-':'SUB','&':'AND','|':'OR','^':'XOR'}[node.op];if(!op)throw Error('Optimizer introduced unknown operator');emit(op+' r0, r1');}else throw Error('Optimizer returned invalid AST');}
    function falseBranch(test,target){expr(test.left);emit('PUSH r0');expr(test.right);emit('MOV r1, r0');emit('POP r0');emit('CMP r0, r1');if(test.op==='==')emit('JNZ '+target);else if(test.op==='!=')emit('JZ '+target);else if(test.op==='<')emit('JC '+target);else{const skip=label();emit('JC '+skip);emit('JMP '+target);emit(skip+':');}}
    function statements(body){for(const stmt of body){if(stmt.type==='let'||stmt.type==='assign'){expr(stmt.value);emit('STORE r0, '+slots[stmt.name]);}else if(stmt.type==='print'){for(const ch of stmt.text){emit('LDI r0, '+ch.charCodeAt(0));emit('OUT r0');}}else if(stmt.type==='putc'){expr(stmt.value);emit('OUT r0');}else if(stmt.type==='halt')emit('HALT');else if(stmt.type==='while'){const start=label(),done=label();emit(start+':');falseBranch(stmt.test,done);statements(stmt.body);emit('JMP '+start);emit(done+':');}else if(stmt.type==='if'){const alternate=label(),done=label();falseBranch(stmt.test,alternate);statements(stmt.body);emit('JMP '+done);emit(alternate+':');statements(stmt.otherwise);emit(done+':');}}}
    statements(ast.body);emit('HALT');const assembly=lines.join('\n'),result=assemble(assembly,options);if(result.bytes.length>512)throw Error('Compiled program exceeds 512-byte code region');return {...result,source,assembly,ast,variables:slots};
  }
  function snapshot(m) {
    const {current,trace,translation,heap}=m;
    return {
      regs:Array.from(m.regs),pc:m.pc,sp:m.sp,flags:{...m.flags},memory:Array.from(m.memory),
      console:m.console,phase:m.phase,halted:m.halted,fault:m.fault,cycles:m.cycles,
      instructions:m.instructions,buses:{...m.buses},
      cache:{...m.cache,lines:m.cache.lines.map(l=>({...l,data:Array.from(l.data)}))},
      ...structuredClone({current,trace,translation,heap})
    };
  }
  const samples=[
    {id:'hello',title:'Hello world — compiler to MMIO',language:'tiny',source:'print("Hello, world!\\n");'},
    {id:'sum',title:'Loop: inspect the sum in memory',language:'tiny',source:'let i = 1;\nlet sum = 0;\nwhile (i < 6) {\n  sum = sum + i;\n  i = i + 1;\n}\n// Inspect sum at address 513: its byte value is 15.\n// putc emits one character, not a decimal number.\nhalt;\n'},
    {id:'count',title:'Count 0 through 9',language:'tiny',source:'let n = 0;\nwhile (n < 10) {\n  putc(n + 48);\n  n = n + 1;\n}\nputc(10);'},
    {id:'assembly',title:'Assembly: addition and output',language:'assembly',source:'LDI r0, 20\nLDI r1, 22\nADD r0, r1\nSTORE r0, 600\nLDI r0, 65\nOUT r0\nHALT'},
    {id:'call',title:'A call uses the stack',language:'assembly',source:'LDI r0, 72\nCALL emit\nLDI r0, 105\nCALL emit\nHALT\nemit:\nOUT r0\nRET'},
    {id:'heap',title:'Allocate, write, read, and free',language:'assembly',source:'LDI r2, 4\nALLOC r0, r2\nLDI r3, 65\nPUT r3, r0\nGET r2, r0\nOUT r2\nFREE r0\nHALT'}
  ];
  const definition={name:'8-bit teaching computer',dataBits:8,addressBits:10,memoryBytes:SIZE,registers:4,instructionBytes:4,phases:['fetch','decode','execute'],mmio:{start:MMIO,output:OUTPUT,consoleLength:1022},regions:[{name:'compiled code',start:0,end:511},{name:'compiler variables',start:512,end:575},{name:'scratch',start:576,end:639},{name:'heap',start:640,end:767},{name:'stack',start:768,end:991},{name:'reserved RAM',start:992,end:1007},{name:'MMIO',start:1008,end:1023}],operations,components:Object.keys(reference)};
  return {create,reset,load,step,run,install,restore,assemble,compile,parse,access,snapshot,reference,context,componentSet,operations,definition,samples,cacheState,translationState};
});
