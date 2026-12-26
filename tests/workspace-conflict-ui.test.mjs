import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {parseHTML} from 'linkedom';
import math from '../src/math-runtime.js';
import {WORK_KEY} from '../dist/workspace-state.js';
import {parseBackup,serializeBackup} from '../dist/workspace-backup.js';
const fixture=()=>({rows:[{value:'x + 1',title:'직접 입력',condition:'x > 0',bindings:{t:'x+1'},note:'본식 설명'},{value:'x + 2',title:'직접 입력'}],active:1,activeAuxId:'aux-1',auxSequence:1,auxiliary:[{id:'aux-1',name:'보조 1',sourceIndex:0,sourceValue:'x + 1',rows:[{value:'y + 8',title:'직접 입력',note:'보조 설명'}],active:0}]});
let sequence=0;
async function setup(book=fixture(),linked=false){
 const {window,document}=parseHTML(fs.readFileSync(new URL('../dist/index.html',import.meta.url),'utf8'));
 window.location={search:linked?'?practice=log-2':''};window.math=math;window.innerWidth=320;window.innerHeight=640;window.matchMedia=()=>({matches:true});
 window.HTMLElement.prototype.scrollIntoView=()=>{};window.HTMLElement.prototype.getBoundingClientRect=()=>({height:320});window.HTMLInputElement.prototype.setSelectionRange=function(a,b){this.selectionStart=a;this.selectionEnd=b;};
 let raw=JSON.stringify(book),writes=0,blocked=false;
 const storage={getItem:k=>k===WORK_KEY?raw:null,setItem(k,v){if(blocked)throw Error('quota');if(k===WORK_KEY){writes++;raw=v;}}};
 Object.assign(globalThis,{window,document,localStorage:storage,requestAnimationFrame:f=>f()});
 const {startWorkspace}=await import(`../dist/workspace-app.js?conflict-ui=${sequence++}`);startWorkspace();
 const $=s=>{const e=document.querySelector(s);assert(e,'Missing '+s);return e;},click=s=>$(s).click();
 const signal=kind=>{const e=new window.Event(kind);if(kind==='storage')e.key=WORK_KEY;else e.persisted=true;window.dispatchEvent(e);};
 const type=async(s,v)=>{$(s).value=v;$(s).dispatchEvent(new window.Event('input',{bubbles:true}));await new Promise(r=>setTimeout(r,140));};
 return {window,document,$,click,type,signal,startWorkspace,data:()=>JSON.parse(raw),raw:()=>raw,writes:()=>writes,block:v=>{blocked=v;},external:v=>{raw=typeof v==='string'||v===null?v:JSON.stringify(v);}};
}
function nextBook(book){const next=structuredClone(book);next.rows.push({value:'x + 99',title:'직접 입력',startNew:true,note:'새 화면의 기록'});next.active=next.rows.length-1;next.activeAuxId=null;return next;}

for(const signal of ['pageshow','storage','missed event'])test(`a stale ${signal} page keeps its free draft and cannot overwrite or undo newer work`,async()=>{
 const h=await setup();h.click('[data-note-edit="0"]');h.$('[data-note-draft]').value='직전 저장';h.click('[data-note-save]');
 h.click('[data-free-input]');await h.type('[data-work-expression]','(x+7)^2');h.click('[data-draft-context]');await h.type('[data-board-condition]','x ≥ 0');h.click('[data-board-save]');h.click('[data-work-keyboard]');
 const field=h.$('[data-work-expression]');field.setSelectionRange(1,4);const latest=nextBook(h.data());h.external(latest);const writes=h.writes();if(signal!=='missed event')h.signal(signal);
 for(let i=0;i<3;i++){h.click('[data-input-save]');h.click('[data-history-undo]');assert.deepEqual(h.data(),latest);assert.equal(h.writes(),writes);assert.equal(h.$('[data-work-expression]'),field);assert.equal(field.value,'(x+7)^2');assert.equal(field.selectionStart,1);assert.equal(field.selectionEnd,4);}
 assert.match(h.$('[data-storage-status]').textContent,/덮어쓰기를 멈췄/);assert(h.$('[data-task-storage-conflict]'));assert.equal(h.$('[data-sheet="aux-1"]').getAttribute('aria-selected'),'true');
 h.startWorkspace();assert.equal(h.$('[data-work-expression]'),field);assert.equal(h.writes(),writes);
 h.click('[data-task-storage-conflict] [data-storage-load]');assert.deepEqual(h.data(),latest);assert.equal(h.writes(),writes);
 assert.equal(h.$('[data-work-expression]').value,'(x+7)^2');assert.equal(h.$('[data-work-expression]').selectionStart,1);assert.equal(h.$('[data-work-expression]').selectionEnd,4);assert.equal(h.$('[data-work-keyboard]').getAttribute('aria-pressed'),'true');assert(h.$('[data-history-undo]').disabled);
 h.click('[data-input-save]');const saved=h.data();assert.equal(saved.rows.length,latest.rows.length+1);assert.deepEqual(saved.rows.slice(0,-1),latest.rows);assert.deepEqual(saved.auxiliary,latest.auxiliary);assert.equal(saved.rows.at(-1).condition,'x ≥ 0');
 h.click('[data-history-undo]');assert.deepEqual(h.data(),latest);
});

