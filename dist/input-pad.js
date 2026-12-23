import {nextInputPosition} from './input-navigation.js';
import {mountInputPosition,updateInputPosition} from './input-position.js';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// Common operations keep the same position while only the left panel changes.
const fixed=['⌫','AC','/','*','-','+','sqrt()','^()','±','='];
const rows={number:['7','8','9','4','5','6','1','2','3','0','.','(',')','←','→'],symbol:['←','→','_{}',',','x','y','z','t','a','b','c','k','m','n','u','v','w','i','theta','(',')'],function:['sin()','cos()','tan()','ln()','log()','exp()','log(,2)','arcsin()','arccos()','arctan()','abs()','pi','e','theta','e^()','^(-1)',',','(',')','←','→']};
const label={'_{}':'aₙ','*':'×','/':'÷','^2':'x²','^':'xʸ','^()':'xʸ','pi':'π','theta':'θ','sqrt()':'√','sin()':'sin','cos()':'cos','tan()':'tan','ln()':'ln','log()':'log','exp()':'exp','log(,2)':'logₐ','arcsin()':'arcsin','arccos()':'arccos','arctan()':'arctan','abs()':'|x|','e^()':'eˣ','^(-1)':'x⁻¹'};
export function inputPad(prefix,tab='number',functions=false){
 const tabs=[['number','숫자'],['symbol','문자·기호'],...(functions?[['function','함수']]:[])];
 const button=k=>`<button type="button" data-${prefix}-key="${esc(k)}" class="${/^[0-9.]$/.test(k)?'digit':'+-*/='.includes(k)?'operator':'utility'}" aria-label="${esc({'⌫':'한 글자 또는 선택 영역 지우기','←':'커서 왼쪽','→':'커서 오른쪽','<':'작다 <','≤':'작거나 같다 ≤','>':'크다 >','≥':'크거나 같다 ≥','AC':'모두 지우기','±':'부호 바꾸기','sqrt()':'제곱근','^()':'거듭제곱','_{}':'아래첨자'}[k]||label[k]||k)}">${k==='⌫'?'<span aria-hidden="true">⌫</span><small>지우기</small>':esc(label[k]||k)}</button>`;
 return `<div class="input-pad"><div class="input-pad-tabs" role="tablist" aria-label="계산기 입력 종류">${tabs.map(([id,name])=>`<button type="button" role="tab" id="${prefix}-pad-tab-${id}" data-${prefix}-pad-tab="${id}" aria-controls="${prefix}-pad-panel" aria-selected="${tab===id}" tabindex="${tab===id?0:-1}">${name}</button>`).join('')}</div><div class="input-pad-grid" aria-label="계산기 버튼"><div class="input-pad-variable" role="tabpanel" id="${prefix}-pad-panel" aria-labelledby="${prefix}-pad-tab-${tab}">${[...(rows[tab]||rows.number),...(prefix==='work'&&tab==='symbol'?['<','≤','>','≥']:[])].map(button).join('')}</div><div class="input-pad-fixed" aria-label="기본 연산과 지우기">${fixed.map(button).join('')}</div></div></div>`;
}

// Only a focused tab consumes navigation keys. Pointer taps leave the input
// focus and selection alone; activation is still routed through existing clicks.
export function navigateInputPadTabs(event){
 if(event.isComposing||event.keyCode===229||event.ctrlKey||event.altKey||event.metaKey||event.shiftKey||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return false;
 const tab=event.target.closest?.('.input-pad-tabs [role="tab"]');
 if(!tab)return false;
 const tabs=[...tab.parentElement.querySelectorAll('[role="tab"]')],index=tabs.indexOf(tab);
 const next=event.key==='Home'?0:event.key==='End'?tabs.length-1:(index+(event.key==='ArrowLeft'?-1:1)+tabs.length)%tabs.length;
 event.preventDefault();event.stopPropagation();
 tabs[next].focus({preventScroll:true});tabs[next].click();return true;
}
export function preservePadTabFocus(button,replace){
 const focused=button.ownerDocument.activeElement===button,id=button.id;
 replace();
 if(focused)button.ownerDocument.getElementById(id)?.focus({preventScroll:true});
 return focused;
}

export function setInputKeyboard(input,system=false,touch=false){
 input.setAttribute('inputmode',system?'text':'none');
 // Read-only touch input also suppresses keyboards that ignore inputmode=none.
 if(touch&&!system)input.setAttribute('readonly','');else input.removeAttribute('readonly');
 mountInputPosition(input);updateInputPosition(input);
}

// Text input selection offsets count UTF-16 code units, not Unicode code points.
function backwardDeletionRange(text,start,end){
 const splits=i=>{
  const before=text.charCodeAt(i-1),after=text.charCodeAt(i);
  return before>=0xd800&&before<=0xdbff&&after>=0xdc00&&after<=0xdfff;
 };
 if(start!==end)return [splits(start)?start-1:start,splits(end)?end+1:end];
 if(splits(start))return [start-1,end+1];
 if(start===0)return [0,0];
 return [splits(start-1)?start-2:start-1,end];
}
export function pressInputKey(input,key,max=2000){
 const value=input.value,start=input.selectionStart??value.length,end=input.selectionEnd??start;let pos=start,next=value;
 if(key==='←'||key==='→')pos=nextInputPosition(value,start,end,key==='←'?-1:1);
 else if(key==='AC'||key==='지우기'){next='';pos=0;}
 else if(key==='±'){next=value.startsWith('-(')&&value.endsWith(')')?value.slice(2,-1):value?`-(${value})`:'-';pos=next.length;}
 else if(key==='⌫'){const [a,b]=backwardDeletionRange(value,start,end);next=value.slice(0,a)+value.slice(b);pos=a;}
 else {const a=start,insert=key;next=value.slice(0,a)+insert+value.slice(end);pos=key==='log(,2)'?a+4:a+insert.length-(insert.endsWith('()')||insert.endsWith('{}')?1:0);}
 if(next.length>max)return false;mountInputPosition(input);input.value=next;input.focus({preventScroll:true});input.setSelectionRange?.(pos,pos);updateInputPosition(input,true);return true;
}
