import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluate} from 'mathjs';
import math from '../src/math-runtime.js';
import {calculateCalculus} from '../dist/calculus-tools.js';

test('exact trigonometric zeros and tangent poles are rejected before constant terms disappear',()=>{
 for(const expression of ['1/sin(pi)+x','1/cos(pi/2)+x','ln(sin(pi))+x','tan(pi/2)+x','tan(-pi/2)+x','tan(3*pi/2)+x','0*tan(pi/2)+x']){
  for(const mode of ['derivative','integral','definite'])assert.throws(()=>calculateCalculus({expression,mode,lower:'0',upper:'1'},math),undefined,`${mode}: ${expression}`);
 }
});
test('exact trig bounds work and singular bounds cannot enter a definite integral',()=>{
 const result=calculateCalculus({expression:'x',mode:'definite',lower:'sin(pi)',upper:'cos(2*pi)'},math);
 assert.equal(evaluate(result.steps.at(-1).value),0.5);
 for(const lower of ['tan(pi/2)','1/sin(pi)','ln(sin(pi))'])assert.throws(()=>calculateCalculus({expression:'x',mode:'definite',lower,upper:'1'},math));
});
test('nearby nonsingular angles are not rejected by a floating-point tolerance',()=>{
 for(const expression of ['1/sin(pi+0.001)+x','tan(pi/2+0.001)+x','tan(pi)+x','cos(pi/2)+x','sin(-pi)+x']){
  const result=calculateCalculus({expression,mode:'derivative'},math);
  assert.equal(result.steps.at(-1).value,'1',expression);
 }
 assert.equal(calculateCalculus({expression:'sin(x)',mode:'definite',lower:'0',upper:'pi'},math).steps.at(-1).value,'2');
});

test('composed rational multiples of pi preserve singularities in each calculus mode',()=>{
 const cases=[
  ['tan(pi/4+pi/4)+x',/탄젠트가 정의되지 않는/],
  ['tan(pi-pi/2)+x',/탄젠트가 정의되지 않는/],
  ['0*tan(-(pi/6+pi/3))+x',/탄젠트가 정의되지 않는/],
  ['tan(3*(pi/6+pi/3))+x',/탄젠트가 정의되지 않는/],
  ['tan(0+pi/2)+x',/탄젠트가 정의되지 않는/],
  [String.raw`\tan(\frac{\pi}{4}+\frac{\pi}{4})+x`,/탄젠트가 정의되지 않는/],
  ['1/sin(pi+pi)+x',/0으로 나누는 식/],
  ['1/cos(3*pi/4-pi/4)+x',/0으로 나누는 식/],
 ];
 for(const mode of ['derivative','integral','definite'])for(const [expression,error] of cases){
  assert.throws(()=>calculateCalculus({expression,mode,lower:'0',upper:'1'},math),error,`${mode}: ${expression}`);
 }
});

test('composed trigonometric bounds distinguish exact poles from finite neighboring angles',()=>{
 const run=upper=>calculateCalculus({expression:'1',mode:'definite',lower:'0',upper},math).steps.at(-1).value;
 assert.throws(()=>run('tan(pi/4+pi/4)'),/탄젠트가 정의되지 않는/);
 assert.equal(run('tan(pi-pi)'), '0');
 for(const angle of ['pi/4+pi/4+1e-15','pi/4+pi/4-1e-6','pi/8+pi/8']){
  const tan=`tan(${angle})`,expression=`${tan}+x`;
  assert.equal(calculateCalculus({expression,mode:'derivative'},math).steps.at(-1).value,'1',expression);
  const primitive=calculateCalculus({expression,mode:'integral'},math).steps.at(-1).value;
  assert.ok(Number.isFinite(evaluate(primitive,{x:1,c:0})),primitive);
  assert.equal(evaluate(run(tan)),evaluate(tan),tan);
 }
});