test('stale note and inline condition edits stay visible and do not change latest records',async()=>{
 const h=await setup();h.click('[data-note-edit="0"]');h.$('[data-note-draft]').value='미저장 설명';const latest=nextBook(h.data());h.external(latest);h.signal('storage');const writes=h.writes();
 h.click('[data-note-save]');h.click('[data-storage-load]');assert.equal(h.$('[data-note-draft]').value,'미저장 설명');assert.match(h.$('.work-task-error').textContent,/복사해 보관/);assert.deepEqual(h.data(),latest);assert.equal(h.writes(),writes);
 h.click('[data-task-close]');const condition=h.$('[data-work-condition]');condition.value='y > 3';condition.dispatchEvent(new h.window.Event('change',{bubbles:true}));h.click('[data-storage-load]');assert.equal(condition.value,'y > 3');assert.deepEqual(h.data(),latest);
 condition.value='';h.click('[data-storage-load]');assert.deepEqual(h.data(),latest);assert.equal(h.writes(),writes);assert.equal(h.document.querySelector('[data-task-storage-conflict]'),null);
});

test('backup restore cannot replace changes made while its confirmation is open',async()=>{
 const h=await setup(),backup=serializeBackup(h.data());h.click('[data-backup-open]');Object.defineProperty(h.$('[data-backup-file]'),'files',{value:[{size:backup.length,text:async()=>backup}]});h.$('[data-backup-file]').dispatchEvent(new h.window.Event('change',{bubbles:true}));await new Promise(r=>setImmediate(r));
 const latest=nextBook(h.data());h.external(latest);h.signal('pageshow');h.click('[data-backup-restore]');assert.deepEqual(h.data(),latest);assert(h.$('[data-backup-restore]'));h.click('[data-task-close]');h.click('[data-storage-load]');assert.deepEqual(h.data(),latest);assert(h.$('[data-history-undo]').disabled);
});

test('newer full notebooks, malformed storage and removed storage never clear the retained draft',async()=>{
 const h=await setup();h.click('[data-free-input]');await h.type('[data-work-expression]','x+7');const latest=nextBook(h.data());latest.rows=Array.from({length:300},(_,i)=>({value:`x + ${i}`,title:'직접 입력'}));latest.active=299;h.external(latest);h.signal('storage');
 h.click('[data-storage-load]');h.click('[data-input-save]');assert.match(h.$('.work-task-error').textContent,/300줄/);assert.equal(h.$('[data-work-expression]').value,'x+7');assert.deepEqual(h.data(),latest);
 for(const raw of ['not json',null]){h.external(raw);h.signal('storage');h.click('[data-storage-load]');h.click('[data-input-save]');assert.equal(h.raw(),raw);assert.equal(h.$('[data-work-expression]').value,'x+7');}
});

