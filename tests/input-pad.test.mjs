import test from 'node:test';
import assert from 'node:assert/strict';
import {parseHTML} from 'linkedom';
import {inputPad,pressInputKey,navigateInputPadTabs,preservePadTabFocus} from '../dist/input-pad.js';

test('every keypad tab keeps exactly one copy of common operations in the same right-hand order',()=>{
 const expected=['⌫','AC','/','*','-','+','sqrt()','^()','±','='];
 for(const prefix of ['work','direct','adv','balance','practice'])for(const tab of ['number','symbol','function']){
  const {document}=parseHTML(inputPad(prefix,tab,true));
  assert.deepEqual([...document.querySelectorAll(`.input-pad-fixed [data-${prefix}-key]`)].map(e=>e.getAttribute(`data-${prefix}-key`)),expected);
  for(const key of expected)assert.equal([...document.querySelectorAll(`[data-${prefix}-key]`)].filter(e=>e.getAttribute(`data-${prefix}-key`)===key).length,1,`${prefix} ${tab} ${key}`);
  assert.match(document.querySelector('.input-pad-fixed button').textContent,/지우기/);
 }
});
test('fixed delete erases before the caret or just the selected range without changing the surrounding formula',()=>{
 const f={value:'sqrt(x^2)+sin(theta)',selectionStart:7,selectionEnd:8,focus(){},setSelectionRange(a,b){this.selectionStart=a;this.selectionEnd=b;}};
 pressInputKey(f,'⌫');assert.equal(f.value,'sqrt(x^)+sin(theta)');assert.equal(f.selectionStart,7);
 pressInputKey(f,'⌫');assert.equal(f.value,'sqrt(x)+sin(theta)');assert.equal(f.selectionStart,6);
 f.setSelectionRange(0,0);pressInputKey(f,'⌫');assert.equal(f.value,'sqrt(x)+sin(theta)');
 f.setSelectionRange(8,f.value.length);pressInputKey(f,'cos()');assert.equal(f.value,'sqrt(x)+cos()');assert.equal(f.selectionStart,12);
 pressInputKey(f,'theta');assert.equal(f.value,'sqrt(x)+cos(theta)');
 pressInputKey(f,'AC');assert.equal(f.value,'');assert.equal(f.selectionStart,0);
 pressInputKey(f,'sqrt()');pressInputKey(f,'9');assert.equal(f.value,'sqrt(9)');
 f.setSelectionRange(f.value.length,f.value.length);pressInputKey(f,'^()');pressInputKey(f,'2');assert.equal(f.value,'sqrt(9)^(2)');
});

test('fixed delete removes a whole supplementary math symbol at every intersecting boundary',()=>{
 for(const [start,end] of [[2,2],[1,1],[0,1],[1,2],[0,2]]) {
  const f={value:'𝑥+1',selectionStart:start,selectionEnd:end,focus(){},setSelectionRange(a,b){this.selectionStart=a;this.selectionEnd=b;}};
  assert.equal(pressInputKey(f,'⌫'),true);
  assert.equal(f.value,'+1',`${start}:${end}`);
  assert.equal(f.selectionStart,0);
  assert.equal(f.selectionEnd,0);
 }
});

test('fixed delete still removes one character in function tokens',()=>{
 const f={value:'sin()+1',selectionStart:3,selectionEnd:3,focus(){},setSelectionRange(a,b){this.selectionStart=a;this.selectionEnd=b;}};
 pressInputKey(f,'⌫');
 assert.equal(f.value,'si()+1');
 assert.equal(f.selectionStart,2);
});

test('keyboard keypad selector has a single tab stop and links its variable panel',()=>{
 for(const prefix of ['work','board','practice','adv','balance','direct'])for(const selected of ['number','symbol']){
  const {document}=parseHTML(inputPad(prefix,selected,true));
  const tabs=[...document.querySelectorAll('[role="tab"]')];
  assert.equal(tabs.filter(tab=>tab.getAttribute('tabindex')==='0').length,1);
  const current=tabs.find(tab=>tab.getAttribute('aria-selected')==='true');
  assert.equal(current.getAttribute('tabindex'),'0');
  assert.equal(current.id,prefix+'-pad-tab-'+selected);
  assert.equal(document.getElementById(current.getAttribute('aria-controls')).getAttribute('aria-labelledby'),current.id);
 }
});
test('keypad arrow navigation wraps, home/end work, and ignores modified/non-tab keys',()=>{
 const {document}=parseHTML(inputPad('work','number',true));
 const tabs=[...document.querySelectorAll('[role="tab"]')];let focused,clicked,prevented;
 tabs.forEach(tab=>{tab.focus=()=>{focused=tab.id;};tab.click=()=>{clicked=tab.id;};});
 for(const [index,key,dest] of [[0,'ArrowLeft',2],[2,'ArrowRight',0],[1,'Home',0],[0,'End',2]]){
  prevented=false;assert.equal(navigateInputPadTabs({target:tabs[index],key,preventDefault(){prevented=true;},stopPropagation(){}}),true);
  assert(prevented);assert.equal(focused,tabs[dest].id);assert.equal(clicked,tabs[dest].id);
 }
 assert.equal(navigateInputPadTabs({target:tabs[0],key:'ArrowRight',shiftKey:true}),false);
 assert.equal(navigateInputPadTabs({target:document.querySelector('[data-work-key]'),key:'ArrowRight'}),false);
});
