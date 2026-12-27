import {isManualRow} from './workspace-backup.js';
import {matrixTex} from './matrix-tools.js';
// Old saved steps already carry the matrix and exact displayed array. Never guess a split.
export function augmentedNotes(row){
 const match=typeof row.displayLatex==='string'&&row.displayLatex.match(/^\\left\[\\begin\{array\}\{(c{1,4})\|(c{1,4})\}/),m=row.matrix;
 if(!match||!Array.isArray(m)||m.length<1||m.length>4)return null;
 const split=match[1].length,right=match[2].length,cols=split+right;
 if(!(right===1&&split>=2&&m.length>=2)&&!(right===split&&m.length===split))return null;
 if(!m.every(r=>Array.isArray(r)&&r.length===cols&&r.every(v=>typeof v==='string'&&v.length>0&&v.length<=2000)))return null;
 if(row.value!=='['+m.map(r=>'['+r.join(', ')+']').join(', ')+']')return null;
 try{if(matrixTex(m,split)!==row.displayLatex)return null;}catch{return null;}
 return m.map(r=>'['+r.slice(0,split).join(', ')+' | '+r.slice(split).join(', ')+']').join('\n');
}
function contextText(row){
 return [['조건',[row.condition,...row.conditions||[]]],['가정',row.assumptions||[]],['제외',row.excluded||[]]].map(([label,values])=>{const text=[...new Set(values.filter(Boolean))].join(' · ');return text?'\n'+label+': '+text:'';}).join('');
}
export function logicRoleLabel(kind){return ['가정','정의','주장'].includes(kind)?kind:'종류 미지정';}
// Keep the conditions and unresolved branches with the exported reasoning.
export function exportWorkspace(rows){
 return rows.flatMap((r,i)=>r.archived?[]:[`${i+1}. ${r.title||'수식'}\n${r.value}${r.displayLatex?'\nLaTeX: '+r.displayLatex:''}\n${r.explanation||''}${isManualRow(r)?'\n검증 상태: 직접 입력 · 이전 줄과의 동치 미확인':''}${r.note?'\n내 설명 (수학적 검증 안 됨): '+r.note:''}${r.logicStatements?.length?'\n기호 조건·정의 (검증 안 됨):\n'+r.logicStatements.map(v=>logicRoleLabel(v.kind)+' · 검증 안 됨\n'+v.domain+'\n'+v.formula+'\n'+v.meaning).join('\n'):''}${contextText(r)}${r.pendingCases?.length?'\n별도 경우: '+r.pendingCases.map(c=>c.condition+'에서 '+c.equation).join('; '):''}${Object.keys(r.bindings||{}).length?'\n치환 정의: '+Object.entries(r.bindings).map(([n,v])=>`${n} := ${v}`).join(', '):''}`]).join('\n\n');
}