test('a local save failure requires a backup before adopting another page and keeps the free draft',async()=>{
 const h=await setup(),before=h.data();h.block(true);h.$('[data-work-condition]').value='y > 77';h.$('[data-work-condition]').dispatchEvent(new h.window.Event('change',{bubbles:true}));assert.deepEqual(h.data(),before);
 h.click('[data-free-input]');await h.type('[data-work-expression]','x+88');const latest=nextBook(before);h.block(false);h.external(latest);h.signal('storage');h.click('[data-storage-load]');assert.match(h.$('#toast').textContent,/백업을 먼저/);assert.equal(h.$('[data-work-expression]').value,'x+88');
 const original=URL.createObjectURL;let blob;URL.createObjectURL=value=>{blob=value;return 'blob:test';};
 try{h.click('[data-backup-download]');}finally{URL.createObjectURL=original;}
 const backedUp=parseBackup(await blob.text());assert.equal(backedUp.auxiliary[0].rows[0].condition,'y > 77');
 h.click('[data-storage-load]');assert.deepEqual(h.data(),latest);assert.equal(h.$('[data-work-expression]').value,'x+88');h.click('[data-input-save]');assert.equal(h.data().rows.length,latest.rows.length+1);assert.deepEqual(h.data().rows.slice(0,-1),latest.rows);
});

test('dismissing a linked practice while storage conflicts keeps the draft and conflict notice',async()=>{
 const h=await setup(fixture(),true);h.click('[data-free-input]');await h.type('[data-work-expression]','x+7');const field=h.$('[data-work-expression]'),latest=nextBook(h.data());h.external(latest);h.signal('storage');const writes=h.writes();
 h.click('[data-linked-dismiss]');assert.equal(h.document.querySelector('[data-linked-practice]'),null);assert.equal(h.$('[data-work-expression]'),field);assert.equal(field.value,'x+7');assert(h.$('[data-task-storage-conflict]'));assert.deepEqual(h.data(),latest);assert.equal(h.writes(),writes);
 h.click('[data-storage-load]');h.click('[data-input-save]');assert.equal(h.data().rows.length,latest.rows.length+1);assert.deepEqual(h.data().rows.slice(0,-1),latest.rows);
});

test('failed backup replacement preserves the selected file, notebook, and full undo stack before retry',async()=>{
 const h=await setup();
 // Fill the undo capacity with independent edits to the active auxiliary.
 for(let i=0;i<30;i++){h.click('[data-note-edit="0"]');h.$('[data-note-draft]').value='note '+i;h.click('[data-note-save]');}
 const old=h.data(),raw=h.raw(),backup=serializeBackup(nextBook(old));
 h.click('[data-backup-open]');const file=h.$('[data-backup-file]');Object.defineProperty(file,'files',{value:[{name:'backup.json',size:backup.length,text:async()=>backup}]});file.dispatchEvent(new h.window.Event('change',{bubbles:true}));await new Promise(r=>setImmediate(r));
 h.block(true);h.click('[data-backup-restore]');
 assert.equal(h.raw(),raw);assert.equal(h.$('[data-backup-file]'),file);assert.match(h.$('.work-task-error').textContent,/복원하지 않았습니다/);assert.equal(h.$('[data-sheet="aux-1"]').getAttribute('aria-selected'),'true');assert(!h.document.querySelector('[data-backup-undo]'));assert(!h.$('[data-storage-status]').classList.contains('is-error'));
 h.block(false);h.click('[data-backup-restore]');assert.deepEqual(h.data(),nextBook(old));h.click('[data-backup-undo]');assert.deepEqual(h.data(),old);
 // Successful restore consumes one undo slot; the failed one must not consume another.
 let available=0;while(!h.$('[data-history-undo]').disabled){h.click('[data-history-undo]');available++;}assert.equal(available,29);
});

test('undo write failure keeps current notebook, draft and history entry available for retry in both entry points',async()=>{
 for(const backupRoute of [false,true]){
  const h=await setup(),old=h.data();
  if(backupRoute){
   const backup=serializeBackup(nextBook(old));h.click('[data-backup-open]');Object.defineProperty(h.$('[data-backup-file]'),'files',{value:[{name:'backup.json',size:backup.length,text:async()=>backup}]});h.$('[data-backup-file]').dispatchEvent(new h.window.Event('change',{bubbles:true}));await new Promise(r=>setImmediate(r));h.click('[data-backup-restore]');
  }else{h.click('[data-note-edit="0"]');h.$('[data-note-draft]').value='updated';h.click('[data-note-save]');h.click('[data-free-input]');await h.type('[data-work-expression]','x+7');h.$('[data-work-expression]').setSelectionRange(1,3);}
  const raw=h.raw(),action=backupRoute?'[data-backup-undo]':'[data-history-undo]',button=h.$(action),field=backupRoute?null:h.$('[data-work-expression]'),writes=h.writes();
  h.block(true);h.click(action);assert.equal(h.raw(),raw);assert.equal(h.writes(),writes);assert.equal(h.$(action),button);assert(!button.disabled);assert.match(h.$('.work-task-error').textContent,/실행 취소하지 않았습니다/);
  if(field){assert.equal(h.$('[data-work-expression]'),field);assert.equal(field.value,'x+7');assert.equal(field.selectionStart,1);assert.equal(field.selectionEnd,3);}
  h.block(false);h.click(action);assert.deepEqual(h.data(),old);assert(h.$('[data-history-undo]').disabled);
  if(field)assert.equal(h.$('[data-work-expression]').value,'x+7');
 }
});

