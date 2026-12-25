(function(root,factory){'use strict';const api=factory(typeof module==='object'&&module.exports?require('./tiny-computer.js'):root.TinyComputer);if(typeof module==='object'&&module.exports)module.exports=api;else root.TinyLabs=api;})(typeof globalThis!=='undefined'?globalThis:this,function(T){
  'use strict';
  const definitions=[
    {id:'lab-bits',title:'01 · Gates that carry a program',chapter:3,component:'bitOps',brief:'Implement the four one-bit truth tables. Build XOR from AND, OR, and complement and verify that the full machine still computes byte arithmetic.',starter:'function bitOps(a, b) {\n  // Inputs are bits, exactly 0 or 1.\n  // TODO: construct AND, OR, XOR, and complement of a.\n  return { and: 0, or: 0, xor: 0, notA: 0 };\n}',constraints:['Use only `&`, `|`, `~`, parentheses and constants for gate expressions; keep outputs to one bit.','Do not call a reference implementation or branch on individual test cases.'],invariants:['Every output is exactly 0 or 1.','XOR is symmetric; a XOR a = 0; a OR complement(a) = 1.'],integration:'The teaching computer uses these gates for its `AND`, `OR`, and `XOR` instructions and for the adders that pass carry bits between stages. The addition-and-output sample runs with your gate functions.',compatibility:'Practices the bit-level reasoning goals of Data Lab through original one-bit circuits; it is not a copy of Data Lab puzzles.',testDescriptions:['All four input pairs and one-bit outputs','Symmetry, self-XOR, and complement identities','Whole-machine addition, subtraction, and logical instruction witness']},
    {id:'lab-full-adder',title:'02 · One stage of carry',chapter:9,component:'fullAdder',brief:'Build a full adder using the supplied gate helper. Return the sum bit and the carry-out bit separately. To add two bytes, the simulator calls your full adder once for each of the eight bit positions.',starter:'function fullAdder(a, b, carry, ctx) {\n  const ab = ctx.bitOps(a, b);\n  // TODO: combine ab with carry using ctx.bitOps.\n  return { sum: 0, carry: 0 };\n}',constraints:['Use `ctx.bitOps` for Boolean operations.','Do not use `+`, `-`, numeric lookup tables, or reference implementations.'],invariants:['a + b + carry = sum + 2 × carryOut.','Both output fields are bits.'],integration:'The byte ripple adder delegates all eight stages to this function.',compatibility:'Builds original Architecture Lab prerequisite reasoning about combinational logic and carry.',testDescriptions:['All eight full-adder cases','Ripple carry across eight stages','Arithmetic CPU witness']},
    {id:'lab-ripple-adder',title:'03 · Carry across a word',chapter:9,component:'rippleAdder',brief:'Implement a ripple adder for a chosen width from 1 through 8 bits. Return both the sum at that width and the carry out of the highest bit.',starter:'function rippleAdder(a, b, carry, width, ctx) {\n  let value = 0;\n  // TODO: for each bit from low to high, call ctx.fullAdder.\n  return { value, carry };\n}',constraints:['Use `ctx.fullAdder` once for each bit position.','Do not compute the final result with native `+`; `width` is 1 through 8.'],invariants:['The returned `value` contains the low `width` bits of the sum of `a`, `b`, and the input `carry`.','Carry-out equals the bit just beyond the chosen width.'],integration:'The `ADD`, `SUB`, and `CMP` instructions use this result. Conditional branches then use the flags computed from it.',compatibility:'An original small processor datapath task connected to Architecture Lab goals.',testDescriptions:['All operands for widths 1–5 and byte boundary patterns','Seeded byte witnesses with both carry inputs','Overflow and branch integration']},
    {id:'lab-alu',title:'04 · Results are only half the ALU',chapter:9,component:'alu',brief:'Implement the byte operations `ADD`, `SUB`, `CMP`, `AND`, `OR`, `XOR`, `SHL`, and `SHR`, returning the zero, sign, carry, and overflow flags with each result. After `CMP r0, r1`, the carry flag is 1 if the unsigned byte in `r0` is greater than or equal to the unsigned byte in `r1`, and 0 otherwise. Suppose `r0` holds `0xFF` and `r1` holds `0x01`. As signed bytes, these represent −1 and 1. The unsigned comparison uses 255 and 1, so it sets carry to 1 and a following `JC` (jump if carry) takes the branch.',starter:'function alu(op, a, b, ctx) {\n  // TODO: arithmetic must use ctx.rippleAdder.\n  // SUB and CMP use a + complement(b) + 1.\n  // Return value and four one-bit flags.\n  return { value: 0, z: 1, n: 0, c: 0, v: 0 };\n}',constraints:['Use `ctx.rippleAdder` for addition/subtraction and `ctx.bitOps` for logical gates.','After subtraction, `c = 1` means no unsigned borrow. Shifts use counts 0–7 and set `v = 0`.'],invariants:['The zero flag `z` and sign flag `n` describe the retained byte result.','Signed overflow and unsigned carry are independent.','`CMP` computes the same flags as `SUB`; the CPU leaves the destination register unchanged.'],integration:'The compiler emits `CMP` instructions and carry-based branches for `<` and `>=`.',compatibility:'Connects Data Lab representation reasoning to processor flag/control work; all cases are original.',testDescriptions:['Arithmetic carry/overflow boundary grid','Logical operations and all shift counts','Compiled unsigned loop and sum']},
    {id:'lab-memory',title:'05 · A byte-addressed backing store',chapter:9,component:'ram',brief:'Implement raw byte-addressed RAM reads and writes, reject invalid addresses/bytes, and preserve every unrelated byte. Then observe instruction fetch, cache fills, stack traffic, and MMIO bypass in the same machine.',starter:'function ram(memory, address, write, value) {\n  // TODO: validate address (0–1023 integer), and value for writes (0–255).\n  // Only a write may mutate memory. Return the addressed byte.\n  return 0;\n}',constraints:['Throw an `Error` for malformed addresses and write values.','Do not allocate a replacement memory array or handle console output here; MMIO is routed before raw RAM.'],invariants:['A write changes exactly one byte.','Each machine keeps its own memory array.','Reads leave backing memory unchanged.'],integration:'For RAM accesses, the cache calls this component to fill a missing line or perform a write-through update. The machine routes device accesses separately.',compatibility:'Original memory-path work connecting processor and cache concepts, rather than an isolated array exercise.',testDescriptions:['First/last address and byte boundaries','Nonmutation, aliasing, malformed operands','Self-consistent fetch/load/store/call/return/MMIO execution']},
    {id:'lab-decoder',title:'06 · Decode without guessing',chapter:10,component:'decode',brief:'Decode each legal four-byte instruction and reject encodings with nonzero reserved bits, invalid register pairs, or unaligned branch targets. Report malformed input as a machine fault.',starter:'function decode(bytes, ctx) {\n  // ctx.operations gives {code, name, format} for every opcode.\n  // TODO: validate all bytes and operands for the format.\n  const [op, a, b, c] = bytes;\n  return { op, a, b, c, word: b + (c << 8), name: "NOP", format: "none" };\n}',constraints:['Use the published format table and validate reserved fields.','Reject branch targets in MMIO and address pairs other than `r0:r1` or `r2:r3`.'],invariants:['Every accepted encoding has one specified meaning.','The decoded `word` combines bytes `b` and `c` in little-endian order. Address formats permit at most 10 bits.'],integration:'Every fetch passes through this decoder before control can select an operation.',compatibility:'Original machine-code/Architecture Lab decoding practice; not a Bomb Lab binary or answer set.',testDescriptions:['Every legal instruction format','Reserved bits, unknown opcodes and pair/target boundaries','Assembler-to-CPU round trip']},
    {id:'lab-control',title:'07 · Choose a next action',chapter:10,component:'control',brief:'Implement the control function called after an instruction is decoded. Return its operation name and indicate whether a conditional branch is taken for the current flags.',starter:'function control(decoded, flags) {\n  // TODO: return the decoded operation and whether a branch is taken.\n  // CALL and JMP are unconditional; JZ/JNZ/JC/JN test one flag.\n  return { operation: decoded.name, branch: false };\n}',constraints:['Return `{operation: decoded.name, branch: boolean}`.','Do not change decoded fields or flags. Nonbranch operations return `branch: false`.'],invariants:['For the same zero flag, exactly one of `JZ` and `JNZ` takes its branch.','`JMP` and `CALL` always return `branch: true`.'],integration:'The CPU uses the returned `branch` field to choose the next `PC` and determine whether a `CALL` instruction pushes a return address.',compatibility:'Exercises original control reasoning aligned with Architecture Lab and machine-code debugging goals.',testDescriptions:['All 16 flag combinations for every operation, with inputs unchanged','Both outcomes of a loop branch','Nested calls and returns']},
    {id:'lab-assembler',title:'08 · Encode an assembly instruction',chapter:5,component:'encode',brief:'Encode a parsed assembly instruction using the symbol table supplied by the first pass. Handle little-endian 10-bit addresses, reject operand overflows, and produce code the same CPU can execute.',starter:'function encode(instruction, symbols, ctx) {\n  // instruction: {op, args, line}; ctx.operations describes formats.\n  // ctx.number(token, symbols), ctx.register(token) parse operands.\n  // TODO: check the number of operands and emit exactly four integer bytes.\n  return [0, 0, 0, 0];\n}',constraints:['Implement instruction encoding; do not call `ctx.encode` or a reference encoder.','Validate operand count, register pairs, address/byte/shift bounds, and reserved fields.'],invariants:['Decoding the emitted bytes recovers the intended operation and operands.','Label relocation preserves high address bits.'],integration:'The assembler invokes this component during pass two, and the compiler feeds its generated assembly through the same path.',compatibility:'Original relocation and machine-code task aligned with the goals of reading/disassembling machine programs.',testDescriptions:['Every operand format and high address bits','Operand errors and labels','Compiled program assembled with the submitted encoder']},
    {id:'lab-compiler',title:'09 · Fold constants, preserve meaning',chapter:6,component:'optimize',brief:'Write a function that recursively simplifies constant expressions in an abstract syntax tree (AST), without changing the input tree. Leave variable operands in their original order. You can inspect the generated assembly instructions and run the program to see its output.',starter:'function optimize(node) {\n  // number: {type:"number",value}; variable: {type:"variable",name}\n  // binary: {type:"binary",op,left,right}, op in + - & | ^\n  // TODO: For a binary node, call optimize on its left and right operands.\n  // If both results are number nodes, apply the operator to their values\n  // and return a number node containing the low 8 bits of the result.\n  // For example, 254 + 4 gives 258, which wraps to 2 in one byte.\n  // Otherwise, keep the operator and use the two optimized operands.\n  return node;\n}',constraints:['Do not mutate the input tree.','Fold every all-constant subtree; preserve variable order and the shape of nonconstant operations.','Do not call a reference optimizer.'],invariants:['Optimized expressions evaluate to the same byte for every variable environment.','Constant folding wraps at each byte operation.'],integration:'Before generating instructions for an expression, the compiler calls this function to simplify its syntax tree.',compatibility:'An original scoped compiler task; this is not C and does not substitute for the full CMU labs.',testDescriptions:['Nested constants, wrapping subtraction and identities','Purity and variable-order preservation','Compiled loop execution with optimized expressions']},
    {id:'lab-cache',title:'10 · A cache in the memory path',chapter:12,component:'cache',brief:'Implement a direct-mapped cache with four cache lines and 8 bytes per line, using write-through and write-allocate. Count hits and misses, replace conflicting blocks, and send MMIO requests directly to the device.',starter:'function cache(cache, address, write, value, backing) {\n  // cache: {lineSize,lines:[{valid,tag,data}],hits,misses,bypasses}\n  // backing(address, write, value) accesses the underlying device.\n  // TODO: tag/index/offset, fill, write-through, and MMIO bypass.\n  return backing(address, write, value);\n}',constraints:['MMIO addresses 1008–1023 bypass the cache and increment `bypasses`.','Count one hit or miss per non-MMIO request. On a write miss, fill the cache line before storing the new byte.','Never read an unrelated MMIO register during a fill.'],invariants:['A valid line tag distinguishes addresses sharing an index.','Writes update backing RAM and the cached byte.','The cache preserves the values returned by memory reads and the effects of memory writes.'],integration:'Instruction fetch, CPU data, stack, and console traffic use the same observable cache path.',compatibility:'Practices original Cache Lab concepts (tag/index/offset, conflicts, misses), with a functional write-through cache rather than a trace-only replica.',testDescriptions:['Cold/hit/conflict sequence with exact counters','Write allocate and backing-store coherence','MMIO side-effect bypass','Cached complete-machine output']},
    {id:'lab-translation',title:'11 · Translate, then protect',chapter:14,component:'translate',brief:'Translate 10-bit logical addresses through 64-byte pages, enforce present and read/write/execute permissions, and set accessed/dirty bits only after successful validation.',starter:'function translate(address, state, mode) {\n  // state.pages[VPN] = {frame,present,read,write,execute,accessed,dirty}\n  // TODO: validate address, permission, frame; return frame*pageSize+offset.\n  return address;\n}',constraints:['Reject missing pages and denied operations with an `Error`.','Read/execute mark accessed, write marks accessed and dirty.','Validate the physical frame before mutating bookkeeping.'],invariants:['Translation preserves page offset.','Rejected accesses do not dirty a page or silently alias another address.'],integration:'All logical CPU reads, writes, and fetches pass through translation before physical cache lookup.',compatibility:'Original virtual-memory task extending the first six selected topic areas; it does not claim equivalence to a specific CMU lab.',testDescriptions:['Page-boundary and remapped-frame addresses','Permission/presence faults and state mutation','Nonidentity code/data mapping in the running CPU']},
    {id:'lab-allocator',title:'12 · Heap blocks that survive a program',chapter:14,component:'allocator',brief:'Implement first-fit allocation with even-byte rounding, split blocks, validate frees, and coalesce adjacent free blocks. Then use the `ALLOC`, `PUT`, `GET`, and `FREE` instructions to exercise the heap from machine code.',starter:'function allocator(heap, operation, value) {\n  // heap: {start:640,end:768,blocks:[{address,size,free}]}\n  // alloc: return address or null; free: return released address.\n  // TODO: validate, find/split, or free/coalesce.\n  return null;\n}',constraints:['Round allocation sizes to the next even byte and use first fit.','Return `null` on exhaustion without changing blocks.','Throw on zero/invalid size, interior-pointer free, and double free.'],invariants:['Blocks exactly partition the heap with no overlap or gaps.','Allocated payload intervals are disjoint and addresses remain stable until free.','No two adjacent free blocks remain after free.'],integration:'The simulator calls your allocator when it executes `ALLOC` and `FREE`. The `PUT` and `GET` instructions access the allocated memory through address translation and the cache.',compatibility:'Original Malloc Lab-inspired correctness/invariant work with a small explicit block list; performance and full C allocator engineering remain human-review extensions.',testDescriptions:['Alignment, exact fit and exhaustion','Fragmentation, reuse and bidirectional coalescing','Malformed operations and partition invariants','Machine allocation/read/write/free witness']}
  ];
  function assert(condition,message){if(!condition)throw Error(message||'Assertion failed');}
  function sameValue(actual,expected){
    if(actual===expected)return true;
    if(actual===null||expected===null||typeof actual!=='object'||typeof expected!=='object')return false;
    if(Array.isArray(actual)!==Array.isArray(expected))return false;
    if(Array.isArray(actual)&&actual.length!==expected.length)return false;
    const a=Object.keys(actual).sort(),b=Object.keys(expected).sort();
    return a.length===b.length&&a.every((key,i)=>key===b[i]&&sameValue(actual[key],expected[key]));
  }
  function equal(actual,expected,message){assert(sameValue(actual,expected),(message?message+': ':'')+'expected '+JSON.stringify(expected)+', received '+JSON.stringify(actual));}
  function throws(fn,message){let caught=false;try{fn();}catch(e){caught=e instanceof Error;}assert(caught,message||'Expected an Error');}
  function runProgram(component,fn,source,language='assembly',options={}){const components={[component]:fn},program=(language==='tiny'?T.compile:T.assemble)(source,{components}),m=T.create({components});T.load(m,program.bytes);if(options.prepare)options.prepare(m,program);T.run(m,{maxInstructions:options.maxInstructions||3000});assert(!m.fault,'Machine fault: '+m.fault);assert(m.halted,'Machine did not halt within the instruction budget');return m;}
  const arithmeticWitness='LDI r0, 255\nLDI r1, 1\nADD r0, r1\nSTORE r0, 600\nLDI r0, 128\nSUB r0, r1\nSTORE r0, 601\nLDI r0, 85\nLDI r1, 170\nXOR r0, r1\nSTORE r0, 602\nAND r0, r1\nSTORE r0, 603\nHALT';
  function arithmeticIntegration(component,fn){const m=runProgram(component,fn,arithmeticWitness);equal(Array.from(m.memory.slice(600,604)),[0,127,255,170],'CPU arithmetic memory witness');}
  const sumSource='let i = 1; let sum = 0; while (i < 6) { sum = sum + i; i = i + 1; } putc(sum + 48);';
  function sumIntegration(component,fn){const m=runProgram(component,fn,sumSource,'tiny');equal(m.memory[513],15,'sum 1 through 5');equal(m.console,'?','byte-to-character output');equal(m.sp,992,'balanced expression stack');}
  function casesFor(lab,fn){const component=lab.component,ctx=T.context(T.componentSet({[component]:fn})),cases=[];const add=(name,body)=>cases.push({name,body});
    if(component==='bitOps'){
      add('All truth tables and one-bit outputs',()=>{for(let a=0;a<2;a++)for(let b=0;b<2;b++)equal(ctx.bitOps(a,b),{and:a&b,or:a|b,xor:a^b,notA:a^1},'bits '+a+','+b);});
      add('Symmetry, self-XOR, and complement identities',()=>{for(let a=0;a<2;a++){equal(ctx.bitOps(a,a).xor,0);equal(ctx.bitOps(a,ctx.bitOps(a,0).notA).or,1);for(let b=0;b<2;b++)equal(ctx.bitOps(a,b).xor,ctx.bitOps(b,a).xor);}});
      add('Gates drive the complete arithmetic datapath',()=>arithmeticIntegration(component,fn));
    } else if(component==='fullAdder'){
      add('All eight full-adder rows',()=>{for(let a=0;a<2;a++)for(let b=0;b<2;b++)for(let c=0;c<2;c++)equal(ctx.fullAdder(a,b,c),{sum:(a+b+c)&1,carry:(a+b+c)>>>1},'adder '+[a,b,c]);});
      add('Carry chain crosses every stage',()=>{for(let width=1;width<=8;width++)equal(ctx.rippleAdder((1<<width)-1,0,1,width),{value:0,carry:1},'width '+width);});
      add('Full adder drives real CPU arithmetic',()=>arithmeticIntegration(component,fn));
    } else if(component==='rippleAdder'){
      add('Exhaustive widths one through five',()=>{for(let w=1;w<=5;w++)for(let a=0;a<1<<w;a++)for(let b=0;b<1<<w;b++)for(let c=0;c<2;c++)equal(ctx.rippleAdder(a,b,c,w),{value:(a+b+c)&((1<<w)-1),carry:(a+b+c)>>>w},'width/inputs '+[w,a,b,c]);});
      add('Carry at widths six through eight and a sample of byte sums',()=>{
        for(let width=6;width<=8;width++){
          const max=(1<<width)-1;
          equal(ctx.rippleAdder(max,1,0,width),{value:0,carry:1},'width '+width);
          equal(ctx.rippleAdder(max,0,1,width),{value:0,carry:1},'carry-in at width '+width);
          equal(ctx.rippleAdder(max,max,1,width),{value:max,carry:1},'maximum inputs at width '+width);
        }
        let seed=137;
        for(let i=0;i<600;i++){
          seed=(seed*109+89)&65535;
          const a=seed&255,b=seed>>>8,c=i&1;
          equal(ctx.rippleAdder(a,b,c,8),{value:(a+b+c)&255,carry:(a+b+c)>>>8},'byte inputs '+[a,b,c]);
        }
      });
      add('Carry propagation controls real compiled branches',()=>sumIntegration(component,fn));
    } else if(component==='alu'){
      add('ADD/SUB/CMP flags on signed and unsigned boundaries',()=>{const values=[0,1,2,63,127,128,129,254,255];for(const a of values)for(const b of values)for(const op of ['ADD','SUB','CMP']){const sub=op!=='ADD',total=sub?a-b:a+b,v=total&255;const expected={value:v,z:v===0?1:0,n:v>>>7,c:sub?(a>=b?1:0):(total>255?1:0),v:sub?(((a^b)&(a^v))>>>7)&1:((~(a^b)&(a^v))>>>7)&1};equal(ctx.alu(op,a,b),expected,op+' '+a+','+b);}});
      add('Logic, every shift count and rejection of unknown operations',()=>{
        const expected=T.context(T.reference);
        for(const a of [0,1,85,127,128,170,255]){
          for(const b of [0,85,170,255])for(const op of ['AND','OR','XOR'])equal(ctx.alu(op,a,b),expected.alu(op,a,b));
          for(let b=0;b<8;b++)for(const op of ['SHL','SHR'])equal(ctx.alu(op,a,b),expected.alu(op,a,b));
        }
        throws(()=>ctx.alu('UNKNOWN',0,0),'An unknown operation must throw an Error even when both operands are zero');
      });
      add('Unsigned loop, arithmetic, flags and output agree',()=>sumIntegration(component,fn));
    } else if(component==='ram'){
      add('Read/write boundaries and independent memory',()=>{const a=new Uint8Array(1024),b=new Uint8Array(1024);for(const address of [0,1,511,512,1007,1023])for(const value of [0,1,127,128,255]){equal(ctx.ram(a,address,true,value),value);equal(ctx.ram(a,address,false,0),value);equal(b[address],0);}const before=Array.from(a);ctx.ram(a,500,false,255);equal(Array.from(a),before,'Read must not mutate');});
      add('Rejected operations leave all bytes unchanged',()=>{
        const m=new Uint8Array(1024).fill(19);
        ctx.ram(m,500,true,255);
        equal(Array.from(m.slice(499,502)),[19,255,19]);
        const before=m.slice();
        function reject(address,write,value){
          throws(()=>ctx.ram(m,address,write,value),'Reject address '+address+' and value '+value);
          assert(m.every((byte,i)=>byte===before[i]),'RAM changed after rejecting address '+address+' and value '+value);
        }
        for(const address of [-1,1024,1.5,NaN]){reject(address,false,0);reject(address,true,1);}
        for(const value of [300,-1,256,2.1,NaN])reject(20,true,value);
      });
      add('Fetch, cache fill, stack, store and MMIO path',()=>{const m=runProgram(component,fn,'LDI r0, 65\nSTORE r0, 600\nCALL emit\nHALT\nemit:\nLOAD r0, 600\nOUT r0\nRET');equal(m.console,'A');equal(m.sp,992);equal(m.memory[600],65);});
    } else if(component==='decode'){
      add('Every instruction format in both an Array and a Uint8Array',()=>{
        for(const op of T.operations){
          const fmt=op.format,bytes=[op.code,0,0,0];
          if(fmt==='ri')bytes[2]=255;
          if(fmt==='ra'){bytes[2]=255;bytes[3]=3;}
          if(fmt==='rs')bytes[2]=7;
          if(fmt==='target'){bytes[2]=236;bytes[3]=3;}
          const expected=T.reference.decode(bytes);
          for(const input of [bytes.slice(),new Uint8Array(bytes)]){
            equal(ctx.decode(input),expected,'Decode '+op.name+' from '+input.constructor.name);
            equal(Array.from(input),bytes,'Decoding changed the instruction bytes');
          }
        }
      });
      add('Reject reserved fields, invalid pairs and target boundaries',()=>{const bad=[[255,0,0,0],[0,1,0,0],[1,4,0,0],[1,0,0,1],[2,0,4,0],[11,0,8,0],[13,0,2,0],[13,0,240,3],[13,1,0,0],[3,0,0,4],[23,0,1,0],[25,1,0,0],[26,3,0,0],[18,0,1,0],[0,0,0],[1,0,,0],[0,0,0,256]];for(const bytes of bad)throws(()=>ctx.decode(bytes),'Reject '+bytes);});
      add('Assembler and decoder agree in the running CPU',()=>sumIntegration(component,fn));
    } else if(component==='control'){
      add('Every opcode under all sixteen flag vectors',()=>{for(const operation of T.operations)for(let bits=0;bits<16;bits++){const flags={z:bits&1,n:(bits>>>1)&1,c:(bits>>>2)&1,v:(bits>>>3)&1},d={name:operation.name},before=JSON.stringify({flags,d});equal(ctx.control(d,flags),T.reference.control(d,flags),operation.name+' flags '+bits);equal(JSON.stringify({flags,d}),before,'Do not mutate flags or decode');}});
      add('Both loop branches execute correctly',()=>sumIntegration(component,fn));
      add('Nested calls push and return through control',()=>{const m=runProgram(component,fn,'LDI r0, 65\nCALL first\nHALT\nfirst:\nCALL second\nRET\nsecond:\nOUT r0\nRET');equal(m.console,'A');equal(m.sp,992);});
    } else if(component==='encode'){
      add('All operand formats, mixed case and case-sensitive labels',()=>{
        const sources=['HALT','LDI r3, 255','MOV r3, r2','LOAD r2, target','STORE r1, 1023','ADD r3, r1','SHL r2, 7','JNZ target','PUSH r3','POP r2','CALL target','RET','OUT r1','GET r3, r2','PUT r0, r2','ALLOC r2, r1','FREE r2','NOP','Add R3, r1','lDi R2, 5','jnz Target'];
        const expected=T.context(T.reference);
        for(const source of sources){
          const op=source.split(/\s+/,1)[0],args=source.slice(op.length).trim().split(',').map(x=>x.trim()).filter(Boolean);
          const symbols={target:768,Target:516};
          const bytes=expected.encode({op,args},symbols);
          equal(ctx.encode({op,args},symbols),bytes,source);
        }
      });
      add('Operand bounds, counts, missing labels and register pairs',()=>{for(const source of ['LDI r0, 256','LDI r0','HALT r0','LOAD r0, 1024','JMP 3','JMP missing','MOV r0, r4','GET r0, r1','ALLOC r1, r0','SHR r0, 8'])throws(()=>T.assemble(source,{components:{encode:fn}}),'Reject '+source);});
      add('Compiler feeds submitted encoder and CPU executes it',()=>sumIntegration(component,fn));
    } else if(component==='optimize'){
      const num=value=>({type:'number',value}),variable=name=>({type:'variable',name}),binary=(op,left,right)=>({type:'binary',op,left,right});
      add('Nested constant folding obeys byte arithmetic',()=>{for(const op of ['+','-','&','|','^'])for(const a of [0,1,127,128,255])for(const b of [0,1,127,128,255]){const tree=binary(op,num(a),binary('+',num(b),num(1))),before=JSON.stringify(tree);equal(ctx.optimize(tree),T.reference.optimize(tree));equal(JSON.stringify(tree),before,'Optimizer must be pure');}});
      add('Variable order and nonconstant tree structure preserved',()=>{const tree=binary('-',variable('x'),binary('+',num(255),num(2))),result=ctx.optimize(tree);equal(result,binary('-',variable('x'),num(1)));const tree2=binary('-',variable('x'),variable('y'));equal(ctx.optimize(tree2),tree2);});
      add('Optimized constants and variables drive the full compiler',()=>{const source='let i = 0; let s = 255 + 2; while (i < 4) { s = s + (3 - 1); i = i + 1; } putc(s + 48);';const m=runProgram(component,fn,source,'tiny');equal(m.memory[513],9);equal(m.console,'9');});
    } else if(component==='cache'){
      function env(){const memory=new Uint8Array(1024);for(let i=0;i<1024;i++)memory[i]=(i*13+7)&255;const calls=[],cache=T.cacheState(),backing=(address,write,value)=>{calls.push({address,write,value});if(write)memory[address]=value;return memory[address];};return {memory,calls,cache,backing};}
      add('Cold, spatial hit, conflict eviction and exact counters',()=>{const e=env();for(const address of [0,1,7,8,32,0])equal(ctx.cache(e.cache,address,false,0,e.backing),e.memory[address]);equal([e.cache.hits,e.cache.misses,e.cache.bypasses],[2,4,0]);equal(e.cache.lines[0].tag,0);equal(e.calls.length,32,'Four full-line fills');});
      add('Write allocate and write-through coherence',()=>{const e=env();equal(ctx.cache(e.cache,17,true,99,e.backing),99);equal(e.memory[17],99);equal(ctx.cache(e.cache,17,false,0,e.backing),99);equal([e.cache.hits,e.cache.misses],[1,1]);equal(e.calls.filter(c=>c.write).length,1);equal(e.calls.length,9);});
      add('Each device access calls the backing function once and returns its result',()=>{
        const cache=T.cacheState(),calls=[];
        const device=(address,write,value)=>{calls.push([address,write,value]);return write?0:2;};
        for(const value of [65,66]){
          equal(ctx.cache(cache,1023,true,value,device),0,'The device returned zero after the write');
          equal(calls.splice(0),[[1023,true,value]],'Console write');
        }
        equal(ctx.cache(cache,1022,false,0,device),2,'Console length');
        equal(calls.length,1);
        equal(calls[0].slice(0,2),[1022,false]);
        equal([cache.hits,cache.misses,cache.bypasses],[0,0,3]);
        assert(cache.lines.every(l=>!l.valid));
      });
      add('Complete machine observes coherent data and console',()=>{const m=runProgram(component,fn,'LDI r0, 65\nSTORE r0, 600\nLOAD r1, 600\nOUT r1\nLDI r0, 66\nSTORE r0, 600\nLOAD r1, 600\nOUT r1\nHALT');equal(m.console,'AB');equal(m.memory[600],66);});
    } else if(component==='translate'){
      add('Page boundaries, remapped frames and the dirty bit after a write',()=>{
        const s=T.translationState();
        s.pages[2].frame=5;
        for(const a of [0,63,64,127,128,129,191,192,1023])equal(ctx.translate(a,s,'read'),Math.floor(a/64)===2?320+a%64:a);
        assert(s.pages[2].accessed);
        assert(!s.pages[2].dirty);
        for(const mode of ['write','read','execute']){
          equal(ctx.translate(130,s,mode),322);
          equal(s.pages[2].dirty,true,'Dirty bit after '+mode);
        }
      });
      add('Permission, missing-page and bad-frame faults are atomic',()=>{for(const mode of ['read','write','execute']){const s=T.translationState();s.pages[1][mode]=false;const before=JSON.stringify(s);throws(()=>ctx.translate(65,s,mode));equal(JSON.stringify(s),before,'Denied access must not alter bits');}const missing=T.translationState();missing.pages[2].present=false;throws(()=>ctx.translate(128,missing,'read'));const bad=T.translationState();bad.pages[0].frame=16;throws(()=>ctx.translate(0,bad,'write'));assert(!bad.pages[0].dirty,'Bad frame must not dirty page');for(const a of [-1,1024,2.5])throws(()=>ctx.translate(a,T.translationState(),'read'));});
      add('CPU executes remapped code and stores remapped data',()=>{const m=runProgram(component,fn,'LDI r0, 65\nSTORE r0, 600\nLOAD r1, 600\nOUT r1\nHALT','assembly',{prepare(m,p){m.memory.set(p.bytes,64);m.memory.fill(0,0,p.bytes.length);m.translation.pages[0].frame=1;m.translation.pages[9].frame=10;}});equal(m.console,'A');equal(m.memory[664],65);equal(m.memory[600],0);});
    } else if(component==='allocator'){
      function heap(){return {start:640,end:768,blocks:[{address:640,size:128,free:true}]};}
      function partition(h){let next=h.start;for(const b of h.blocks){equal(b.address,next,'Contiguous block');assert(b.size>0&&b.size%2===0,'Even nonempty block');next+=b.size;}equal(next,h.end,'Heap fully covered');for(let i=1;i<h.blocks.length;i++)assert(!(h.blocks[i-1].free&&h.blocks[i].free),'Adjacent free blocks must coalesce');}
      add('Rounding, first fit, exact fit and exhaustion',()=>{const h=heap();equal(ctx.allocator(h,'alloc',1),640);equal(ctx.allocator(h,'alloc',3),642);equal(ctx.allocator(h,'alloc',122),646);partition(h);const before=JSON.stringify(h);equal(ctx.allocator(h,'alloc',2),null);equal(JSON.stringify(h),before);});
      add('Reuse and coalescing in both directions',()=>{const h=heap(),a=ctx.allocator(h,'alloc',8),b=ctx.allocator(h,'alloc',8),c=ctx.allocator(h,'alloc',8);ctx.allocator(h,'free',b);equal(ctx.allocator(h,'alloc',4),b);ctx.allocator(h,'free',b);ctx.allocator(h,'free',a);ctx.allocator(h,'free',c);equal(h.blocks,[{address:640,size:128,free:true}]);partition(h);});
      add('Invalid sizes, interior pointers and double free',()=>{const h=heap();for(const v of [0,-1,129,1.5,NaN])throws(()=>ctx.allocator(h,'alloc',v));const a=ctx.allocator(h,'alloc',8);throws(()=>ctx.allocator(h,'free',a+1));ctx.allocator(h,'free',a);throws(()=>ctx.allocator(h,'free',a));throws(()=>ctx.allocator(h,'resize',4));partition(h);});
      add('ALLOC/PUT/GET/FREE execute through the real memory path',()=>{const m=runProgram(component,fn,T.samples.find(x=>x.id==='heap').source);equal(m.console,'A');equal(m.memory[640],65);equal(m.heap.blocks,[{address:640,size:128,free:true}]);});
    }
    return cases;
  }
  function definition(id){const lab=definitions.find(l=>l.id===id);if(!lab)throw Error('Unknown lab '+id);return lab;}
  function runTests(id,fn){const lab=definition(id);if(typeof fn!=='function')throw Error('Submission must evaluate to a function');const diagnostics=casesFor(lab,fn).map(test=>{try{test.body();return {name:test.name,passed:true,message:'Passed'};}catch(e){return {name:test.name,passed:false,message:String(e.message||e).slice(0,1200)};}});return {labId:id,passed:diagnostics.filter(x=>x.passed).length,total:diagnostics.length,diagnostics};}
  function checkSubmissionSize(bytes){
    if(bytes>128*1024)throw Error('Project files must be 128 KiB or smaller. Shorten the source or reflection.');
  }
  function checkSubmissionText(text){
    if(typeof text!=='string')throw Error('Submission file must be JSON text');
    checkSubmissionSize(text.length);
    let bytes=0;
    for(const ch of text){
      const cp=ch.codePointAt(0);
      bytes+=cp<0x80?1:cp<0x800?2:cp<0x10000?3:4;
    }
    checkSubmissionSize(bytes);
  }
  function submissionFields(labId,source,reflection=''){
    definition(labId);
    if(typeof source!=='string'||source.length>50000||!source.trim())throw Error('Source must be nonempty text of at most 50,000 characters.');
    if(typeof reflection!=='string'||reflection.length>12000)throw Error('Reflection must be text of at most 12,000 characters.');
    return {format:'harbor8-submission',version:1,labId,source,reflection};
  }
  function prepareDownload(labId,source,reflection){
    const submission=submissionFields(labId,source,reflection);
    const text=JSON.stringify(submission,null,2);
    checkSubmissionText(text);
    return {submission,text};
  }
  function makeSubmission(labId,source,reflection){return prepareDownload(labId,source,reflection).submission;}
  function parseSubmission(text){
    checkSubmissionText(text);
    let object;try{object=JSON.parse(text);}catch(e){throw Error('Submission file is not valid JSON');}
    if(!object||Array.isArray(object)||object.format!=='harbor8-submission'||object.version!==1)throw Error('Unsupported submission format/version');
    const allowed=['format','version','labId','source','reflection'];
    if(Object.keys(object).some(k=>!allowed.includes(k)))throw Error('Unexpected submission fields; scores and executable metadata are not accepted');
    return submissionFields(object.labId,object.source,object.reflection);
  }
  return {definitions,definition,runTests,makeSubmission,prepareDownload,checkSubmissionSize,parseSubmission,validateSubmission:parseSubmission};
});
