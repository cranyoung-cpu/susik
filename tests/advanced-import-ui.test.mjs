import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {parseHTML} from 'linkedom';import math from '../src/math-runtime.js';
test('advanced paste protects meaningful destination values without disrupting the draft',async()=>{
 const {window,document}=parseHTML(fs.readFileSync(new URL('../dist/index.html',import.meta.url),'utf8'));
 const select=Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype,'value');Object.defineProperty(window.HTMLSelectElement.prototype,'value',{get:select.get,set(v){for(const o of this.querySelectorAll('option'))o.removeAttribute('selected');this.querySelectorAll('option').forEach(o=>{if(o.value===String(v))o.setAttribute('selected','');});}});
 window.HTMLInputElement.prototype.setSelectionRange=function(a,b){this.selectionStart=a;this.selectionEnd=b;};window.HTMLElement.prototype.scrollIntoView=()=>{};window.HTMLElement.prototype.getBoundingClientRect=()=>({height:320});
 const key='susik-lab.workspace.v1',storage=new Map([[key,JSON.stringify({rows:[{value:'log(8,2)+x=5',title:'시작 수식',condition:'x는 실수',assumptions:['x는 실수'],bindings:{}}],active:0})]]),copied=[];
 let allowExample=true,exampleConfirmations=0;window.confirm=()=>{exampleConfirmations++;return allowExample;};window.math=math;window.innerWidth=320;window.innerHeight=640;
 Object.assign(globalThis,{window,document,localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},requestAnimationFrame:f=>f()});Object.defineProperty(globalThis,'navigator',{value:{clipboard:{writeText:async t=>copied.push(t)}},configurable:true});
 const {startWorkspace}=await import('../dist/workspace-app.js');startWorkspace();
 const $=s=>{const e=document.querySelector(s);assert(e,'Missing '+s);return e;},click=s=>$(s).click(),input=(s,v)=>{$(s).value=v;$(s).dispatchEvent(new window.Event('input',{bubbles:true}));},change=(s,v)=>{$(s).value=v;$(s).dispatchEvent(new window.Event('change',{bubbles:true}));},data=()=>JSON.parse(storage.get(key)),sheet=()=>data().auxiliary?.find(a=>a.id===data().activeAuxId)||data(),current=()=>sheet().rows[sheet().active];

 click('[data-new-aux]');click('[data-input-type="matrix"]');change('[data-adv-option="mode"]','add');
 const cells=key=>[...document.querySelectorAll(`[data-adv-input^="${key}."]`)].map(e=>e.value);
 const paste=(target,raw)=>{const details=$('details.adv-paste');details.open=true;const area=$('[data-adv-paste]');area.value=raw;area.selectionStart=1;area.selectionEnd=3;click(`[data-adv-import="${target}"]`);return [details,area];};
 const saved=storage.get(key);input('[data-adv-input="a.0.0"]','7');input('[data-adv-input="b.0.0"]','8');
 const preserveActiveType=(type,raw)=>{const panel=$('details.adv-paste'),area=$('[data-adv-paste]');panel.open=true;area.value=raw;area.selectionStart=1;area.selectionEnd=3;click('[data-input-type="'+type+'"]');assert.equal($('details.adv-paste'),panel);assert.equal($('[data-adv-paste]'),area);assert.equal(panel.open,true);assert.equal(area.value,raw);assert.equal(area.selectionStart,1);assert.equal(area.selectionEnd,3);assert.equal(storage.get(key),saved);};
 preserveActiveType('matrix','1,2\n3,4');
 const preserveOptions=(raw,options)=>{const pre=$('[data-adv-paste]');$('details.adv-paste').open=true;pre.value=raw;pre.selectionStart=1;pre.selectionEnd=3;for(const [option,value] of options){change('[data-adv-option="'+option+'"]',value);const area=$('[data-adv-paste]');assert.equal(area.value,raw);assert.equal(area.selectionStart,1);assert.equal(area.selectionEnd,3);assert.equal($('details.adv-paste').open,true);assert.equal(storage.get(key),saved);}};
 preserveOptions('1,2\n3,4',[['mode','multiply'],['aCols','3'],['aCols','2'],['mode','add']]);assert.deepEqual(cells('a'),['7','0','0','0']);assert.deepEqual(cells('b'),['8','0','0','0']);
 let invalidCount=exampleConfirmations;
 for(const [target,raw,position] of [['a','1,x\n3,4','1행 2열'],['b','1,2\n1/0,4','2행 1열'],['a','1+,2','1행 1열']]){
  const [d,a]=paste(target,raw);assert.equal(exampleConfirmations,invalidCount);assert.deepEqual(cells('a'),['7','0','0','0']);assert.deepEqual(cells('b'),['8','0','0','0']);assert.equal($('details.adv-paste'),d);assert.equal($('[data-adv-paste]'),a);assert.equal(a.value,raw);assert.equal(a.selectionStart,1);assert.equal(a.selectionEnd,3);assert.match($('.work-task-error').textContent,new RegExp(position));assert.equal(storage.get(key),saved);
 }
 allowExample=false;let count=exampleConfirmations;const [details,area]=paste('a','1,2\n3,4');assert.equal(exampleConfirmations,++count);
 assert.deepEqual(cells('a'),['7','0','0','0']);assert.deepEqual(cells('b'),['8','0','0','0']);assert.equal($('[data-adv-paste]'),area);assert.equal($('details.adv-paste'),details);assert.equal(area.value,'1,2\n3,4');assert.equal(area.selectionStart,1);assert.equal(area.selectionEnd,3);
 allowExample=true;paste('a','1,2\n3,4');assert.equal(exampleConfirmations,++count);assert.deepEqual(cells('a'),['1','2','3','4']);assert.deepEqual(cells('b'),['8','0','0','0']);
 paste('a','1,2\n3,4');paste('a','1,2,5\n3,4,6');assert.equal(exampleConfirmations,count);assert.deepEqual(cells('a'),['1','2','5','3','4','6']);
 paste('a','9,8\n7');assert.equal(exampleConfirmations,count);assert.deepEqual(cells('a'),['1','2','5','3','4','6']);assert.match($('.work-task-error').textContent,/붙여넣/);
 allowExample=false;paste('b','2');assert.equal(exampleConfirmations,++count);assert.deepEqual(cells('b'),['8','0','0','0']);allowExample=true;paste('b','2');assert.equal(exampleConfirmations,++count);assert.deepEqual(cells('b'),['2']);
 input('[data-adv-input="b.0.0"]','0');paste('b','4,5');assert.equal(exampleConfirmations,count);assert.deepEqual(cells('b'),['4','5']);assert.deepEqual(cells('a'),['1','2','5','3','4','6']);assert.equal(storage.get(key),saved);
 paste('b','1/2,2i,0\n1/2,2i,0');assert.equal(exampleConfirmations,++count);assert.deepEqual(cells('b'),['1/2','2i','0','1/2','2i','0']);assert.deepEqual(cells('a'),['1','2','5','3','4','6']);assert.equal(storage.get(key),saved);
 click('[data-input-type="system"]');preserveActiveType('system','x+y=3\nx-y=1');change('[data-adv-option="equationCount"]','3');input('[data-adv-input="equations.0"]','x+y=7');input('[data-adv-input="equations.1"]','x-y=5');input('[data-adv-input="equations.2"]','2x+y=11');
 preserveOptions('x+y=3\nx-y=1',[['variables','3'],['equationCount','4'],['equationCount','3'],['variables','2']]);assert.deepEqual(cells('equations'),['x+y=7','x-y=5','2x+y=11']);
 for(const [raw,line] of [['x+y\nx-y=1',1],['x+y=3\nx-y==1',2],['x+y=3\nx+(y=1',2],['x+y=3\nx-y=',2]]){
  const [d,a]=paste('equations',raw);assert.equal(exampleConfirmations,count);assert.deepEqual(cells('equations'),['x+y=7','x-y=5','2x+y=11']);assert.equal($('details.adv-paste'),d);assert.equal($('[data-adv-paste]'),a);assert.equal(a.value,raw);assert.equal(a.selectionStart,1);assert.equal(a.selectionEnd,3);assert.match($('.work-task-error').textContent,new RegExp(line+'번째'));assert.equal(storage.get(key),saved);
 }
 allowExample=false;const [details2,area2]=paste('equations','x+y=3\nx-y=1');assert.equal(exampleConfirmations,++count);assert.deepEqual(cells('equations'),['x+y=7','x-y=5','2x+y=11']);assert.equal($('details.adv-paste'),details2);assert.equal($('[data-adv-paste]'),area2);assert.equal(area2.value,'x+y=3\nx-y=1');
 allowExample=true;paste('equations','x+y=3\nx-y=1');assert.equal(exampleConfirmations,++count);assert.deepEqual(cells('equations'),['x+y=3','x-y=1']);
 paste('equations','x+y=3\nx-y=1');paste('equations','x+y=3');assert.equal(exampleConfirmations,count);assert.deepEqual(cells('equations'),['x+y=3','x-y=1']);assert.match($('.work-task-error').textContent,/등식을/);
 paste('equations','x+y=3\nx-y=1\n2x+y=5');assert.equal(exampleConfirmations,count);assert.deepEqual(cells('equations'),['x+y=3','x-y=1','2x+y=5']);assert.equal(storage.get(key),saved);
 for(const [raw,rows] of [['x+y=3;2x+2y=6',['x+y=3','2x+2y=6']],['x+y=3\n2x+2y=7',['x+y=3','2x+2y=7']],['x^2+y=3\nx-y=1',['x^2+y=3','x-y=1']]]){paste('equations',raw);assert.deepEqual(cells('equations'),rows);}
 for(const type of ['system','matrix']){
  click('[data-input-type="'+type+'"]');const raw=type==='system'?'x+y=9\nx-y=7':'9,8\n7,6';
  const first=$('[data-adv-input]');input('[data-adv-input="'+first.dataset.advInput+'"]',type==='system'?'x+y=11':'11');
  const panel=$('details.adv-paste'),draft=$('[data-adv-paste]');panel.open=true;draft.value=raw;draft.selectionStart=1;draft.selectionEnd=3;
  allowExample=false;const before=exampleConfirmations;click('[data-adv-example]');assert.equal(exampleConfirmations,before+1);assert.equal($('[data-adv-paste]'),draft);assert.equal(draft.value,raw);
  allowExample=true;click('[data-adv-example]');assert.equal(exampleConfirmations,before+2);const next=$('[data-adv-paste]');assert.equal(next.value,raw);assert.equal($('details.adv-paste').open,true);assert.equal(next.selectionStart,1);assert.equal(next.selectionEnd,3);
 }
 const pending=$('[data-adv-paste]'),panel=$('details.adv-paste');panel.open=false;pending.value='7,8\n9,11';pending.selectionStart=1;pending.selectionEnd=3;
 const oldGrid=cells('a');allowExample=false;const beforeRecord=exampleConfirmations;click('[data-adv-calculate]');assert.equal(exampleConfirmations,beforeRecord+1);assert.equal($('[data-adv-paste]'),pending);assert.equal(panel.open,true);assert.equal(pending.value,'7,8\n9,11');assert.equal(pending.selectionStart,1);assert.equal(pending.selectionEnd,3);assert.deepEqual(cells('a'),oldGrid);assert.equal(storage.get(key),saved);
 allowExample=true;click('[data-adv-calculate]');assert.equal(exampleConfirmations,beforeRecord+2);assert.equal(document.querySelector('[data-adv-paste]'),null);assert.notEqual(storage.get(key),saved);

});