test('failed append retains prepared input, references, and full undo capacity until one successful retry',async()=>{
 const b=fixture();b.activeAuxId=null;b.active=0;b.auxiliary[0].sourceIndex=1;b.auxiliary[0].sourceValue=b.rows[1].value;
 const h=await setup(b);
 for(let i=0;i<30;i++){h.click('[data-note-edit="0"]');h.$('[data-note-draft]').value='note '+i;h.click('[data-note-save]');}
 h.click('[data-direct-open-input]');await h.type('[data-work-expression]','x+77');h.click('[data-draft-context]');await h.type('[data-board-condition]','x ≥ 0');h.click('[data-board-save]');
 const field=h.$('[data-work-expression]');field.setSelectionRange(1,3);const raw=h.raw(),before=h.data(),writes=h.writes();
 h.block(true);h.click('[data-input-save]');
 assert.equal(h.raw(),raw);assert.equal(h.writes(),writes);assert.equal(h.$('[data-work-expression]'),field);assert.equal(field.value,'x+77');assert.equal(field.selectionStart,1);assert.equal(field.selectionEnd,3);
 assert.match(h.$('.work-task-error').textContent,/풀이 줄을 추가하지 않았습니다/);
 h.block(false);h.click('[data-input-save]');const saved=h.data();assert.equal(h.writes(),writes+1);assert.equal(saved.rows.length,before.rows.length+1);assert.equal(saved.rows[1].condition,'x ≥ 0');assert.equal(saved.auxiliary[0].sourceIndex,2);
 h.click('[data-history-undo]');assert.deepEqual(h.data(),before);
 let available=0;while(!h.$('[data-history-undo]').disabled){h.click('[data-history-undo]');available++;}assert.equal(available,29);
});

test('failed append from a linked practice on an auxiliary leaves the same prompt and sheet available',async()=>{
 const h=await setup(fixture(),true),raw=h.raw(),writes=h.writes(),prompt=h.$('[data-linked-practice] [data-practice-start]');
 h.block(true);h.click('[data-linked-practice] [data-practice-start]');assert.equal(h.raw(),raw);assert.equal(h.writes(),writes);assert.equal(h.$('[data-linked-practice] [data-practice-start]'),prompt);assert.equal(h.$('[data-sheet="aux-1"]').getAttribute('aria-selected'),'true');assert(h.$('[data-history-undo]').disabled);assert.match(h.$('#toast').textContent,/풀이 줄을 추가하지 않았습니다/);
 h.block(false);h.click('[data-linked-practice] [data-practice-start]');assert.equal(h.writes(),writes+1);assert.equal(h.data().activeAuxId,null);assert.equal(h.data().rows[1].practiceId,'log-2');assert.equal(h.document.querySelector('[data-linked-practice]'),null);
 h.click('[data-history-undo]');assert.equal(h.raw(),raw);
});

test('failed append applying an auxiliary preserves the original selected sheet and preview',async()=>{
 const b=fixture();b.rows[0].value='x+1=3';b.rows[0].condition='';b.rows[0].bindings={};b.auxiliary[0].sourceValue=b.rows[0].value;b.auxiliary[0].rows[0].value='x=2';
 const h=await setup(b),raw=h.raw();
 h.click('[data-aux-apply]');const button=h.$('[data-aux-confirm]');assert(!button.disabled);
 h.block(true);h.click('[data-aux-confirm]');assert.equal(h.raw(),raw);assert.equal(h.$('[data-aux-confirm]'),button);assert.equal(h.$('[data-sheet="aux-1"]').getAttribute('aria-selected'),'true');assert.match(h.$('.work-task-error').textContent,/풀이 줄을 추가하지 않았습니다/);assert(h.$('[data-history-undo]').disabled);
 h.block(false);h.click('[data-aux-confirm]');assert.equal(h.data().rows.length,3);assert.equal(h.data().activeAuxId,null);h.click('[data-history-undo]');assert.equal(h.raw(),raw);
});


