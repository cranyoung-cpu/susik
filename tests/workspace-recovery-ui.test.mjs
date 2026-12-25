import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {parseHTML} from 'linkedom';import runtime from '../src/math-runtime.js';import {serializeBackup} from '../dist/workspace-backup.js';
test('blocked storage stays visible, retries recover, imports preview before replacement and undo restores previous notebook',async()=>{
 const {window,document}=parseHTML(fs.readFileSync(new URL('../dist/index.html',import.meta.url),'utf8'));
 window.HTMLElement.prototype.getBoundingClientRect=()=>({height:320});window.HTMLElement.prototype.scrollIntoView=()=>{};window.HTMLInputElement.prototype.setSelectionRange=()=>{};
 let blocked=true;const entries=new Map();window.math=runtime;window.innerHeight=800;window.innerWidth=360;
 Object.assign(globalThis,{window,document,requestAnimationFrame:f=>f(),localStorage:{getItem:k=>{if(blocked)throw Error('blocked');return entries.get(k);},setItem:(k,v)=>{if(blocked)throw Error('quota');entries.set(k,v);}}});
 (await import('../dist/workspace-app.js')).startWorkspace();
 const $=s=>document.querySelector(s),click=s=>$(s).click(),saved=()=>JSON.parse(entries.get('susik-lab.workspace.v1'));
 assert.match($('[data-storage-status]').textContent,/저장하지 못/);assert($('.work-guide'));assert($('[data-backup-download]'));
 blocked=false;click('[data-save-retry]');assert(!$('.work-storage.is-error'));assert(saved());
 click('[data-direct-open-input]');$('[data-work-expression]').value='x+7';click('[data-input-save]');assert.match($('.work-manual-status').textContent,/동치 미확인/);
 const before=saved();assert.doesNotThrow(()=>serializeBackup(before));
 const file=async text=>{const el=$('[data-backup-file]');Object.defineProperty(el,'files',{value:[{size:text.length,text:async()=>text}],configurable:true});el.dispatchEvent(new window.Event('change',{bubbles:true}));await new Promise(r=>setImmediate(r));};
 click('[data-backup-open]');await file('{broken');assert(!$('[data-backup-restore]'));assert.deepEqual(saved(),before);
 await file(serializeBackup({rows:[{value:'x+3',title:'직접 입력'}],active:0}));assert($('[data-backup-restore]'));assert.deepEqual(saved(),before,'preview must not alter the notebook');
 click('[data-backup-restore]');assert.equal(saved().rows[0].value,'x+3');click('[data-backup-undo]');assert.deepEqual(saved(),before);
 // A second selection supersedes both success and error results from earlier reads.
 const select=files=>{const el=$('[data-backup-file]');Object.defineProperty(el,'files',{value:files,configurable:true});el.dispatchEvent(new window.Event('change',{bubbles:true}));};
 const tick=()=>new Promise(r=>setImmediate(r));
 const payload=value=>serializeBackup({rows:[{value,title:'직접 입력'}],active:0});
 const deferred=name=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return {file:{name,size:300,text:()=>promise},resolve,reject};};
 const valid=(name,value)=>({name,size:300,text:async()=>payload(value)});
 click('[data-backup-open]');
 const old=deferred('old.json'),latest=valid('<second>.json','y=22');select([old.file]);assert(!$('[data-backup-restore]'));assert.match($('[data-backup-status]').textContent,/불러오는 중/);
 select([latest]);await tick();assert($('[data-backup-restore]'));assert.equal($('[data-backup-status]').textContent,'검토할 파일: <second>.json');assert.equal($('[data-backup-status]').children.length,0);
 old.resolve(payload('x=11'));await tick();assert.equal($('[data-backup-status]').textContent,'검토할 파일: <second>.json');assert.deepEqual(saved(),before);
 click('[data-backup-restore]');assert.equal(saved().rows[0].value,'y=22');click('[data-backup-undo]');assert.deepEqual(saved(),before);
 click('[data-backup-open]');const failure=deferred('failure.json');select([failure.file]);select([latest]);await tick();failure.reject(Error('old failure'));await tick();assert($('[data-backup-restore]'));assert.equal($('.work-task-error').textContent,'');
 const stale=deferred('stale.json');select([stale.file]);select([{name:'bad.json',size:1,text:async()=>'{'}]);await tick();assert(!$('[data-backup-restore]'));assert.match($('[data-backup-status]').textContent,/bad.json/);
 stale.resolve(payload('x=11'));await tick();assert(!$('[data-backup-restore]'));assert.match($('[data-backup-status]').textContent,/bad.json/);
 const cleared=deferred('clear.json');select([cleared.file]);select([]);cleared.resolve(payload('x=11'));await tick();assert(!$('[data-backup-restore]'));assert.equal($('[data-backup-status]').textContent,'백업 파일을 선택하세요.');
 const closed=deferred('close.json');select([closed.file]);click('[data-task-close]');closed.resolve(payload('x=11'));await tick();assert(!$('[data-backup-restore]'));assert.deepEqual(saved(),before);
 blocked=true;click('[data-work-row="0"]');assert($('.work-storage.is-error'));click('[data-direct-open-input]');assert($('.work-storage.is-error'),'warning remains visible while editing');
});