test('failed independent start keeps draft, old auxiliary and full undo capacity until one successful retry',async()=>{
 const h=await setup();for(let i=0;i<30;i++){h.click('[data-note-edit="0"]');h.$('[data-note-draft]').value='note '+i;h.click('[data-note-save]');}
 h.click('[data-free-input]');await h.type('[data-work-expression]','x+77');h.click('[data-draft-context]');await h.type('[data-board-condition]','x ≥ 0');h.click('[data-board-save]');
 const field=h.$('[data-work-expression]');field.setSelectionRange(1,3);const raw=h.raw(),before=h.data(),writes=h.writes();
 h.block(true);h.click('[data-input-save]');assert.equal(h.raw(),raw);assert.equal(h.writes(),writes);assert.equal(h.$('[data-work-expression]'),field);assert.equal(field.value,'x+77');assert.equal(field.selectionStart,1);assert.equal(field.selectionEnd,3);assert.equal(h.$('[data-sheet="aux-1"]').getAttribute('aria-selected'),'true');assert.match(h.$('.work-task-error').textContent,/새 풀이를 시작하지 않았습니다/);
 h.block(false);h.click('[data-input-save]');const saved=h.data();assert.equal(h.writes(),writes+1);assert.equal(saved.rows.length,before.rows.length+1);assert.deepEqual(saved.rows.slice(0,-1),before.rows);assert.deepEqual(saved.auxiliary,before.auxiliary);assert.equal(saved.auxSequence,before.auxSequence);assert.equal(saved.activeAuxId,null);assert.equal(saved.rows.at(-1).condition,'x ≥ 0');assert.equal(saved.rows.at(-1).parent,undefined);
 h.click('[data-history-undo]');assert.deepEqual(h.data(),before);let available=0;while(!h.$('[data-history-undo]').disabled){h.click('[data-history-undo]');available++;}assert.equal(available,29);
});

test('failed manual auxiliary start preserves sequence, source, draft and full undo capacity',async()=>{
 for(const from of ['main','aux-1']){
 const b=fixture();b.activeAuxId=from==='main'?null:from;b.rows[0].value='log(x-1,2)=3';b.auxiliary[0].sourceValue=b.rows[0].value;
 const h=await setup(b);for(let i=0;i<30;i++){h.click('[data-note-edit="0"]');h.$('[data-note-draft]').value='note '+i;h.click('[data-note-save]');}
 h.click('[data-new-aux]');await h.type('[data-work-expression]','x-1=2^3');h.click('[data-draft-context]');await h.type('[data-board-condition]','x > 1');h.click('[data-board-save]');
 const field=h.$('[data-work-expression]');field.setSelectionRange(1,3);const raw=h.raw(),before=h.data(),writes=h.writes();
 h.block(true);h.click('[data-input-save]');assert.equal(h.raw(),raw);assert.equal(h.writes(),writes);assert.equal(h.$('[data-work-expression]'),field);assert.equal(field.value,'x-1=2^3');assert.equal(field.selectionStart,1);assert.equal(field.selectionEnd,3);assert.equal(h.$('[data-sheet="'+from+'"]').getAttribute('aria-selected'),'true');assert.match(h.$('.work-task-error').textContent,/보조 식을 시작하지 않았습니다/);
 h.block(false);h.click('[data-input-save]');const saved=h.data();assert.equal(h.writes(),writes+1);assert.deepEqual(saved.rows,before.rows);assert.deepEqual(saved.auxiliary.slice(0,-1),before.auxiliary);assert.equal(saved.auxSequence,2);assert.equal(saved.activeAuxId,'aux-2');assert.equal(saved.auxiliary.length,2);assert.equal(saved.auxiliary[1].sourceIndex,from==='main'?before.active:0);assert.equal(saved.auxiliary[1].rows[0].condition,'x > 1');
 h.click('[data-history-undo]');assert.deepEqual(h.data(),before);let available=0;while(!h.$('[data-history-undo]').disabled){h.click('[data-history-undo]');available++;}assert.equal(available,29);
 }
});

test('advanced calculation failure preserves inputs and full undo capacity until one exact retry',async()=>{
 for(const from of ['main','aux-1']){
 const b=fixture();b.activeAuxId=from==='main'?null:from;
 const h=await setup(b);for(let i=0;i<30;i++){h.click('[data-note-edit="0"]');h.$('[data-note-draft]').value='note '+i;h.click('[data-note-save]');}
 h.click('[data-new-aux]');h.click('[data-input-type="matrix"]');
 const select=h.$('[data-adv-option="mode"]');for(const o of select.querySelectorAll('option')){if(o.value==='inverse')o.setAttribute('selected','');else o.removeAttribute('selected');}select.dispatchEvent(new h.window.Event('change',{bubbles:true}));
 for(const [k,v] of Object.entries({'a.0.0':'1','a.0.1':'2','a.1.0':'3','a.1.1':'4'}))await h.type('[data-adv-input="'+k+'"]',v);
 const field=h.$('[data-adv-input="a.0.0"]');field.setSelectionRange(0,1);const raw=h.raw(),before=h.data(),writes=h.writes();
 h.block(true);h.click('[data-adv-calculate]');assert.equal(h.raw(),raw);assert.equal(h.writes(),writes);assert.equal(h.$('[data-adv-input="a.0.0"]'),field);assert.equal(field.value,'1');assert.equal(field.selectionStart,0);assert.equal(field.selectionEnd,1);assert.equal(h.$('[data-sheet="'+from+'"]').getAttribute('aria-selected'),'true');assert.match(h.$('.work-task-error').textContent,/계산 과정을 기록하지 않았습니다/);
 h.block(false);h.click('[data-adv-calculate]');const saved=h.data();assert.equal(h.writes(),writes+1);assert.deepEqual(saved.rows,before.rows);assert.deepEqual(saved.auxiliary.slice(0,-1),before.auxiliary);assert.equal(saved.auxSequence,2);assert.equal(saved.activeAuxId,'aux-2');assert.deepEqual(saved.auxiliary[1].rows.at(-1).matrix,[['-2','1'],['3/2','-1/2']]);assert.equal(saved.auxiliary[1].sourceIndex,from==='main'?before.active:0);
 h.click('[data-history-undo]');assert.deepEqual(h.data(),before);let available=0;while(!h.$('[data-history-undo]').disabled){h.click('[data-history-undo]');available++;}assert.equal(available,29);
 }
});

test('failed note save retains full undo history and editable draft until successful retry',async()=>{
 for(const from of ['main','aux-1'])for(const retry of [false,true]){
  const book=fixture();book.activeAuxId=from==='main'?null:from;book.active=0;
  const h=await setup(book);
  for(let i=0;i<30;i++){h.click('[data-note-edit="0"]');h.$('[data-note-draft]').value='note '+i;h.click('[data-note-save]');}
  h.click('[data-note-edit="0"]');const field=h.$('[data-note-draft]');field.value='pending note';const before=h.raw(),writes=h.writes();
  h.block(true);h.click('[data-note-save]');assert.equal(h.raw(),before);assert.equal(h.writes(),writes);assert.equal(h.$('[data-note-draft]'),field);assert.equal(field.value,'pending note');assert.match(h.$('.work-task-error').textContent,/같은 버튼으로 다시 시도/);
  h.block(false);if(!retry){h.click('[data-task-close]');let count=0;while(!h.$('[data-history-undo]').disabled){h.click('[data-history-undo]');count++;}assert.equal(count,30);const original=h.data();assert.equal((from==='main'?original:original.auxiliary[0]).rows[0].note,from==='main'?'본식 설명':'보조 설명');continue;}h.click('[data-note-save]');assert.equal(h.writes(),writes+1);const saved=h.data();assert.equal((from==='main'?saved:saved.auxiliary[0]).rows[0].note,'pending note');
  h.click('[data-history-undo]');assert.equal(h.raw(),before);let available=0;while(!h.$('[data-history-undo]').disabled){h.click('[data-history-undo]');available++;}assert.equal(available,29);
  const restored=h.data();assert.equal((from==='main'?restored:restored.auxiliary[0]).rows[0].note,'note 0');
 }
});
