import {LOGIC_TEMPLATES,LOGIC_DOMAINS,logicStatement,quantifiedStatement,logicEditorDraft,PRACTICE_PROBLEMS,checkPractice,practiceNeedsReview,practiceAnswerGuide} from './learning-tools.js';
import {PRACTICE_LESSONS} from './practice-lessons.js';
import {hasCurrentCorrectAnswer,practiceFollowups,practiceProgress} from './practice-followups.js';
import {typeTabs,defaultAdvanced,advancedForm,calculusVariableOptions,updateAdvanced,resizeAdvanced,importMatrix} from './advanced-input.js';
import {calculateMatrix,solveLinearSystem,exactScalar} from './matrix-tools.js';
import {calculateCalculus} from './calculus-tools.js';
import {createAuxiliary,auxiliaryReplacements,auxiliaryContext} from './auxiliary-tools.js';
import {captureZeroCase,zeroCaseStart,caseWorkInfo,caseWorkExport} from './case-work.js';
import {visibleRowIndices,adjacentRowIndex,rowRemovalInfo} from './workspace-history.js';
import {originSnapshot,solutionOrigin} from './workspace-origin.js';
import {tidyMath} from './expression-format.js';
import * as MathLive from './vendor/mathlive-ssr.min.mjs';
import {createDirectEditor,directMath,mathInput} from './direct-editor.js';
import {inputPad,pressInputKey,setInputKeyboard,navigateInputPadTabs,preservePadTabFocus} from './input-pad.js';
import {mountBracketHighlight} from './input-brackets.js';
import {mountInputPosition,updateInputPosition} from './input-position.js';
import {mountInputHistory} from './input-history.js';
import {inputFeedback} from './input-feedback.js';
import {createPracticeDraftStore} from './practice-draft.js';
import {parseCalculation,substitutionCandidates} from './calculation.js';
import {hasInequality,parseWorkspaceFormula,balanceInequality,REAL_INEQUALITY_SCOPE} from './inequality-tools.js';
import {symbolicExpansion} from './symbolic-steps.js';
import {expansionSteps,describeOperation} from './working-steps.js';
import {lawCandidates,WORK_EXAMPLES} from './exponent-log.js';
import {definitionBinding} from './context-board.js';
import {BINDING_NAMES,substituteMany,restoreAll} from './substitutions.js';
import {equationInfo,balanceEquation,equationTerms,transposeTerms,balanceSuggestions,originalDomainConditions} from './equation-tools.js';
import {TRANSFORM_GROUPS,BALANCE_GROUPS} from './operation-menu.js';
import {exportWorkspace,augmentedNotes,logicRoleLabel} from './workspace-export.js';
import {PNG_ROW_LIMIT,pngSelection,createWorkspacePng} from './workspace-png.js';
import {WORK_KEY} from './workspace-state.js';
import {createWorkspacePersistence} from './workspace-persistence.js';
import {BACKUP_LIMIT,serializeBackup,parseBackup,isManualRow} from './workspace-backup.js';
window.MathLive=MathLive;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const storage={getItem:key=>window.localStorage?window.localStorage.getItem(key):localStorage.getItem(key),setItem:(key,value)=>window.localStorage?window.localStorage.setItem(key,value):localStorage.setItem(key,value)};
const persistence=createWorkspacePersistence(storage),STORAGE_CHANGED='다른 화면에서 저장 기록이 바뀌었습니다. 최신 기록을 불러온 뒤 저장해 주세요.';
let saveFailed=false,storageConflict=false,conflictBackup=null,replayingStorageAction=false,workspaceStarted=false,suppressRepeatedInputClick=false,taskReturn=null,taskTrigger=null;
const app=document.querySelector('#app');let book=persistence.load(),activeAuxId=book.activeAuxId||null,state=book.auxiliary?.find(a=>a.id===activeAuxId)||book,history=[],task=null,taskTimer=null,toastTimer=null,selectionView=null,dockExpanded=false,taskCollapsed=false,operationPage='equation',operationGroup={expression:null,equation:'calculate'},historyStart=null,advancedDrafts={};
let pngExport=null;
const draftStore=createPracticeDraftStore({getItem:key=>window.sessionStorage?.getItem(key),setItem:(key,value)=>window.sessionStorage.setItem(key,value),removeItem:key=>window.sessionStorage?.removeItem(key)});
let recoveryCandidate=null,recoverySource=null,recoveryChecked=false;
function draftSource(){return currentPractice()?JSON.stringify({active:book.active,total:book.rows.length,row:current()}):null;}
function clearPracticeDraft(){if(!draftStore.clear()){toast('임시 초안을 지우지 못했습니다. 브라우저 저장을 허용한 뒤 다시 버려 주세요.');return false;}recoveryCandidate=null;recoverySource=null;$('[data-draft-recovery]')?.remove();return true;}
function showPracticeRecovery(){
 if(!recoveryCandidate)return;
 if(recoverySource!==draftSource()){if(!clearPracticeDraft()){recoveryCandidate=null;recoverySource=null;}return;}
 const host=$('[data-practice-panel]');host.insertAdjacentHTML('beforebegin',`<aside class="work-storage" data-draft-recovery role="status"><strong>이 연습의 미저장 수식 초안이 있습니다.</strong><p>같은 탭에서 임시 보관한 풀이 줄입니다. 복구해도 풀이 기록에는 아직 추가되지 않습니다.</p><button data-draft-recover>초안 복구</button><button data-draft-discard>초안 버리기</button></aside>`);
}
function persistPracticeDraft(){
 if(!task?.recoverable)return;
 const f=$('[data-work-expression]');if(!f)return;
 const ok=task.recoveryDisabled||!f.value.trim()||f.value===task.raw?draftStore.clear():draftStore.write(task.recoverySource,{value:f.value,tab:task.tab,selection:{start:f.selectionStart??0,end:f.selectionEnd??0,direction:f.selectionDirection||'none'}});
 const hint=$('[data-draft-save-status]');if(hint)hint.textContent=ok?(task.recoveryDisabled?'조건 보드·전용 계산을 사용한 초안은 새로고침 복구 대상이 아닙니다. 기록하기 전에는 화면을 떠나지 마세요.':'이 탭에서 24시간 동안 새로고침 복구용으로 임시 보관합니다. 취소·닫기는 초안을 버립니다. 탭을 닫거나 조건 보드·전용 계산으로 이동하면 복구를 보장하지 않습니다.'):'초안을 임시 보관하지 못했습니다. 화면을 떠나기 전에 수식을 복사하거나 풀이 줄로 기록해 주세요.';
}
function excludePracticeDraft(){if(task?.recoverable){if(!draftStore.clear()){toast('임시 초안을 지우지 못해 입력 종류를 바꾸지 않았습니다. 브라우저 저장을 허용한 뒤 다시 시도해 주세요.');return false;}task.recoveryDisabled=true;persistPracticeDraft();}return true;}

let linkedPractice=PRACTICE_PROBLEMS.find(p=>p.id===new URLSearchParams(window.location?.search||'').get('practice'))||null;
let linkedExample=WORK_EXAMPLES.find(p=>p.guided&&p.id===new URLSearchParams(window.location?.search||'').get('example'))||null;
const startTitles=new Set(['직접 입력','시작 수식','이전 문제',...WORK_EXAMPLES.map(p=>p.title)]);
const isAux=()=>state!==book;
const current=()=>state.rows[state.active];
const currentPractice=()=>!isAux()?PRACTICE_PROBLEMS.find(p=>p.id===current().practiceId):null;
const rowMath=r=>directMath(r.displayLatex||r.value);const $=s=>app.querySelector(s);
function toast(text){const el=document.querySelector('#toast');el.textContent=text;el.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.hidden=true,3000);}
function preserveWritingTask(){if(!task?.freeInput&&!['input','context-board','logic','note','case-result','practice','advanced','substitution','balance'].includes(task?.kind))return false;toast('작성 중인 내용을 먼저 기록하거나 닫아 주세요. 초안은 그대로 있습니다.');return true;}
function storageNotice(){
 const el=$('[data-storage-status]');if(!el)return;
 const conflict='<strong>다른 화면에서 기록이 바뀌었습니다.</strong><span>덮어쓰기를 멈췄습니다. 이 화면의 초안은 그대로 있습니다.</span><button data-storage-load>최신 기록 불러오기</button><button data-backup-download>현재 화면 백업</button>';
 const status=storageConflict?'conflict':saveFailed?'failed':'saved';el.classList.toggle('is-error',saveFailed||storageConflict);
 if(el.dataset.noticeState!==status){el.dataset.noticeState=status;el.innerHTML=storageConflict?conflict:saveFailed?'<strong>브라우저에 저장하지 못했습니다.</strong><span>이 화면을 닫기 전에 백업 파일을 내려받으세요.</span><button data-backup-download>백업 내려받기</button><button data-save-retry>저장 다시 시도</button>':'<span>이 브라우저에 저장됨 · 자동 동기화 안 됨</span>';}
 const body=$('.work-task-body');let notice=$('[data-task-storage-conflict]');
 if(storageConflict&&body&&!notice){notice=document.createElement('aside');notice.className='work-storage is-error';notice.setAttribute('data-task-storage-conflict','');notice.setAttribute('role','status');notice.innerHTML=conflict;body.prepend(notice);measureTask();}
 if(!storageConflict)notice?.remove();
}
function storageCurrent(){if(persistence.status()==='conflict')storageConflict=true;if(storageConflict)storageNotice();return !storageConflict;}
function save(){
 if(!storageCurrent())return false;
 book.activeAuxId=isAux()?state.id:null;const result=persistence.save(book);
 if(result==='conflict')storageConflict=true;else saveFailed=result!=='saved';
 storageNotice();return result==='saved';
}
function checkpoint(view=null){if(!storageCurrent())throw Error(STORAGE_CHANGED);history.push({book:JSON.stringify(book),view});if(history.length>30)history.shift();}
function loadLatestWorkspace(){
 if(task&&!(task.kind==='input'&&task.mode==='free')){error('작성 중인 내용을 복사해 보관한 뒤 이 입력창을 닫아 주세요. 자유 수식 초안은 최신 기록을 불러와도 유지됩니다.');return;}
 if($('[data-work-condition]')?.value!==(current().condition||'')){toast('아직 저장하지 않은 조건 입력이 있습니다. 내용을 복사해 보관한 뒤 원래 값으로 되돌려 주세요.');return;}
 if(saveFailed&&persistence.changed(book)&&conflictBackup!==JSON.stringify(book)){toast('이 화면에 저장하지 못한 풀이가 있습니다. 현재 화면 백업을 먼저 내려받아 주세요.');return;}
 const draft=task?captureInputDraft():null,back=taskReturn;
 const latest=persistence.latest();book=latest;activeAuxId=book.activeAuxId||null;state=book.auxiliary?.find(a=>a.id===activeAuxId)||book;
 history=[];historyStart=null;selectionView=null;storageConflict=false;saveFailed=false;conflictBackup=null;render();
 if(draft){openInput('free',draft);taskReturn=back;}
 toast('최신 기록을 불러왔습니다. 자유 수식 초안은 유지하며 이전 화면의 실행 취소는 이어지지 않습니다.');
}
function withStorageLock(action){
 // Keep the synchronous read/check/write action exclusive across same-origin tabs.
 const locks=window.navigator?.locks;
 if(!locks?.request)return action();
 return locks.request(WORK_KEY,action).catch(()=>{saveFailed=true;storageNotice();toast('저장을 준비하지 못했습니다. 입력 내용은 이 화면에 유지됩니다. 다시 시도해 주세요.');});
}
const taskSaveActions='[data-practice-start],[data-practice-resume],[data-input-save],[data-board-save],[data-adv-calculate],[data-note-save],[data-case-result-save],[data-case-continue],[data-logic-save],[data-practice-check],[data-sub-save],[data-aux-confirm],[data-balance-apply],[data-law-apply],[data-expansion-apply],[data-backup-restore],[data-backup-undo],[data-row-remove-confirm],[data-aux-delete-confirm],[data-row-restore],[data-guided-start]';
function conflictActionAllowed(button){
 if(button?.matches('[data-storage-load],[data-backup-download],[data-direct-cancel],[data-direct-toggle],[data-linked-dismiss],[data-practice-preview]'))return true;
 if(button?.hasAttribute('data-board-save')&&task?.owner)return true;
 return Boolean(button?.closest('[data-work-task]')&&!button.matches(taskSaveActions));
}
function guardStorageAction(event){
 if(replayingStorageAction)return;
 const button=event.type==='click'?event.target.closest('button'):null;
 if(task?.kind==='case-result'&&button&&!button.closest('[data-work-task]')&&!button.hasAttribute('data-backup-download')){event.preventDefault();event.stopImmediatePropagation();preserveWritingTask();return;}
 if(event.type==='click'&&(!button||button.disabled)||event.type==='change'&&!event.target.matches('[data-work-condition]')||event.type==='keydown'&&(event.key!=='Enter'||!event.target.matches('[data-direct-input]')))return;
 const allowed=()=>storageCurrent()||conflictActionAllowed(button);
 const blocked=()=>{event.preventDefault();event.stopImmediatePropagation();if(task)error(STORAGE_CHANGED);else toast(STORAGE_CHANGED);};
 if(!window.navigator?.locks?.request){if(!allowed())blocked();return;}
 event.preventDefault();event.stopImmediatePropagation();
 withStorageLock(()=>{
  if(!event.target.isConnected)return;
  if(!allowed()){if(task)error(STORAGE_CHANGED);else toast(STORAGE_CHANGED);return;}
  const replay=new event.constructor(event.type,{bubbles:true,cancelable:true,detail:event.detail,key:event.key,code:event.code,ctrlKey:event.ctrlKey,shiftKey:event.shiftKey,altKey:event.altKey,metaKey:event.metaKey});
  replayingStorageAction=true;try{event.target.dispatchEvent(replay);}finally{replayingStorageAction=false;}
 });
}
function startingState(){const origin=solutionOrigin(state.rows,state.active,startTitles);origin.value=tidyMath(origin.value,{keepGroups:origin.keepGroups});return origin;}
function canReset(){return JSON.stringify(originSnapshot(current()))!==JSON.stringify(startingState());}
function resetSolution(){if(!canReset())return;const origin=startingState();append([{...origin,origin,startNew:false,title:'원상복귀',explanation:'현재 풀이를 시작한 식과 조건·치환으로 돌아왔습니다. 이전 풀이 기록은 그대로 남아 있습니다.'}]);}
function focusAppendedRow(){const row=$(`[data-work-row="${state.active}"]`);if(!row)return;row.focus({preventScroll:true});const rect=row.getBoundingClientRect(),limit=Math.min(window.innerHeight,$('.direct-dock')?.getBoundingClientRect().top??window.innerHeight);if(!Number.isFinite(rect.top)||!Number.isFinite(rect.bottom)||!Number.isFinite(limit))return;const offset=rect.top<0?rect.top:rect.bottom>limit?Math.min(rect.top,rect.bottom-limit+8):0;if(offset)window.scrollBy?.({top:offset,behavior:'instant'});}
function append(steps,{mainIndex=null,dismissLinked=false}={}){
 if(!storageCurrent())return false;
 if((mainIndex===null?state:book).rows.length+steps.length>300){toast('한 작업장에는 300줄까지 저장됩니다. 풀이를 복사해 보관하세요.');return false;}
 // Stage the entire notebook so failed writes leave the active editor and references intact.
 const previous={book,state,activeAuxId,historyStart,saveFailed};
 const snapshot=JSON.stringify(book);
 book=JSON.parse(snapshot);
 state=mainIndex!==null?book:previous.state===previous.book?book:book.auxiliary.find(a=>a.id===previous.state.id);
 if(mainIndex!==null){book.active=mainIndex;activeAuxId=null;historyStart=null;}
 try{
 const parent=current(),origin=startingState(),insertAt=state.active+1;
 const rows=steps.map(s=>{const row={...parent,...s,note:s.note||'',practiceAnswer:'',practiceFeedback:null,logicStatements:JSON.parse(JSON.stringify(s.logicStatements??parent.logicStatements??[])),practiceId:s.startNew?(s.practiceId||null):parent.practiceId,value:s.displayLatex?s.value:tidyMath(s.value,{keepGroups:s.keepGroups===true}),displayLatex:s.displayLatex,matrix:s.matrix,keepGroups:s.keepGroups===true,startNew:s.startNew===true,parent:state.active,conditions:s.conditions||[],bindings:s.bindings??{...(parent.bindings||{})}};row.origin=s.startNew?originSnapshot(row):s.origin||origin;return row;});
 for(const row of state.rows.slice(insertAt))if(Number.isInteger(row.parent)&&row.parent>=insertAt)row.parent+=rows.length;
 if(!isAux())for(const a of book.auxiliary||[])if(a.sourceIndex>=insertAt)a.sourceIndex+=rows.length;
 if(isAux())for(const a of book.auxiliary||[])if(a.caseWork?.sourceSheet===state.id&&a.caseWork.sourceRow>=insertAt)a.caseWork.sourceRow+=rows.length;
 state.rows.splice(insertAt,0,...rows);state.active+=rows.length;
 if(!save())throw Error(storageConflict?STORAGE_CHANGED:'저장하지 못해 풀이 줄을 추가하지 않았습니다. 입력 내용은 그대로입니다. 같은 버튼으로 다시 시도하세요.');
 }catch(err){({book,state,activeAuxId,historyStart,saveFailed}=previous);storageNotice();throw err;}
 history.push({book:snapshot,view:null});if(history.length>30)history.shift();
 if(dismissLinked)linkedPractice=null;
 render();return true;
}
function startFreeSolution(value,context=null){
 // A new solution has no parent: neither the selected row nor its context is inherited.
 const origin=originSnapshot({value:tidyMath(value),...context});
 const row={...originSnapshot(origin),origin,startNew:true,title:'직접 입력',explanation:'자유롭게 입력한 식으로 새 풀이를 시작했습니다. 식과 풀이의 타당성은 자동으로 확인하지 않습니다.',note:'',practiceAnswer:'',practiceFeedback:null};
 startIndependentSolution(row);
}
function startIndependentSolution(row,expanded=true){
 if(book.rows.length>=300)throw Error('본식에는 300줄까지 저장됩니다. 백업 파일이나 풀이 복사로 보관하세요.');
 if(!storageCurrent())throw Error(STORAGE_CHANGED);
 // Commit the new independent row before leaving the current input or sheet.
 const previous={book,state,activeAuxId,saveFailed},snapshot=JSON.stringify(book);
 book=JSON.parse(snapshot);book.rows.push(row);book.active=book.rows.length-1;state=book;activeAuxId=null;
 try{if(!save())throw Error(storageConflict?STORAGE_CHANGED:'저장하지 못해 새 풀이를 시작하지 않았습니다. 입력 내용은 그대로입니다. 같은 버튼으로 다시 시도하세요.');}
 catch(err){({book,state,activeAuxId,saveFailed}=previous);storageNotice();throw err;}
 history.push({book:snapshot,view:null});if(history.length>30)history.shift();
 historyStart=null;selectionView=null;dockExpanded=expanded;suppressRepeatedInputClick=true;render();
 const focus=$(`[data-work-row="${book.active}"]`);focus?.focus();focus?.scrollIntoView?.({block:'nearest'});
}
const editor=createDirectEditor({
 onApply:change=>{if(change.raw!==current().value||change.rowIndex!==state.active)return false;const added=append(preserveOriginalDomain([{value:change.result,keepGroups:change.operation==='group',title:change.operation?operationTitle(change.operation):'직접 작성',explanation:describeOperation(change.operation),bindings:change.binding?{...(current().bindings||{}),t:change.binding}:current().bindings}]));if(added)focusAppendedRow();return added;},
 onPreview:({raw})=>originalDomainConditions(raw,current().bindings||{}),
 onUndo:undo,onReset:resetSolution,onPrevious:()=>navigate(-1),onNext:()=>navigate(1),onSelection:showOperations,onExpanded:value=>{dockExpanded=value;},onToggle:toggleTools,onOpen:openTools,onInput:()=>openInput(),onSubstitute:({definition,source})=>openSubstitution(definition,source)
});
function operationTitle(op){return ({sum:'합으로 변형',product:'곱으로 변형',factor:'공통인수로 묶기',group:'괄호로 묶기',power:'지수 나누기',powerForm:'거듭제곱으로 변형',replace:'직접 변형',expand:'부분 전개',square:'완전제곱식 만들기',remainder:'나머지 남겨 묶기',cancel:'약분',common:'통분',substitute:'치환',restore:'복원',reorder:'항 순서 바꾸기'})[op]||'식 변형';}
function undo(){
 if(!storageCurrent()||!history.length)return;
 const freeInput=retainFreeInput(),previous=history.at(-1),currentState={book,state,activeAuxId,historyStart,saveFailed};
 book=JSON.parse(previous.book);activeAuxId=book.activeAuxId||null;state=book.auxiliary?.find(a=>a.id===activeAuxId)||book;historyStart=null;
 if(!save()){
  ({book,state,activeAuxId,historyStart,saveFailed}=currentState);
  storageNotice();
  const message=storageConflict?STORAGE_CHANGED:'저장하지 못해 실행 취소하지 않았습니다. 현재 풀이와 실행 취소 기록은 그대로입니다. 다시 시도하세요.';
  if($('.work-task-error')&&!taskCollapsed)error(message);else toast(message);
  return;
 }
 history.pop();render(previous.view);resumeFreeInput(freeInput);
}
function navigate(delta){if(!storageCurrent())return;const i=adjacentRowIndex(state,delta);if(i<0)return;state.active=i;save();render();}


function mountStructuredDock(){
 const r=current();$('[data-work-dock]').innerHTML=`<section class="direct-workbench direct-dock is-collapsed work-structured-dock"><header class="direct-heading"><strong>${esc(state.name||'보조 계산')}</strong><div><button data-structured-undo${history.length?'':' disabled'}>되돌리기</button><button data-structured-input>수식 작성</button></div></header><div class="direct-current-formula">${rowMath(r)}</div><nav class="direct-navigation is-overview"><button data-structured-nav="-1"${adjacentRowIndex(state,-1)>=0?'':' disabled'}>‹ 이전 줄</button>${taskCollapsed?'<button data-structured-resume>입력 계속 ↑</button>':state.entry?'<button data-advanced-edit>입력 고치기</button>':'<button data-new-aux>보조 식 쓰기</button>'}<button data-structured-nav="1"${adjacentRowIndex(state,1)>=0?'':' disabled'}>다음 줄 ›</button></nav></section>`;requestAnimationFrame(()=>{const h=$('.work-structured-dock')?.getBoundingClientRect().height;if(h)document.documentElement.style.setProperty('--direct-space',`${h+24}px`);});
}
function openAdvanced(type,entry,expressionDraft=null){
 const seed=!current().displayLatex&&selectionView?.selected?.length?editor.transformContext().raw:current().displayLatex?'':current().value;
 task={kind:'advanced',entry:entry||advancedDrafts[type]||defaultAdvanced(type,seed),expressionDraft,tab:'number',focus:null};drawAdvanced();
}
function syncAdvancedFieldNav(f){const fields=[...app.querySelectorAll('[data-adv-input]')],index=fields.indexOf(f);const previous=$('[data-adv-field-move="-1"]'),next=$('[data-adv-field-move="1"]');if(previous)previous.disabled=index<=0;if(next)next.disabled=index<0||index>=fields.length-1;const label=$('[data-adv-focused]');if(label)label.textContent=f.getAttribute('aria-label');}
function focusAdvanced(f){if(!f)return;task.focus=f.dataset.advInput;f.focus();f.setSelectionRange?.(0,f.value.length);f.scrollIntoView?.({block:'nearest'});syncAdvancedFieldNav(f);}
function refreshCalculusVariables(){
 if(task?.entry?.type!=='calculus')return;
 const field=$('[data-adv-option="variable"]');if(!field)return;
 field.innerHTML=calculusVariableOptions(task.entry).map(([v,label])=>`<option value="${esc(v)}"${v===task.entry.variable?' selected':''}>${esc(label)}</option>`).join('');
}
function drawAdvanced(optionFocus=null){const t=task,title={matrix:'행렬',calculus:'미적분',system:'일차 연립식'}[t.entry.type];showTask(title+' · 보조 계산',advancedForm(t.entry,t.tab),'<button class="primary" data-adv-calculate>계산 과정 기록</button>');const field=[...app.querySelectorAll('[data-adv-input]')].find(f=>f.dataset.advInput===t.focus)||$('[data-adv-input]'),option=optionFocus&&$('[data-adv-option="'+optionFocus+'"]');if(option&&field){t.focus=field.dataset.advInput;syncAdvancedFieldNav(field);option.focus({preventScroll:true});}else focusAdvanced(field);}
function captureAdvancedPaste(){const paste=$('[data-adv-paste]'),details=$('details.adv-paste');return paste&&details?{raw:paste.value,open:details.open,start:paste.selectionStart,end:paste.selectionEnd,direction:paste.selectionDirection}:null;}
function restoreAdvancedPaste(draft){if(draft){const area=$('[data-adv-paste]');$('details.adv-paste').open=draft.open;area.value=draft.raw;if(Number.isInteger(draft.start)&&Number.isInteger(draft.end)){if(area.setSelectionRange)area.setSelectionRange(draft.start,draft.end,draft.direction);else{area.selectionStart=draft.start;area.selectionEnd=draft.end;}}}}
function advancedExample(){
 const current=task.entry,type=current.type;
 const example=type==='matrix'?{type,mode:current.mode,a:[['1','2'],['3','4']],b:[['2','0'],['1','2']]}:type==='system'?{type,variables:['x','y'],equations:['x+y=3','x-y=1']}:{...defaultAdvanced(type),mode:current.mode,expression:current.mode==='derivative'?'x^3+sin(2x)':'x^2',lower:'0',upper:'1'};
 const defaults=defaultAdvanced(type);if(type!=='system')defaults.mode=current.mode;
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 if(!same(current,defaults)&&!same(current,example)&&!window.confirm('현재 입력한 내용이 예제로 바뀝니다. 예제로 채울까요?'))return;
 const draft=captureAdvancedPaste();task.entry=example;drawAdvanced();restoreAdvancedPaste(draft);
}
function importAdvanced(button){
 const key=button.dataset.advImport,raw=$('[data-adv-paste]').value,entry=task.entry;
 let next;
 if(key==='equations'){
  next=raw.split(/\n|;/).map(s=>s.trim()).filter(Boolean);
  if(next.length<2||next.length>4)throw Error('등식을 2~4줄 붙여넣으세요.');
  for(const [i,line] of next.entries()){
   try{if(parseCalculation(line).nodes.length!==2)throw Error();}
   catch{throw Error(`붙여넣은 식 ${i+1}번째: 좌변과 우변이 있는 등식을 확인해 주세요. 예: x+y=3`);}
  }
 }else{
  next=importMatrix(raw);
  for(const [i,row] of next.entries())for(const [j,cell] of row.entries()){
   try{exactScalar(cell);}
   catch{throw Error(`붙여넣은 행렬 ${key.toUpperCase()} ${i+1}행 ${j+1}열: 숫자·분수·i로 된 상수식을 확인해 주세요. 예: 1/2, 2i`);}
  }
 }
 const value=v=>String(v??'').trim();
 const loses=key==='equations'
  ?entry.equations.some((line,i)=>value(line)!==''&&value(line)!==value(next[i]))
  :entry[key].some((row,i)=>row.some((cell,j)=>value(cell)!==''&&value(cell)!=='0'&&value(cell)!==value(next[i]?.[j])));
 const target=key==='equations'?'연립식':`행렬 ${key.toUpperCase()}`;
 if(loses&&!window.confirm(`${target}의 기존 입력 일부를 붙여넣은 내용으로 바꿉니다. 계속할까요?`))return;
 entry[key]=next;drawAdvanced();
}
function changeAdvancedOption(field){
 const entry=task.entry,key=field.dataset.advOption,value=field.value,n=Number(value);
 let previous=null,discarded=[];
 if(/^[ab](Rows|Cols)$/.test(key)){
  const matrix=entry[key[0]],rows=key.endsWith('Rows');previous=rows?matrix.length:matrix[0].length;
  if(n<previous)discarded=rows?matrix.slice(n).flat():matrix.flatMap(row=>row.slice(n));
  discarded=discarded.filter(cell=>String(cell).trim()!==''&&String(cell).trim()!=='0');
 }else if(key==='equationCount'){
  previous=entry.equations.length;
  if(n<previous)discarded=entry.equations.slice(n).filter(eq=>String(eq).trim()!=='');
 }
 if(discarded.length&&!window.confirm('크기를 줄이면 입력한 내용 일부가 사라집니다. 계속할까요?')){field.value=String(previous);return;}
 const draft=captureAdvancedPaste();
 const optionFocus=document.activeElement===field?key:null;
 resizeAdvanced(entry,key,value);drawAdvanced(optionFocus);
 restoreAdvancedPaste(draft);
}
function calculateAdvanced(){
 const pending=$('[data-adv-paste]');if(pending?.value.trim()&&!window.confirm('아직 입력 칸에 반영되지 않은 붙여넣기 내용이 있습니다. 확인하면 현재 입력 칸으로 계산 과정을 기록하고 붙여넣기 원문은 사라집니다. 취소하면 붙여넣기 내용을 다시 확인할 수 있습니다.')){const selection=[pending.selectionStart,pending.selectionEnd,pending.selectionDirection];$('details.adv-paste').open=true;pending.focus();pending.setSelectionRange?.(...selection);return;}
 if((book.auxiliary?.length||0)>=20)throw Error('보조 계산은 20개까지 저장됩니다. 필요 없는 보조 식을 지워 주세요.');
 const entry=JSON.parse(JSON.stringify(task.entry)),result=entry.type==='matrix'?calculateMatrix(entry):entry.type==='system'?solveLinearSystem(entry):calculateCalculus(entry);
 const sourceIndex=isAux()?state.sourceIndex:book.active,source=state.caseWork?{...current(),displayLatex:undefined,matrix:undefined}:book.rows[sourceIndex],sequence=(book.auxSequence||0)+1;
 const rows=result.steps.map((r,i)=>({...originSnapshot(source),...r,bindings:{...source.bindings},assumptions:[...new Set([...(source.assumptions||[]),...(r.assumptions||[])])],condition:[source.condition,r.condition].filter(Boolean).join('; '),startNew:i===0,parent:i?i-1:undefined}));
 const origin=originSnapshot(rows[0]);rows.forEach(r=>r.origin=origin);
 const aux={id:`aux-${sequence}`,name:`${{matrix:'행렬',calculus:'미적분',system:'연립식'}[entry.type]} ${sequence}`,sourceIndex,sourceValue:source.value,rows,active:rows.length-1,entry};
 if(state.caseWork)aux.caseWork=caseWorkInfo(state.caseWork,state.id,state.active);
 if(!storageCurrent())throw Error(STORAGE_CHANGED);
 const previous={book,state,activeAuxId,saveFailed},snapshot=JSON.stringify(book);
 book=JSON.parse(snapshot);book.auxSequence=sequence;(book.auxiliary||=[]).push(aux);state=aux;activeAuxId=aux.id;
 try{if(!save())throw Error(storageConflict?STORAGE_CHANGED:'저장하지 못해 계산 과정을 기록하지 않았습니다. 입력 내용은 그대로입니다. 같은 버튼으로 다시 시도하세요.');}
 catch(err){({book,state,activeAuxId,saveFailed}=previous);storageNotice();throw err;}
 history.push({book:snapshot,view:null});if(history.length>30)history.shift();
 advancedDrafts[entry.type]=entry;historyStart=null;selectionView=null;dockExpanded=false;render();
}

function inputHelp(){return `<details class="work-input-help"><summary>입력·변형 범위</summary><p>다항식·분수·거듭제곱·√·절댓값, sin·cos·tan과 역삼각함수, ln·log·exp, π·e·i 및 등식 하나를 입력할 수 있습니다. log(x,2)는 밑이 2인 로그, log(x)는 상용로그입니다.</p><p>아래첨자는 a_1, a_{12}, a_n처럼 숫자 1~12자리 또는 영문 소문자 한 글자를 붙입니다. a_1과 a_2는 서로 다른 문자이며 a×1·a×2가 아닙니다. a_1^2처럼 위첨자와 함께 쓸 수 있습니다. a_{n+1} 같은 식·중첩 첨자는 아직 지원하지 않습니다.</p><p>행렬·미적분·일차 연립식은 위의 전용 입력 탭에서 시작하세요. 단일 실수 다항식 부등식은 &lt;, &lt;=, &gt;, &gt;= 또는 ≤, ≥로 입력합니다. 부등호는 문자·기호 탭이나 기기 자판에서 넣을 수 있습니다. 부등식에서는 같은 다항식을 더하거나 빼고, 0이 아닌 유리수 상수로 곱하거나 나눌 수 있습니다. 로그 변형은 실수 정의역에서 사용하세요.</p><p>분수·제곱근·함수 등 지원 문법의 LaTeX를 붙여넣을 수 있습니다. 한 식은 2,000자 이내이며, 너무 복잡한 식은 보조 식으로 나누어 주세요.</p></details>`;}
function sheetBar(){
 const aux=book.auxiliary||[];
 $('[data-work-sheets]').innerHTML=`<nav class="work-sheets" aria-label="본식과 보조 식"><div role="tablist"><button role="tab" id="sheet-tab-main" aria-controls="work-sheet-panel" tabindex="${isAux()?-1:0}" data-sheet="main" aria-selected="${!isAux()}">본식</button>${aux.map(a=>`<button role="tab" id="sheet-tab-${esc(a.id)}" aria-controls="work-sheet-panel" tabindex="${state===a?0:-1}" data-sheet="${esc(a.id)}" aria-selected="${state===a}">${esc(a.name)}</button>`).join('')}</div><button data-new-aux>＋ 보조 식</button></nav>${state.caseWork?caseWorkPanel():isAux()?`<aside class="work-aux-source"><div><strong>본식 ${state.sourceIndex+1}번째 줄에서 따로 계산</strong><button class="work-aux-source-math" data-sheet="main" aria-label="본식으로 돌아가기">${directMath(state.sourceValue)}</button></div><div class="work-aux-actions"><button data-sheet="main">본식 보기</button><button data-aux-apply>결과 대입</button>${state.entry?'<button data-advanced-edit>입력 고치기</button>':''}<button data-aux-delete>보조 식 전체 삭제</button></div></aside>`:''}`;
}
function sheetTabs(){return [...app.querySelectorAll('.work-sheets [role="tab"]')];}
function focusSheetTab(tab){if(!tab)return;for(const item of sheetTabs())item.setAttribute('tabindex',item===tab?'0':'-1');tab.focus({preventScroll:true});tab.scrollIntoView?.({block:'nearest'});}
function navigateSheetTabs(event){
 if(event.isComposing||event.keyCode===229||event.ctrlKey||event.altKey||event.metaKey||event.shiftKey||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
 const tab=event.target.closest?.('.work-sheets [role="tab"]');if(!tab)return;
 const tabs=sheetTabs(),index=tabs.indexOf(tab),next=event.key==='Home'?0:event.key==='End'?tabs.length-1:(index+(event.key==='ArrowLeft'?-1:1)+tabs.length)%tabs.length;
 event.preventDefault();event.stopPropagation();focusSheetTab(tabs[next]);
}
function switchSheet(id,returnFocus=false){
 if(preserveWritingTask())return;
 if(!storageCurrent())return;
 if(id==='main'&&isAux()&&!book.rows[state.sourceIndex]?.archived)book.active=Math.min(state.sourceIndex,book.rows.length-1);
 state=id==='main'?book:book.auxiliary?.find(a=>a.id===id)||book;activeAuxId=isAux()?state.id:null;
 historyStart=null;selectionView=null;save();render();if(returnFocus)focusSheetTab(sheetTabs().find(tab=>tab.getAttribute('aria-selected')==='true'));
}
function startAuxiliary(value,context=null){
 if((book.auxiliary?.length||0)>=20)throw Error('보조 식은 20개까지 저장됩니다. 필요 없는 보조 식을 지워 주세요.');
 const sourceIndex=isAux()?state.sourceIndex:book.active,source=book.rows[sourceIndex];
 const sequence=(book.auxSequence||0)+1,aux=createAuxiliary({...current(),...context},sourceIndex,value,`aux-${sequence}`,`보조 ${sequence}`);aux.sourceValue=source.value;
 if(state.caseWork)aux.caseWork=caseWorkInfo(state.caseWork,state.id,state.active);
 if(!storageCurrent())throw Error(STORAGE_CHANGED);
 const previous={book,state,activeAuxId,saveFailed},snapshot=JSON.stringify(book);
 book=JSON.parse(snapshot);book.auxSequence=sequence;(book.auxiliary||=[]).push(aux);state=aux;activeAuxId=aux.id;
 try{if(!save())throw Error(storageConflict?STORAGE_CHANGED:'저장하지 못해 보조 식을 시작하지 않았습니다. 입력 내용은 그대로입니다. 같은 버튼으로 다시 시도하세요.');}
 catch(err){({book,state,activeAuxId,saveFailed}=previous);storageNotice();throw err;}
 history.push({book:snapshot,view:null});if(history.length>30)history.shift();
 historyStart=null;selectionView=null;dockExpanded=true;render();
}
function openAuxiliaryApply(){
 if(preserveWritingTask())return;
 if(state.caseWork)throw Error('별도 경우의 결론은 시작했던 분기로 돌아가 함께 확인하세요. 다른 조건의 분기에 결과를 대입하지 않습니다.');
 if(!isAux())return;const source=book.rows[state.sourceIndex];if(source?.archived){toast(`본식으로 돌아가 풀이 관리 → 삭제한 수식에서 연결된 본식 ${state.sourceIndex+1}번째 줄을 복구하세요.`);return;}if(!source)throw Error('연결된 본식을 찾을 수 없습니다. 보조 식은 그대로 유지됩니다.');if(current().displayLatex){toast('값이 정리된 등식 줄을 선택한 뒤 대입하세요. 행렬은 입력 고치기로 계속 계산할 수 있습니다.');return;}const main=book.rows[state.sourceIndex],result=current();
 if(hasInequality(main.value)||hasInequality(result.value))throw Error('부등식의 보조 식 결과 대입은 아직 지원하지 않습니다. 각 부등식에서 양변 조작을 사용하세요.');
 // Merging definitions must not capture a free symbol in either sheet's existing definitions.
 for(const [target,source,label] of [[main,result,'본식'],[result,main,'보조 식']])for(const [name,value] of Object.entries(source.bindings||{})){
  if(target.bindings?.[name]&&target.bindings[name]!==value)throw Error('본식과 보조 식의 치환 정의가 다릅니다. 겹치지 않는 이름으로 보조 식을 작성하세요.');
  if(!target.bindings?.[name]&&[target.value,...Object.values(target.bindings||{})].some(raw=>parseCalculation(raw).variables.includes(name)))throw Error(`치환 문자 ${name}가 ${label}의 식이나 기존 정의에서 쓰는 문자와 겹칩니다. 겹치지 않는 이름으로 보조 식을 작성하세요.`);
 }
 let relation=result.value;if(!state.entry&&!parseCalculation(relation).parts[1]){const origin=startingState().value;if(!parseCalculation(origin).parts[1])relation=`${origin} = ${relation}`;}
 const options=auxiliaryReplacements(main.value,relation);
 task={kind:'aux-apply',sheet:state,result:JSON.parse(JSON.stringify(result)),main,options,relation,pick:0};drawAuxiliaryApply();
}
function drawAuxiliaryApply(){
 const t=task,choice=t.options[t.pick];let context=null,issue='';
 if(choice)try{context=auxiliaryContext(t.main,t.result,t.relation,choice.value);}catch(err){issue=err.message;}
 showTask('보조 식 결과 대입',`<div class="work-law-preview">${directMath(t.relation)}</div><p class="work-tip">보조 식의 등식을 이용해 연결된 본식 ${t.sheet.sourceIndex+1}번째 줄에 대입합니다. 직접 작성한 등식의 타당성이나 최종 해는 자동 검증하지 않습니다. 조건 메모·기호 기록 속 변수 의미와 조건 간 모순도 직접 확인하세요.</p><div class="work-aux-choices">${t.options.map((o,i)=>`<button data-aux-replacement="${i}" aria-pressed="${i===t.pick}">${directMath(o.from)} <span>→</span> ${directMath(o.to)}</button>`).join('')}</div>${choice?`<div class="work-law-preview"><small>대입 전 본식</small><div>${directMath(t.main.value)}</div><small>${context?'대입 후 본식':'대입 보류 · 후보 식'} · ${choice.count}곳 변경</small><div>${directMath(choice.value)}</div>${context?`<p>조건·제외값·기호 기록·미확인 경우를 함께 유지합니다.</p>${context.condition?`<p>유지할 조건: ${esc(context.condition)}</p>`:''}${context.assumptions.some(v=>!context.condition.includes(v))?`<p>유지할 가정: ${esc(context.assumptions.filter(v=>!context.condition.includes(v)).join(' · '))}</p>`:''}${context.excluded.length?`<p>제외 기록: ${esc(context.excluded.join(' · '))}</p>`:''}${context.logicStatements.length?`<p>기호 기록 ${context.logicStatements.length}개 · 수학적 미검증</p>`:''}`:''}</div>`:'<p class="work-tip">본식과 일치하는 부분을 찾지 못했습니다. 보조 식을 x = 값 또는 log(8,2) = 3처럼 등식으로 정리하세요. 대입할 부분은 식의 구조가 같아야 합니다.</p>'}`,`<button class="primary" data-aux-confirm${context?'':' disabled'}>본식에 대입</button>`);
 error(issue);measureTask();
}
function applyAuxiliary(){
 const t=task,c=t?.options?.[t.pick];if(!c||t.kind!=='aux-apply')return;
 if(state!==t.sheet||!book.auxiliary.includes(t.sheet)||book.rows[t.sheet.sourceIndex]!==t.main)throw Error('연결된 본식이 바뀌었습니다. 보조 식을 다시 선택해 확인하세요.');
 if(t.main.archived)throw Error(`본식으로 돌아가 풀이 관리 → 삭제한 수식에서 연결된 본식 ${t.sheet.sourceIndex+1}번째 줄을 복구하세요.`);
 if(book.rows.length>=300)throw Error('본식에는 300줄까지 저장됩니다. 풀이를 복사해 보관하세요.');
 const context=auxiliaryContext(t.main,t.result,t.relation,c.value);
 const next={...context,value:c.value,title:`${t.sheet.name} 결과 대입`,explanation:`${t.relation}를 이용해 ${c.from}을 ${c.to}로 대입했습니다. 사용한 관계와 최종 해의 타당성은 자동 검증하지 않았습니다. 두 시트의 조건·제외·기호 기록·별도 경우를 함께 확인하세요.`};
 // append checkpoints the complete notebook, including the selected auxiliary.
 if(append([next],{mainIndex:t.sheet.sourceIndex})){toast('보조 식의 결과를 본식에 대입했습니다.');}
}

function render(view=null){
 if(task?.recoverable&&!saveFailed)clearPracticeDraft();
 disposePng();
 const r=current();if(!r.displayLatex)r.value=tidyMath(r.value,{keepGroups:r.keepGroups===true||r.title==='괄호로 묶기'});
 clearTimeout(taskTimer);task=null;taskCollapsed=false;taskReturn=null;
 app.innerHTML=`<section class="workspace"><header class="workspace-title"><div><p class="eyebrow">수식 · 변형 · 설명</p><h1>수식 작업실</h1><p>식을 쓰고, 항을 눌러 바꾸며 한 줄씩 풀어 보세요.</p></div><button class="btn primary" data-free-input>직접 수식 작성</button></header>
 <details class="work-examples work-start-practice" data-practice-picker><summary>문제 풀기 · 답 확인<small class="work-practice-counts" data-practice-progress role="status" aria-live="polite"></small></summary><div class="work-learning-path">
 <ol aria-label="학습 순서"><li><strong>개념 확인</strong> — 상단 ‘개념 해설 읽기’의 권장 순서로 조건과 이유를 읽으세요.</li><li><strong>예제로 연습</strong> — ‘예제·도움말·백업 → 예제로 시작하기’에서 한 단계씩 식을 바꿔 보세요.</li><li><strong>스스로 풀기</strong> — 아래 ${PRACTICE_PROBLEMS.length}문제 중 하나를 골라 힌트를 보기 전에 풀어 보세요.</li></ol>
 <p data-practice-record-note></p><details class="work-progress-help"><summary>집계 기준</summary><p>답 확인 시도는 답을 입력하고 확인한 문제 수, 정답 기록은 현재 기준으로 정답을 확인한 문제 수입니다. 미완료에는 아직 풀지 않은 문제와 미검증·재확인 필요 기록이 포함됩니다. 목록에 보이는 본식 기록을 문제별로 한 번씩 셉니다.</p></details></div><div data-practice-list></div></details>
 <details class="work-options"><summary>예제·도움말·백업</summary><div class="work-options-body">
 <details class="work-examples" data-work-examples><summary>예제로 시작하기 <span>부등식 · 삼각방정식 · 전개 · 인수분해 · 지수 · 로그</span></summary><div data-example-list></div></details>
 <details class="work-guide"><summary>처음이라면 · 한 문제 시작하기</summary><ol><li><strong>식을 준비하세요</strong> — 직접 수식 작성에 내 식을 입력하거나, 문제 풀기 · 답 확인에서 한 문제를 고르세요.</li><li><strong>바꿀 부분을 누르세요</strong> — 하단의 항·괄호는 항 변형, 식 전체는 양변조작으로 이어집니다. 미리보기의 결과와 조건을 확인하고 적용하세요.</li><li><strong>다음 줄로 이어 가세요</strong> — 새 줄 쓰기로 다음 계산을 적습니다. 연습 중에는 풀이 줄 추가를 사용하세요. 복잡한 부분은 ＋ 보조 식에서 따로 계산할 수 있습니다.</li><li><strong>조건과 이유를 남기세요</strong> — 조건·치환에 정의역을, 내 설명 쓰기에 변형 이유를 적고 원래 식으로 검산하세요. 직접 입력한 줄과 설명은 자동 검증하지 않습니다.</li></ol><p>같은 브라우저에서 다시 열면 저장한 풀이를 이어 갈 수 있습니다. 다른 기기로 옮기거나 브라우저 데이터를 지우기 전에는 백업을 내려받으세요.</p></details>
 <div class="work-backup-actions"><button data-backup-download>백업 내려받기</button><button data-backup-open>백업 복원</button></div>

 </div></details>
 <div class="work-storage" data-storage-status role="status" aria-live="polite"></div>${linkedPractice?`<section class="work-practice" data-linked-practice><h2>${esc(linkedPractice.title)}</h2><div data-linked-practice-problem>${directMath(linkedPractice.value)}</div><p>주어진 조건: ${esc(linkedPractice.condition)}</p><p>${esc(linkedPractice.prompt)}</p><p>이 문제를 직접 풀어 보세요. 이 연습 시작을 누르면 이전 풀이 뒤에 새 기록을 추가합니다.</p><button class="btn primary" data-practice-start="${linkedPractice.id}">이 연습 시작</button> <button class="btn" data-linked-dismiss>닫기</button></section>`:''}<div data-example-panel></div><div data-practice-panel></div><div data-work-context></div><div data-work-sheets></div><div data-work-cases></div>
 <section class="work-history" role="tabpanel" id="work-sheet-panel" aria-labelledby="sheet-tab-${isAux()?esc(state.id):'main'}"><header><h2>${isAux()?esc(state.name)+' 풀이':'본식 풀이'} <span>${visibleRowIndices(state).length}줄</span></h2><details class="work-history-menu"><summary>풀이 관리</summary><div><button data-copy-menu>복사·PNG</button><button data-history-undo${history.length?'':' disabled'}>실행 취소</button><button data-deleted-open>삭제한 수식 (${state.rows.filter(r=>r.archived).length})</button></div></details></header><div data-work-rows></div><nav class="work-history-pages" data-history-pages aria-label="풀이 기록 페이지"></nav></section>
 <p class="work-save-note">중요한 풀이는 예제·도움말·백업에서 백업 파일로 보관하세요.</p>
 <div data-work-dock></div><div data-work-task hidden></div></section>`;
 renderHistory(view?.pageStart);context();sheetBar();caseList();mountDock();renderPractice();renderPracticeProgress();renderGuidedExample();storageNotice();showPracticeRecovery();
 if(view)restoreHistoryView(view);
 const picker=$('[data-practice-picker]');picker.ontoggle=()=>{if(picker.open&&!$('[data-practice-list]').children.length){$('[data-practice-list]').innerHTML=PRACTICE_PROBLEMS.map(p=>`<button data-practice-preview="${p.id}"><small>${esc(p.topic)}</small><strong>${esc(p.title)}</strong><small class="work-practice-state" data-practice-state="${p.id}"></small></button>`).join('');renderPracticeProgress();}};
 const examples=$('[data-work-examples]');examples.ontoggle=()=>{if(examples.open&&!$('[data-example-list]').children.length)$('[data-example-list]').innerHTML=WORK_EXAMPLES.map(p=>`<button data-example="${p.id}"><small>${p.group}</small><strong>${p.title}</strong><span>${directMath(p.value)}</span></button>`).join('');};
}
function renderPracticeProgress(){
 const progress=practiceProgress(book.rows),labels={new:'기록 없음',unchecked:'답 확인 전',correct:'정답 기록 있음',incorrect:'오답 기록',unverified:'미검증',review:'재확인 필요'};
 $('[data-practice-progress]').textContent=`답 확인 시도 ${progress.attempted} · 정답 기록 ${progress.correct} · 미완료 ${progress.unfinished}`;
 $('[data-practice-record-note]').textContent=progress.unstarted===progress.total?'아래에서 한 문제를 골라 첫 풀이를 시작하세요.':`기록 없음 ${progress.unstarted}문제 · 답 확인 기록을 보며 이어서 풀어 보세요.`;
 for(const p of progress.problems){const badge=$(`[data-practice-state="${p.id}"]`);if(badge){badge.textContent=labels[p.status];badge.dataset.status=p.status;}}
}
function renderHistory(pageStart){
 const count=24,indices=visibleRowIndices(state),total=indices.length,activePosition=indices.indexOf(state.active);
 if(pageStart!==undefined)historyStart=Math.max(0,pageStart>=total?pageStart-count:pageStart);
 else if(historyStart===null||activePosition<historyStart||activePosition>=historyStart+count)historyStart=Math.max(0,activePosition-count+1);
 const end=Math.min(total,historyStart+count);
 $('[data-work-rows]').innerHTML=indices.slice(historyStart,end).map(i=>{const r=state.rows[i];return `<article class="work-row${i===state.active?' is-current':''}"><div class="work-row-number">${i+1}</div><div class="work-row-content"><div class="work-row-title"><span>${esc(r.title||'수식')}</span>${isManualRow(r)?'<small class="work-manual-status">직접 입력 · 동치 미확인</small>':''}${i===state.active?'<small>현재 식</small>':''}</div><button class="work-row-math" data-work-row="${i}" aria-label="${i+1}번째 수식에서 계속">${rowMath(r)}</button><p>${esc(r.explanation||'직접 작성한 수식입니다.')}</p>${r.note?`<div class="work-personal-note"><small>내 설명 · 저장됨 · 수학적 검증 안 됨</small><p>${esc(r.note)}</p></div>`:''}<details class="work-row-menu"><summary aria-label="${i+1}번째 줄 메뉴">줄 메뉴</summary><div><button class="btn small" data-note-edit="${i}">${r.note?'내 설명 편집':'내 설명 쓰기'}</button><button class="btn small" data-row-remove="${i}"${i===state.active?' disabled title="현재 식은 유지됩니다."':''}>이 수식 삭제</button></div></details>${r.conditions?.length?`<div class="work-conditions">조건: ${esc(r.conditions.join(' · '))}</div>`:''}${r.pendingCases?.length?`<div class="work-case-note">별도 확인: ${esc(r.pendingCases.map(c=>c.condition).join(' · '))}</div>`:''}${Object.keys(r.bindings||{}).length?`<small class="work-row-bindings">${esc(Object.entries(r.bindings).map(([n,v])=>`${n} := ${v}`).join(' · '))}</small>`:''}</div></article>`;}).join('');
 $('[data-history-pages]').innerHTML=total>count?`<button data-history-page="${Math.max(0,historyStart-count)}"${historyStart?'':' disabled'}>이전 24줄</button><span>${historyStart+1}–${end} / ${total}줄</span><button data-history-page="${historyStart+count}"${end<total?'':' disabled'}>다음 24줄</button>`:'';
}

// Reading position belongs to undo's in-memory UI state, never the saved notebook.
function historyView(index){
 const bottom=$('.direct-dock')?.getBoundingClientRect().top??window.innerHeight;
 const anchors=[...app.querySelectorAll('[data-work-row]')].map(el=>{const rect=el.getBoundingClientRect();return {index:+el.dataset.workRow,top:rect.top,bottom:rect.bottom};}).filter(rect=>rect.bottom>0&&rect.top<bottom);
 return {pageStart:historyStart,index,scrollY:window.scrollY,anchors};
}
function restoreHistoryView(view){
 requestAnimationFrame(()=>{
  const rows=[...app.querySelectorAll('[data-work-row]')],focus=rows.find(el=>+el.dataset.workRow>=view.index)||rows.at(-1);
  const anchor=view.anchors.find(a=>rows.some(el=>+el.dataset.workRow===a.index));
  const target=anchor?rows.find(el=>+el.dataset.workRow===anchor.index):focus,top=anchor?.top??view.anchors.find(a=>a.index===view.index)?.top;
  if(!task)focus?.focus({preventScroll:true});
  const scrollY=target&&Number.isFinite(top)?window.scrollY+target.getBoundingClientRect().top-top:view.scrollY;
  if(Number.isFinite(scrollY))window.scrollTo?.({top:scrollY,left:window.scrollX,behavior:'instant'});
 });
}
function openRowRemoval(index){
 const freeInput=retainFreeInput();
 if(!freeInput&&['input','context-board','note','logic','practice','advanced','substitution','balance'].includes(task?.kind)){toast('작성 중인 내용을 먼저 기록하거나 닫은 뒤 수식을 삭제하세요. 초안은 그대로 있습니다.');return;}
 const refs=rowRemovalInfo(book,state,index),row=state.rows[index];task={kind:'remove-row',sheet:state,index,row,view:historyView(index),freeInput};
 showTask('선택한 수식 삭제',`<p>${esc(state===book?'본식':state.name)} · ${index+1}번째 줄</p><div class="work-law-preview">${rowMath(row)}</div><p>선택한 수식만 풀이 목록에서 숨깁니다. 실행 취소 또는 ‘삭제한 수식’에서 복구할 수 있습니다.</p><p class="work-tip">원본 기록은 보관합니다. ${refs.children}개 풀이 줄·${refs.auxiliary}개 보조 식의 참조와 현재 식은 유지합니다.</p>`,`<button class="primary" data-row-remove-confirm>이 수식 삭제</button>`,true);
}
function openAuxiliaryRemoval(){
 if(!isAux())return;
 task={kind:'remove-auxiliary',sheet:state};
 showTask('보조 식 전체 삭제',`<p>${esc(state.name)} · 보관 중인 ${state.rows.length}줄 전체를 삭제합니다.</p><p>본식의 현재 줄과 다른 보조 식은 유지합니다. 한 줄만 정리하려면 줄 메뉴의 ‘이 수식 삭제’를 사용하세요.</p><p class="work-tip">새로고침 전에는 ‘풀이 관리 → 실행 취소’로 되돌릴 수 있습니다. 보조 식 전체는 ‘삭제한 수식’에 남지 않습니다.</p>`,`<button class="primary" data-aux-remove-confirm>이 보조 식 전체 삭제</button>`,true);
}
function confirmAuxiliaryRemoval(){
 if(task?.kind!=='remove-auxiliary'||task.sheet!==state||!book.auxiliary.includes(state))return;
 const sheet=state,auxiliary=book.auxiliary,previousHistory=history.slice();checkpoint();
 book.auxiliary=auxiliary.filter(a=>a!==sheet);state=book;
 if(!save()){book.auxiliary=auxiliary;state=sheet;book.activeAuxId=sheet.id;history=previousHistory;throw Error('삭제 상태를 저장하지 못했습니다. 보조 식은 그대로 유지됩니다.');}
 activeAuxId=null;historyStart=null;selectionView=null;render();toast('보조 식을 삭제했습니다. 새로고침 전 풀이 관리에서 실행 취소할 수 있습니다.');
}
function confirmRowRemoval(){
 if(task?.kind!=='remove-row'||task.sheet!==state||state.rows[task.index]!==task.row)return;
 rowRemovalInfo(book,state,task.index);if(!storageCurrent())throw Error(STORAGE_CHANGED);const {row,view,freeInput}=task,priorArchived=row.archived,priorSaveFailed=saveFailed,priorActiveAux=book.activeAuxId,snapshot=JSON.stringify(book);row.archived=true;
 if(!save()){if(priorArchived===undefined)delete row.archived;else row.archived=priorArchived;book.activeAuxId=priorActiveAux;saveFailed=priorSaveFailed;storageNotice();throw Error(storageConflict?STORAGE_CHANGED:'삭제 상태를 저장하지 못했습니다. 원래 수식은 유지됩니다.');}
 history.push({book:snapshot,view});if(history.length>30)history.shift();
 render(view);resumeFreeInput(freeInput);toast('수식을 목록에서 삭제했습니다. 풀이 관리에서 실행 취소할 수 있습니다.');
}
function openDeletedRows(){
 task={kind:'deleted-rows',sheet:state};const rows=state.rows.flatMap((row,index)=>row.archived?[{row,index}]:[]);
 showTask('삭제한 수식',`<p>${esc(state===book?'본식':state.name)} · 원본과 참조를 보관 중입니다.</p>${rows.length?rows.map(({row,index})=>`<article class="work-deleted-row"><span>${index+1}번째 줄</span><div>${rowMath(row)}</div><button data-row-restore="${index}">복구</button></article>`).join(''):'<p>삭제한 수식이 없습니다.</p>'}<p class="work-tip">새로고침 후에도 여기에서 복구할 수 있으며 백업에도 포함됩니다. 보관된 원본은 300줄 한도에 포함됩니다.</p>`,'',true);
}
function restoreDeletedRow(index){
 if(task?.kind!=='deleted-rows'||task.sheet!==state||!state.rows[index]?.archived)return;
 if(!storageCurrent())throw Error(STORAGE_CHANGED);const row=state.rows[index],priorSaveFailed=saveFailed,priorActiveAux=book.activeAuxId,snapshot=JSON.stringify(book);delete row.archived;
 if(!save()){row.archived=true;book.activeAuxId=priorActiveAux;saveFailed=priorSaveFailed;storageNotice();throw Error(storageConflict?STORAGE_CHANGED:'복구 상태를 저장하지 못했습니다. 다시 시도해 주세요.');}
 history.push({book:snapshot,view:null});if(history.length>30)history.shift();
 historyStart=null;render();toast('원래 위치에 수식을 복구했습니다.');
}

function openNote(){task={kind:'note',row:current(),rowIndex:state.active};showTask('내 설명 편집',`<label>풀이 설명<textarea data-note-draft maxlength="4000" rows="7" placeholder="가정, 정의, 계산 이유와 결론을 자유롭게 적으세요.">${esc(current().note||'')}</textarea></label><p class="work-tip">사용한 조건과 계산 이유를 적어 보세요. 설명은 자동 검증하지 않습니다. 돌아가기를 누르면 이번 편집을 취소합니다.</p>`,`<button class="primary" data-note-save>설명 저장</button>`);}
function guardFoldedNote(next,edit=false){
 if(task?.kind!=='note'||!taskCollapsed)return false;
 const field=$('[data-note-draft]');
 if(next===task.rowIndex){if(edit){toggleTools();field?.focus({preventScroll:true});}return true;}
 if(field&&field.value!==(task.row.note||'')){preserveWritingTask();return true;}
 return false;
}
function saveNote(){if(task?.kind!=='note'||task.row!==current())throw Error('현재 줄이 바뀌었습니다. 설명을 다시 선택하세요.');if(!storageCurrent())throw Error(STORAGE_CHANGED);const r=current(),old=r.note,priorSaveFailed=saveFailed,priorActiveAux=book.activeAuxId,snapshot=JSON.stringify(book);r.note=$('[data-note-draft]').value.slice(0,4000);if(!save()){r.note=old;book.activeAuxId=priorActiveAux;saveFailed=priorSaveFailed;storageNotice();throw Error(storageConflict?STORAGE_CHANGED:'설명을 저장하지 못했습니다. 작성 내용은 이 창에 남아 있습니다. 같은 버튼으로 다시 시도하세요.');}history.push({book:snapshot,view:null});if(history.length>30)history.shift();render();toast('설명을 저장했습니다.');}
function logicContext(r){return `<section class="work-logic"><h3>조건·정의의 기호 표기</h3>${(r.logicStatements||[]).map((v,i)=>`<article><small>${esc(logicRoleLabel(v.kind))} · 직접 기록 · 검증 안 됨</small><p>정의역: ${esc(v.domain)}</p><p class="work-logic-formula">${esc(v.formula)}</p><p><small>기록된 뜻 · 미검증</small><br>${esc(v.meaning)}</p><button class="btn small" data-logic-edit="${i}">편집</button><button class="btn small" data-logic-remove="${i}">기록 삭제</button></article>`).join('')}<button class="btn small" data-logic-open>＋ 기호·정의 추가</button><p class="work-tip">정의역·명제·뜻을 함께 기록하세요. 참·거짓은 근거와 반례로 직접 확인합니다.</p></section>`;}
function openLogic(index=null,board=null){task={kind:'logic',index,row:current(),board};showTask('조건·정의 기호 표기',`${board?'<p class="work-tip">보드 초안에 반영합니다. 조건 메모의 원문은 그대로 보존됩니다.</p>':''}<p class="work-tip"><a href="/learn/quantifiers/" target="_blank" rel="noopener" data-logic-lesson>모든/어떤·부정의 뜻 · 해설 새 탭</a></p><label>입력 종류<select data-logic-kind><option selected>가정</option><option>정의</option><option>주장</option></select></label><div class="work-logic-templates">${LOGIC_TEMPLATES.map(p=>`<button data-logic-template="${p.id}">${esc(p.title)}</button>`).join('')}</div><label>입력 방법<select data-logic-method><option value="quantified" selected>양화사 조립</option><option value="direct">전체 기호 직접 표기</option></select></label><p class="work-tip" data-logic-edit-note hidden></p><div data-logic-bindings>${[0,1,2].map((i)=>`<div class="work-logic-binding"><select aria-label="${i+1}번째 양화사" data-logic-quantifier="${i}"><option value=""${i!==0?' selected':''}>사용 안 함</option><option value="∀"${i===0?' selected':''}>∀ 모든</option><option value="∃">∃ 존재</option></select><input data-logic-variable="${i}" aria-describedby="logic-binding-guide" aria-label="${i+1}번째 변수" maxlength="5" value="${['x','y','z'][i]}"><select data-logic-domain="${i}" aria-label="${i+1}번째 정의역">${Object.entries(LOGIC_DOMAINS).map(([key,[symbol,name]])=>`<option value="${key}"${key==='R'?' selected':''}>${symbol} ${name}</option>`).join('')}</select></div>`).join('')}<p id="logic-binding-guide" data-logic-binding-guide class="work-tip" role="status">결속 변수를 바꿔도 명제·자연어 뜻은 자동 변경되지 않습니다. 범위를 직접 확인하세요. theta와 θ는 같은 변수입니다.</p></div><label>정의역·나머지 기호의 뜻<input data-logic-field data-logic-parameters maxlength="1000" placeholder="직접 표기에서는 모든 변수의 정의역을 적으세요."></label><label><span data-logic-predicate-label>양화 범위 안의 명제</span><textarea data-logic-field data-logic-predicate maxlength="1000" rows="2" placeholder="예: x² ≥ 0"></textarea></label><div class="work-logic-templates" aria-label="논리 기호">${['¬','∧','∨','⇒','⇔','∈','≠','≤','≥','(',')'].map(symbol=>`<button data-logic-symbol="${symbol}">${symbol}</button>`).join('')}</div><label>명제의 자연어 뜻<textarea data-logic-field data-logic-meaning maxlength="1000" rows="2" placeholder="예: x의 제곱은 0 이상입니다."></textarea></label><div data-logic-preview class="work-logic-preview" role="status"></div><p class="work-tip">조립은 양화사의 순서와 괄호 범위를 보존합니다. 자유변수·술어의 의미와 명제의 참·거짓은 자동 검사하지 않습니다. 빠진 기호의 정의역을 직접 밝혀 주세요.</p>`,`<button class="primary" data-logic-save>${board?'보드 초안에 반영':'기호 기록 저장'}</button>`);task.logicMethod='quantified';if(index!==null){const v=(board?.context||current()).logicStatements[index],draft=logicEditorDraft(v);task.assembledLogic=draft.method==='quantified'?v:null;const role=$('[data-logic-kind]');if(logicRoleLabel(v.kind)==='종류 미지정'){role.insertAdjacentHTML('afterbegin','<option value="">종류 미지정</option>');role.value='';}else role.value=v.kind;setLogicDraft(draft);}task.initialLogicForm=logicFormSnapshot();previewLogic();}
function logicFormSnapshot(){return JSON.stringify([...app.querySelectorAll('[data-logic-kind],[data-logic-method],[data-logic-parameters],[data-logic-predicate],[data-logic-meaning],[data-logic-quantifier],[data-logic-variable],[data-logic-domain]')].map(field=>field.value));}
function fillLogicTemplate(p){
 if(task?.kind!=='logic'||!p)return;
 const kind=['factor','log'].includes(p.id)?'정의':p.id==='real'?'가정':'주장';
 if($('[data-logic-kind]').value===kind&&$('[data-logic-method]').value==='direct'&&$('[data-logic-parameters]').value===p.domain&&$('[data-logic-predicate]').value===p.formula&&$('[data-logic-meaning]').value===p.meaning)return;
 if((task.index!==null||logicFormSnapshot()!==task.initialLogicForm||task.assembledLogic||task.emptyQuantifierDraft)&&!window.confirm('현재 기호 기록의 입력 내용이 예제로 바뀝니다. 예제로 채울까요?'))return;
 $('[data-logic-kind]').value=kind;task.assembledLogic=null;setLogicDraft({method:'direct',parameters:p.domain,predicate:p.formula,meaning:p.meaning});previewLogic();
}
function readLogic(method=$('[data-logic-method]').value){const predicate=$('[data-logic-predicate]').value,meaning=$('[data-logic-meaning]').value,parameters=$('[data-logic-parameters]').value;if(method==='direct'){
 const original=task.index!==null?(task.board?.context||task.row).logicStatements[task.index]:null;
 // Retain exact matching structure when only the notation view changed.
 for(const source of [original,task.assembledLogic])if(source&&parameters===source.domain&&predicate===source.formula&&meaning===source.meaning)return JSON.parse(JSON.stringify(source));
 return logicStatement(parameters,predicate,meaning);
}return quantifiedStatement([0,1,2].map(i=>({quantifier:$(`[data-logic-quantifier="${i}"]`).value,variable:$(`[data-logic-variable="${i}"]`).value.trim(),domain:$(`[data-logic-domain="${i}"]`).value})),predicate,meaning,parameters);}
function setLogicDraft(draft){
 $('[data-logic-method]').value=draft.method;task.logicMethod=draft.method;
 $('[data-logic-parameters]').value=draft.parameters;$('[data-logic-predicate]').value=draft.predicate;$('[data-logic-meaning]').value=draft.meaning;
 if(draft.method==='quantified')for(let i=0;i<3;i++){const b=draft.bindings[i];$(`[data-logic-quantifier="${i}"]`).value=b?.quantifier||'';if(b){$(`[data-logic-variable="${i}"]`).value=b.variable;$(`[data-logic-domain="${i}"]`).value=b.domain;}}
 const note=$('[data-logic-edit-note]');note.hidden=false;note.textContent=draft.method==='quantified'?'양화사 순서·변수·정의역을 확인하며 편집하세요.':'원문을 직접 편집합니다. 직접 쓴 표기를 자동으로 조립식으로 바꾸지 않습니다.';
 if(draft.method==='direct'&&task.index!==null&&!task.assembledLogic)note.textContent='이 입력은 구조 편집으로 복원할 수 없어요. 원문을 그대로 표시했으니 직접 편집해 주세요. 수학적 오류를 뜻하지는 않습니다.';
}
function changeLogicMethod(){
 const method=$('[data-logic-method]').value;if(method===task.logicMethod){previewLogic();return;}
 if(method==='direct'){
  try{if(['parameters','predicate','meaning'].every(key=>!$(`[data-logic-${key}]`).value.trim())){task.emptyQuantifierDraft=[0,1,2].map(i=>({quantifier:$(`[data-logic-quantifier="${i}"]`).value,variable:$(`[data-logic-variable="${i}"]`).value,domain:$(`[data-logic-domain="${i}"]`).value}));setLogicDraft({method,parameters:'',predicate:'',meaning:''});}else{const v=readLogic('quantified');task.assembledLogic=v;setLogicDraft({method,parameters:v.domain,predicate:v.formula,meaning:v.meaning});}}
  catch{$('[data-logic-method]').value=task.logicMethod;toast('조립 내용을 완성한 뒤 전체 기호로 바꿔 주세요.');}
 }else{
  const source={...task.assembledLogic,domain:$('[data-logic-parameters]').value,formula:$('[data-logic-predicate]').value,meaning:$('[data-logic-meaning]').value};
  const draft=logicEditorDraft(source);
  if(draft.method==='quantified')setLogicDraft(draft);
  else if(!source.domain.trim()&&!source.formula.trim()&&!source.meaning.trim())setLogicDraft({method:'quantified',bindings:task.emptyQuantifierDraft||[{quantifier:'∀',variable:'x',domain:'R'}],parameters:'',predicate:'',meaning:''});
  else{$('[data-logic-method]').value=task.logicMethod;toast('직접 입력한 원문은 자동으로 조립식으로 바꾸지 않습니다.');}
 }
 previewLogic();
}
function previewPracticeAnswer(){
 if(task?.kind!=='practice')return;task.answer=$('[data-practice-answer]').value;
 const row=current(),stale=practiceNeedsReview(row.practiceFeedback),feedback=!stale&&task.answer===(row.practiceAnswer||'')?row.practiceFeedback:null,el=$('[data-practice-feedback]');
 const message=feedback?.message||(task.answer.trim()?`아직 확인하지 않은 답입니다. ${stale?'다시 확인':'답 확인'}을 눌러 주세요.`:'답을 먼저 입력하세요.'),status=feedback?.status||'unverified',reason=feedback?.reason||(!feedback?'unchecked':'');
 if(el.textContent!==message)el.textContent=message;if(el.dataset.status!==status)el.dataset.status=status;if(el.dataset.reason!==reason)el.dataset.reason=reason;
 const review=$('[data-practice-review-container]'),markup=practiceReviewNotice(row);if(review.practiceReviewMarkup!==markup){review.innerHTML=markup;review.practiceReviewMarkup=markup;}
 const check=$('[data-practice-check]'),next=$('.work-task-navigation [data-practice-next]'),complete=feedback?.status==='correct'&&hasCurrentCorrectAnswer(row);
 check.textContent=stale?'다시 확인':'답 확인';check.disabled=!task.answer.trim();check.hidden=Boolean(complete);next.hidden=!complete;
 if(complete&&document.activeElement===check)next.focus({preventScroll:true});measureTask();
}
function practiceReviewNotice(row){
 if(!practiceNeedsReview(row.practiceFeedback))return '';
 const label={correct:'정답',incorrect:'오답',unverified:'미검증'}[row.practiceFeedback.status]||'판정';
 return `<aside class="work-practice-review" data-practice-review role="status"><strong>재확인 필요</strong><p>저장된 판정의 검사 기준이 없거나 현재 기준과 다릅니다. 기존 답과 판정은 그대로 보관했습니다. 답 확인창에서 ‘다시 확인’을 누를 때만 새로 판정합니다.</p><details><summary>이전 판정 기록 보기</summary><p>이전 답: ${esc(row.practiceAnswer||'입력 없음')}</p><p>이전 결과 · ${label}: ${esc(row.practiceFeedback.message)}</p></details></aside>`;
}
function previewLogic(){if(task?.kind!=='logic')return;const direct=$('[data-logic-method]').value==='direct';$('[data-logic-bindings]').hidden=direct;$('[data-logic-predicate-label]').textContent=direct?'전체 기호 표기':'양화 범위 안의 명제';try{const v=readLogic();$('[data-logic-preview]').innerHTML=`<small>${esc(logicRoleLabel($('[data-logic-kind]').value))} 표기 · 참·거짓 미검증</small><p class="work-logic-formula">${esc(v.formula)}</p><p>${esc(v.meaning)}</p>`;$('[data-logic-save]').disabled=false;}catch(e){$('[data-logic-preview]').textContent=e.message;$('[data-logic-save]').disabled=true;}measureTask();}
function guidedExampleContent(p){
 const hintNote=p.hintNote??'치환을 쓰려면 정의를 저장한 뒤 치환 목록에서 적용하세요. 원래 식은 이전 줄에 남습니다.',answerNote=p.answerNote??'일반해 집합의 동치와 해의 누락은 자동 채점하지 않습니다. 유한 개 값을 대입한 확인은 일반해의 증명이 아닙니다.';
 return `<div class="work-example-equation">${directMath(p.value)}</div><p class="work-example-condition">${esc(p.condition)}</p><p>${esc(p.goal)}</p><details data-example-hints><summary>${esc(p.hintLabel||'힌트 · 치환 안내')}</summary>${p.hints.map(h=>`<p>${esc(h)}</p>`).join('')}<details data-example-final-hint><summary>${esc(p.finalHintLabel||'마지막 확인 힌트')}</summary><p>${esc(p.confirmation)}</p></details>${hintNote?`<p>${esc(hintNote)}</p>`:''}</details><details data-example-answers><summary>${esc(p.answerLabel||'정답 비교 안내 · 직접 확인')}</summary>${p.answers.map(a=>`<p class="work-example-answer">${esc(a)}</p>`).join('')}<p>${esc(p.comparison)}</p><p>${esc(answerNote)}</p></details>${p.support?`<details data-example-support><summary>지금 지원하는 부등식 범위</summary>${p.support.map(s=>`<p>${esc(s)}</p>`).join('')}</details>`:''}${lessonSummary(p.lesson)}`;
}
function openGuidedExample(p){
 if(preserveWritingTask())return;
 if($('[data-direct-input]')){toast('작성 중인 변형을 먼저 적용하거나 닫아 주세요. 초안은 그대로 있습니다.');return;}
 task={kind:'guided-example',exampleId:p.id};showTask(p.title,`<div class="work-guided-example"><p>원식과 조건을 확인하고 시작하세요. 힌트를 따라 풀거나 정답을 펼쳐 비교할 수 있습니다. 이전 풀이는 그대로 남습니다.</p>${guidedExampleContent(p)}</div>`,`<button class="primary" data-guided-start="${p.id}">이 예제로 새 풀이 시작</button>`,true);
}
function startGuidedExample(id){
 if(task?.kind!=='guided-example'||task.exampleId!==id)return;const p=WORK_EXAMPLES.find(p=>p.guided&&p.id===id);if(!p)return;
 const origin=originSnapshot({value:tidyMath(p.value),condition:p.condition,exampleId:p.id});
 const row={...originSnapshot(origin),origin,startNew:true,title:p.title,explanation:'주어진 원식과 조건에서 독립된 풀이를 시작했습니다. '+p.goal,note:'',practiceAnswer:'',practiceFeedback:null};
 startIndependentSolution(row,false);
}
function renderGuidedExample(){
 const p=WORK_EXAMPLES.find(p=>p.guided&&p.id===current().exampleId);$('[data-example-panel]').innerHTML=p?`<section class="work-guided-example"><header><strong>${esc(p.title)}</strong><small>${esc(p.panelLabel||'일반해 직접 확인')}</small></header>${guidedExampleContent(p)}<button class="btn small" data-context-board>조건·치환 보드 열기</button></section>`:'';
}

function lessonSummary(lesson){return lesson?`<details class="work-practice-lesson"><summary>연결된 해설 요약</summary><p>${esc(lesson.summary)}</p><a href="${esc(lesson.path)}" target="_blank" rel="noopener">${esc(lesson.title)} · 새 탭</a></details>`:'';}
function practiceLesson(id){return lessonSummary(PRACTICE_LESSONS[id]);}
function openPracticePreview(id){
 const p=PRACTICE_PROBLEMS.find(p=>p.id===id);if(!p||preserveWritingTask())return;
 if($('[data-direct-input]')){toast('작성 중인 변형을 먼저 적용하거나 닫아 주세요. 초안은 그대로 있습니다.');return;}
 task={kind:'practice-preview',practiceId:p.id};
 showTask(p.title,`<div data-practice-preview-content><small>${esc(p.topic)} · 문제 미리보기</small><div>${directMath(p.value)}</div><p>주어진 조건: ${esc(p.condition)}</p><p>${esc(p.prompt)}</p><p class="work-tip">원식과 조건을 확인하세요. ‘이 연습 시작’을 눌러야 새 풀이 기록을 추가합니다. 이전 풀이는 그대로 남습니다.</p></div>`,`<button class="primary" data-practice-start="${p.id}">이 연습 시작</button>`,true);
}
function practiceGuidance(p){
 const g=p.learning;if(!g)return '';
 return `<div data-practice-guidance><p class="work-tip">난도: ${esc(g.level)}<br>선행 개념: ${esc(g.prerequisites)}</p><details data-practice-hint><summary>힌트 보기</summary><p>${esc(g.hint)}</p></details><details data-practice-solution><summary>단계별 해설 · 정답 포함</summary><ol>${g.steps.map(s=>`<li><div>${directMath(s.value)}</div><p>${esc(s.reason)}</p></li>`).join('')}</ol><p>${esc(g.check)}</p><small>자신의 풀이와 이유를 비교하세요. 중간 단계는 자동 검사하지 않습니다.</small></details></div>`;
}
function openPracticeFollowups(){
 const p=currentPractice();if(!p||!hasCurrentCorrectAnswer(current()))return;
 if(task?.kind==='practice'){
  if($('[data-practice-answer]').value!==current().practiceAnswer){toast('바꾼 답을 먼저 확인하거나 닫아 주세요. 초안은 그대로 있습니다.');return;}
 }else if(preserveWritingTask())return;
 const choices=practiceFollowups(book.rows,p.id),labels={new:'아직 시작하지 않은 문제',unfinished:'답 확인을 마치지 않은 기록',review:'기준 재확인이 필요한 기록',incorrect:'오답 기록 다시 보기'};
 clearTimeout(toastTimer);const notice=document.querySelector('#toast');if(notice){notice.hidden=true;notice.textContent='';}
 task={kind:'practice-followup',practiceId:p.id};
 showTask('다음 연습 선택',`<p>${esc(p.topic)}에서 이어서 풀 문제를 직접 고르세요.</p><div class="work-practice-followups">${choices.map(c=>`<button ${c.rowIndex===null?`data-practice-preview="${c.problem.id}"`:`data-practice-resume="${c.rowIndex}"`}><small>${labels[c.kind]}</small><strong>${esc(c.problem.title)}</strong><span>${c.rowIndex===null?'문제 미리보기':`본식 ${c.rowIndex+1}번째 줄에서 계속`}</span></button>`).join('')}</div><p class="work-tip">${choices.length?'저장된 정답이 없는 문제에서 골랐습니다.':'같은 주제의 다른 문제에는 저장된 정답이 있습니다.'} 현재 기준의 본식 기록을 참고하며, 숙련도를 판정하지 않습니다. 기존 풀이와 조건·치환은 그대로 남습니다.</p><button class="btn" data-practice-list-open>전체 문제 목록 보기</button>`,'');
}
function resumePractice(index){
 if(task?.kind!=='practice-followup'||preserveWritingTask())return;
 if(!practiceFollowups(book.rows,task.practiceId).some(c=>c.rowIndex===index))return;
 const previous=book.active;book.active=index;
 if(!save()){book.active=previous;throw Error('선택한 기록을 열지 못했습니다. 저장 상태를 확인한 뒤 다시 시도해 주세요.');}
 selectionView=null;historyStart=null;render();openPracticeAnswer();
}
function renderPractice(){const p=currentPractice();$('[data-practice-panel]').innerHTML=p?`<section class="work-practice"><small>${esc(p.topic)} · 연습문제</small><h2>${esc(p.title)}</h2><p>${esc(p.prompt)}</p><div>${directMath(p.value)}</div><p>주어진 조건: ${esc(p.condition)}</p>${practiceGuidance(p)}${practiceLesson(p.id)}<button class="btn" data-practice-open>답 입력·확인</button>${hasCurrentCorrectAnswer(current())?'<button class="btn" data-practice-next>다음 연습 선택</button>':''}${practiceNeedsReview(current().practiceFeedback)?practiceReviewNotice(current()):current().practiceFeedback?`<p data-status="${esc(current().practiceFeedback.status)}" data-reason="${esc(current().practiceFeedback.reason||'')}">${esc(current().practiceFeedback.message)}</p>`:''}<small>답 확인으로 최종 답을 비교하고, 중간 단계는 해설과 대조해 보세요.</small></section>`:'';}
function openPracticeAnswer(){const p=currentPractice();if(!p)return;if(task?.kind==='practice'){if(taskCollapsed)toggleTools();$('[data-practice-answer]')?.focus({preventScroll:true});return;}if(preserveWritingTask())return;task={kind:'practice',answer:current().practiceAnswer||'',systemKeyboard:false};showTask('연습문제 · 최종 답 확인',`<div data-practice-review-container></div><div class="work-law-preview"><small>원래 문제</small><div>${directMath(p.value)}</div></div><p>${esc(p.prompt)}</p><p class="work-tip">원래 조건: ${esc(p.condition)}</p>${practiceGuidance(p)}<p id="practice-answer-guide" data-practice-answer-guide class="work-tip">${esc(practiceAnswerGuide(p))}<br>최종 답을 입력해야 확인할 수 있습니다. 답은 함수 계산까지 마친 값으로 적으세요. sqrt·log·ln·sin 등이 남은 함수식은 미검증으로 표시됩니다.</p><div class="work-expression-entry"><label class="work-input-label" for="practice-answer">최종 답</label><div><input id="practice-answer" data-practice-answer aria-required="true" aria-describedby="practice-answer-guide" inputmode="none" maxlength="600" value="${esc(task.answer)}" placeholder="${p.answerForm==='integer'?'계산을 마친 정수':p.kind==='roots'?'여러 해는 쉼표로 구분':'식 또는 정확한 값'}"><button type="button" data-practice-keyboard aria-pressed="false">기기 자판</button></div></div><div data-practice-pad>${inputPad('practice','number',true)}</div><p data-practice-feedback role="status"></p><p class="work-tip">답 확인은 최종 답을 비교합니다. 풀이 서술과 중간 단계는 직접 검토하세요. 지원 밖 입력은 미검증으로 표시됩니다.</p>`,`<button class="primary" data-practice-check>답 확인</button><button class="primary" data-practice-next hidden>다음 연습 선택</button>`);setInputKeyboard($('[data-practice-answer]'),false,window.matchMedia?.('(pointer: coarse)').matches||false);previewPracticeAnswer();}

function categoryTabs(groups,active,type){return `<div class="operation-categories" role="tablist" aria-label="${type==='expression'?'변형':'양변조작'} 세부 분류">${groups.map(g=>`<button role="tab" data-operation-group="${g.id}" aria-selected="${g.id===active}">${g.label}</button>`).join('')}</div>`;}
function showOperations(view){
 selectionView=view;operationPage=view.selected.length||view.scoped?'expression':'equation';
 if(view.inequality){$('[data-operation-title]').textContent='부등식 양변조작';task={kind:'inequality-menu',raw:current().value};$('[data-operation-content]').innerHTML=`<p class="work-tip">${REAL_INEQUALITY_SCOPE}인 범위에서 적용합니다. 같은 다항식을 더하기·빼기, 0이 아닌 유리수 상수로 곱하기·나누기를 지원합니다.</p><div class="work-transform-actions work-balance-actions" data-action-count="4">${BALANCE_GROUPS[0].modes.map(([id,label])=>`<button data-equation-mode="${id}">${label}</button>`).join('')}</div>`;editor.resize();return;}
 $('[data-operation-title]').textContent=operationPage==='expression'?'항 변형':'양변조작';
 if(operationPage==='expression'){
  if(!view.selected.length&&!view.scoped){task=null;$('[data-operation-content]').innerHTML='<p class="work-tip">변형할 항을 누르세요. 여러 항을 함께 고를 수 있습니다.</p>';return;}
  openLaws(view.ctx);
 }else{
  if(!view.equation){task=null;$('[data-operation-content]').innerHTML='<p class="work-tip">양변조작은 =가 있는 식에서 사용할 수 있습니다. 위의 항을 누르면 변형 도구가 바로 나옵니다.</p>';return;}
  showEquationPage();
 }
 editor.resize();
}
function showEquationPage(){
 const category=operationGroup.equation,group=BALANCE_GROUPS.find(g=>g.id===category),raw=current().value;
 task={kind:'equation-menu',raw,category,ctx:{resultFor:v=>v},laws:[],lawIndex:null};
 if(category==='laws')try{task.laws=lawCandidates(raw);}catch{}
 $('[data-operation-content]').innerHTML=categoryTabs(BALANCE_GROUPS,category,'equation')+(category==='laws'?lawList(task.laws):`<div class="work-transform-actions work-balance-actions" data-action-count="${group.modes.length}">${group.modes.map(([id,label])=>`<button data-equation-mode="${id}">${label}</button>`).join('')}</div>`)+(category==='laws'&&!task.laws.length?'<p class="work-tip">이 등식에 바로 적용할 지수·로그 법칙이 없습니다. 양변 계산이나 이항·정리를 선택하세요.</p>':'');
 editor.resize();
}
function mountDock(){const r=current();if(r.displayLatex){mountStructuredDock();return;}editor.mount($('[data-work-dock]'),{raw:r.value,expanded:dockExpanded,inputLabel:currentPractice()?'풀이 줄 추가':'새 줄 쓰기',compactInputLabel:currentPractice()?'풀이 줄':'새 줄',inputDescription:currentPractice()?'이 문제의 풀이 줄 추가':'현재 풀이에 새 줄 쓰기',rowIndex:state.active,label:`${isAux()?state.name+' · ':''}${state.active+1}번째 줄에서 계속`,problem:{binding:r.bindings?.t,excluded:r.excluded||[],expression:r.value},canUndo:!!history.length,canReset:!state.entry&&canReset(),canPrevious:adjacentRowIndex(state,-1)>=0,canNext:adjacentRowIndex(state,1)>=0});}
function context(){const r=current(),bindings=r.bindings||{};let candidates=[];try{candidates=substitutionCandidates(r.value);}catch{}
 const bindingList=Object.keys(bindings).length?`<div class="work-binding-list" role="list" aria-label="선택한 풀이 줄의 치환 정의">${Object.entries(bindings).map(([n,v])=>`<div role="listitem"><span class="work-binding-value" tabindex="0" role="group" aria-label="치환 정의 ${esc(n)} := ${esc(v)}"><span aria-hidden="true">${esc(n)} := ${directMath(v)}</span></span><button class="btn small" data-binding-apply="${n}">적용</button><button class="btn small" data-binding-restore="${n}">복원</button></div>`).join('')}</div>`:'';
 $('[data-work-context]').innerHTML=`<details class="work-context"><summary aria-label="선택한 풀이 줄의 조건과 치환 정의"><span class="work-binding-summary">${Object.keys(bindings).length?Object.entries(bindings).map(([n,v])=>`<span tabindex="-1">${esc(n)} := ${directMath(v)}</span>`).join(''):'조건 · 치환'}</span><small>${Object.keys(bindings).length?'정의 확인':'펼치기'} ⌄</small></summary><div class="work-context-body"><p>적용 대상: ${esc(isAux()?state.name:'본식')} · ${state.active+1}번째 줄</p>${bindingList}<button class="btn small" data-context-board>조건·치환 보드</button><label>현재 줄의 조건<textarea data-work-condition maxlength="1000" placeholder="이 줄에 적용할 조건을 입력하세요. 예: x는 실수, x > 0">${esc(r.condition||'')}</textarea></label>${logicContext(r)}${(r.assumptions||[]).length?`<p>변형에 사용한 조건: ${esc(r.assumptions.join(' · '))}</p>`:''}<div class="button-row"><button class="btn small" data-new-binding>＋ 치환 추가</button>${Object.keys(bindings).length?'<button class="btn small" data-restore-all>모두 복원</button>':''}</div>${candidates.length?`<div class="work-sub-candidates"><small>눌러서 치환</small>${candidates.map((c,i)=>`<button data-candidate="${i}">${directMath(c.expression)}</button>`).join('')}</div>`:''}<p>정의는 각 풀이 줄에 보관됩니다. 앞줄의 정의를 바꾸지 않고 계속 쓸 수 있습니다.</p></div></details>`;
 $('[data-work-condition]').onchange=e=>{if(!storageCurrent())return;checkpoint();r.condition=e.target.value;save();const canUndo=history.length>0;$('[data-history-undo]').disabled=!canUndo;const structured=$('[data-structured-undo]');if(structured)structured.disabled=!canUndo;else editor.setCanUndo(canUndo);};
 $('[data-work-context]').onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.matches('[data-logic-open],[data-logic-edit],[data-logic-remove],[data-new-binding],[data-candidate],[data-binding-apply],[data-binding-restore],[data-restore-all]')&&preserveWritingTask())return;try{
  if(hasInequality(r.value)&&['data-new-binding','data-binding-apply','data-binding-restore','data-restore-all'].some(key=>b.hasAttribute(key)))throw Error('부등식 행의 치환 적용·복원은 아직 지원하지 않습니다. 기록한 정의는 보관되며 양변 조작을 사용할 수 있습니다.');
  if(b.hasAttribute('data-logic-open'))openLogic();
  if(b.hasAttribute('data-logic-edit'))openLogic(+b.dataset.logicEdit);
  if(b.hasAttribute('data-logic-remove')){if(!storageCurrent())throw Error(STORAGE_CHANGED);const priorLogic=r.logicStatements,old=priorLogic||[],priorSaveFailed=saveFailed,priorActiveAux=book.activeAuxId,snapshot=JSON.stringify(book);r.logicStatements=old.filter((_,i)=>i!==+b.dataset.logicRemove);if(!save()){if(priorLogic===undefined)delete r.logicStatements;else r.logicStatements=priorLogic;book.activeAuxId=priorActiveAux;saveFailed=priorSaveFailed;storageNotice();throw Error(storageConflict?STORAGE_CHANGED:'삭제 내용을 저장하지 못했습니다. 같은 버튼으로 다시 시도하세요.');}history.push({book:snapshot,view:null});if(history.length>30)history.shift();context();const canUndo=history.length>0;$('[data-history-undo]').disabled=!canUndo;const structured=$('[data-structured-undo]');if(structured)structured.disabled=!canUndo;else editor.setCanUndo(canUndo);}
  if(b.hasAttribute('data-new-binding'))openSubstitution('');
  if(b.hasAttribute('data-candidate'))openSubstitution(candidates[+b.dataset.candidate].expression);
  if(b.hasAttribute('data-binding-apply')||b.hasAttribute('data-binding-restore')){const name=b.dataset.bindingApply||b.dataset.bindingRestore;append([substituteMany(r.value,bindings,name,bindings[name],b.hasAttribute('data-binding-restore')?'restore':'apply')]);}
  if(b.hasAttribute('data-restore-all')){const value=restoreAll(r.value,bindings);if(value===r.value)throw Error('현재 식에 복원할 치환 문자가 없습니다.');append([{value,title:'모든 치환 복원',explanation:'의존하는 정의를 차례로 대입해 원래 문자로 되돌렸습니다. 치환 정의는 기록에 보관됩니다.'}]);}
 }catch(err){toast(err.message);}};
}
function showTask(title,body,footer,independent=false){if(task?.kind!=='png')disposePng();if(!taskReturn)taskReturn={expanded:dockExpanded,focus:taskTrigger||focusTarget(document.activeElement)};taskCollapsed=false;$('[data-work-dock]').hidden=true;const host=$('[data-work-task]');host.hidden=false;host.innerHTML=`<section class="work-task${independent?' work-free-input':''}" aria-label="${esc(title)}"><header><strong>${esc(title)}</strong><button data-task-close aria-label="닫기">×</button></header>${independent?'':`<div class="work-task-source"><small>${isAux()?esc(state.name):'현재 식'}</small><div>${rowMath(current())}</div></div>`}<div class="work-task-body">${body}</div><p class="work-task-error" role="status"></p><nav class="work-task-navigation">${footer}<button data-task-close>${independent?'취소':'돌아가기'}</button>${independent?'':'<button data-task-fold aria-label="식 변형 도구 접기">접기 ↓</button>'}</nav></section>`;for(const field of host.querySelectorAll('input[inputmode="none"],textarea[inputmode="none"]'))mountInputPosition(field);storageNotice();measureTask();}
function measureTask(){requestAnimationFrame(()=>{const el=$('.work-task');if(el&&!$('[data-work-task]').hidden){const h=el.getBoundingClientRect().height;if(h)document.documentElement.style.setProperty('--direct-space',`${h+24}px`);if(task?.kind==='case-result'||['context-board','input'].includes(task?.kind)&&task.systemKeyboard){const field=document.activeElement,body=$('.work-task-body');if(body?.contains(field)&&field.matches('input,textarea')){const f=field.getBoundingClientRect(),b=body.getBoundingClientRect();if(f.bottom>b.bottom)body.scrollTop+=Math.ceil(f.bottom-b.bottom)+2;else if(f.top<b.top)body.scrollTop-=Math.ceil(b.top-f.top)+2;}}}});}
function focusTarget(element){return element?{element,attributes:[...element.attributes].filter(a=>a.name.startsWith('data-')).map(a=>[a.name,a.value])}:null;}
function restoreTaskFocus(target,free,reveal=false){
 const same=target?.element?.isConnected&&!target.element.closest('[hidden]')?target.element:null;
 const replacement=target?.attributes.length?[...app.querySelectorAll('button,input,textarea,select,summary,[tabindex]')].find(el=>!el.disabled&&!el.closest('[hidden]')&&target.attributes.every(([name,value])=>el.getAttribute(name)===value)):null;
 const element=same||replacement||(free?$('[data-free-input]'):$(`[data-work-row="${state.active}"]`));
 element?.focus({preventScroll:true});
 if(reveal&&element){
  element.scrollIntoView?.({block:'center',behavior:'instant'});
  const edge=$('[data-work-dock] .direct-dock')?.getBoundingClientRect().top,bottom=element.getBoundingClientRect().bottom;
  if(Number.isFinite(edge)&&bottom>edge-12)window.scrollBy?.({top:bottom-edge+12,behavior:'instant'});
 }
}
function closeTask(){if(task?.recoverable&&!clearPracticeDraft())return;disposePng();if(task?.kind==='logic'&&task.board){resumeContextBoard(task.board);return;}if(task?.kind==='remove-row'&&task.freeInput){resumeFreeInput(task.freeInput);return;}if(task?.kind==='context-board'&&task.owner){const owner=task.owner;resumeBoardInput(owner);return;}const back=taskReturn,reveal=['copy','png','context-board'].includes(task?.kind),practice=task?.kind==='practice',free=task?.mode==='free'||task?.expressionDraft?.mode==='free';if(task?.kind==='advanced')advancedDrafts[task.entry.type]=task.entry;clearTimeout(taskTimer);task=null;taskCollapsed=false;taskReturn=null;taskTrigger=null;$('[data-work-task]').hidden=true;$('[data-work-task]').innerHTML='';$('[data-work-dock]').hidden=false;dockExpanded=back?.expanded??dockExpanded;if(current().displayLatex)mountStructuredDock();else if(practice)mountDock();else editor.setExpanded(dockExpanded);restoreTaskFocus(back?.focus,free,reveal);}
function restoreDefinitionPeekFocus(){const back=task?.definitionPeek;if(!back)return;delete task.definitionPeek;if(back.field.isConnected){back.field.focus({preventScroll:true});back.field.setSelectionRange?.(back.start,back.end,back.direction);}}
function toggleTools(){
 if(current().displayLatex){if(taskCollapsed){taskCollapsed=false;$('[data-work-dock]').hidden=true;$('[data-work-task]').hidden=false;measureTask();restoreDefinitionPeekFocus();}return;}
 if(taskCollapsed){taskCollapsed=false;dockExpanded=true;$('[data-work-dock]').hidden=true;$('[data-work-task]').hidden=false;measureTask();restoreDefinitionPeekFocus();return;}
 editor.setExpanded(!dockExpanded);
}
function openTools(){disposePng();clearTimeout(taskTimer);task=null;taskCollapsed=false;taskReturn=null;$('[data-work-task]').hidden=true;$('[data-work-task]').innerHTML='';$('[data-work-dock]').hidden=false;editor.open();}
function foldTask(){taskCollapsed=true;$('[data-work-task]').hidden=true;$('[data-work-dock]').hidden=false;if(current().displayLatex)mountStructuredDock();else editor.setExpanded(false);}
function peekCurrentBindings(){
 if(task?.kind!=='context-board'||task.owner)return;
 const field=boardField();task.definitionPeek={field,start:field.selectionStart,end:field.selectionEnd,direction:field.selectionDirection};foldTask();
 const resume=$('[data-work-dock] [data-direct-toggle],[data-work-dock] [data-structured-resume]');if(resume){resume.textContent='초안으로 ↑';resume.setAttribute('aria-label','작성 중인 조건·치환 보드로 돌아가기');}
 $('.work-context').open=true;const value=$('.work-binding-value');value?.focus({preventScroll:true});value?.scrollIntoView({block:'start',behavior:'instant'});
}
function error(message){const el=$('.work-task-error');if(el){if(message){clearTimeout(toastTimer);const notice=document.querySelector('#toast');if(notice){notice.hidden=true;notice.textContent='';}}el.textContent=message;measureTask();}else if(message)toast(message);}
function linkedCase(c){return c.id&&(book.auxiliary||[]).find(a=>a.caseWork?.branchId===c.id&&a.caseWork.condition===c.condition&&a.caseWork.equation===c.equation);}
function caseList(){const cases=current().pendingCases||[];$('[data-work-cases]').innerHTML=cases.length?`<aside class="work-case-list"><strong>놓치지 말아야 할 별도 경우</strong><p>각 경우의 기록과 현재 가지의 해를 함께 확인하세요. 결론 기록은 해의 누락이나 전체 풀이의 검증을 뜻하지 않습니다.</p>${cases.map((c,i)=>{const linked=linkedCase(c);return `<button data-equation-case="${i}">${esc(c.condition)} <span>${linked?.caseWork.result?'결론 기록됨 · 미검증 →':linked?'보조 식 이어 풀기 →':'원래 방정식 확인 →'}</span></button>`;}).join('')}</aside>`:'';}
function openCase(index){
 if(preserveWritingTask())return;if($('[data-direct-input]')){toast('작성 중인 변형을 먼저 적용하거나 닫아 주세요.');return;}
 const c=current().pendingCases?.[index];if(!c)return;const linked=linkedCase(c);task={kind:'case',branch:c,row:current()};
 showTask('0인 경우 따로 확인',`<div class="work-law-preview"><strong>${esc(c.condition)}</strong><div>${directMath(c.equation)}</div>${c.candidate?`<p>확인할 값: ${directMath(c.candidate)}</p>`:''}${c.substitution?`<div>${directMath(c.substitution)}</div>`:''}<p>${esc(c.note)}</p><p>원래 조건: ${esc(c.previousCondition||'별도 조건 없음')}</p></div><p class="work-tip">보조 식에서 조작 전 방정식과 조건으로 이 경우를 풉니다. 결론·이유를 기록한 뒤 시작했던 분기로 돌아올 수 있습니다. 대입 확인과 전체 해의 완전성 검증은 별개입니다.</p>${linked?.caseWork.result?`<p>결론 기록됨 · 수학적 검증 안 됨</p><p>${esc(linked.caseWork.result.conclusion)}</p>`:''}`,`<button class="primary" data-case-continue>${linked?'이 경우의 보조 식 열기':'보조 식에서 이 경우 풀기'}</button>`,true);
}
function continueCase(){
 if(task?.kind!=='case'||task.row!==current())return;const c=task.branch,linked=linkedCase(c);if(linked){switchSheet(linked.id);return;}
 if((book.auxiliary?.length||0)>=20)throw Error('보조 식은 20개까지 저장됩니다. 현재 풀이를 백업해 보관하세요.');
 const source=state,sourceIndex=isAux()?state.sourceIndex:book.active,sequence=(book.auxSequence||0)+1;
 const aux=createAuxiliary(zeroCaseStart(c),sourceIndex,c.equation,`aux-${sequence}`,`별도 경우 ${sequence}`);
 aux.sourceValue=book.rows[sourceIndex].value;aux.caseWork=caseWorkInfo(c,isAux()?state.id:null,state.active);
 aux.rows[0].title='별도 경우: '+c.condition;aux.rows[0].explanation='조작 전 방정식과 조건에서 '+c.condition+'인 경우를 따로 풉니다. 결론과 이유는 직접 기록하며 자동 증명하지 않습니다.';
 const previousHistory=history.slice(),oldSequence=book.auxSequence,oldAuxiliary=book.auxiliary,oldActive=book.activeAuxId,oldId=c.id;checkpoint();
 c.id=aux.caseWork.branchId;book.auxSequence=sequence;book.auxiliary=[...(book.auxiliary||[]),aux];state=aux;
 if(!save()){state=source;book.auxiliary=oldAuxiliary;book.auxSequence=oldSequence;book.activeAuxId=oldActive;if(oldId===undefined)delete c.id;else c.id=oldId;history=previousHistory;throw Error('별도 경우를 저장하지 못했습니다. 원래 풀이와 이 확인창은 유지됩니다. 다시 시도해 주세요.');}
 activeAuxId=aux.id;historyStart=null;selectionView=null;dockExpanded=false;render();$('[data-case-result-open]')?.focus();
}
function caseSource(){const work=state.caseWork;if(!work)return null;const sheet=work.sourceSheet?book.auxiliary?.find(a=>a.id===work.sourceSheet):book,index=work.sourceSheet?work.sourceRow:state.sourceIndex;return sheet?.rows[index]&&!sheet.rows[index].archived?{sheet,index}:null;}
function caseWorkPanel(){const w=state.caseWork;return `<aside class="work-case-work"><strong>별도 경우: ${esc(w.condition)}</strong><p>조작 전 방정식</p><div>${directMath(w.equation)}</div><p data-case-status>${w.result?'결론 기록됨 · 수학적 검증 안 됨':'결론 미기록'}</p>${w.result?`<details><summary>기록한 결론·이유</summary><p class="work-case-text">${esc(w.result.conclusion)}</p><p class="work-case-text">${esc(w.result.reason)}</p></details>`:''}<p class="work-tip">하단 새 줄에서 풀이를 이어 쓰세요. 이 경우의 결론을 기록해도 다른 분기의 해나 전체 해의 누락을 자동 확인하지 않습니다.</p><div class="work-aux-actions"><button data-case-result-open>${w.result?'결론·이유 편집':'결론·이유 기록'}</button><button data-case-return${caseSource()?'':' disabled'}>시작했던 분기로 돌아가기</button>${state.entry?'<button data-advanced-edit>입력 고치기</button>':''}</div>${caseSource()?'':'<p class="work-tip">시작했던 줄이 숨겨졌거나 보조 식이 삭제되어 바로 돌아갈 수 없습니다. 본식·보조 식 탭에서 기록을 확인하세요.</p>'}</aside>`;}
function returnFromCase(){if(preserveWritingTask())return;if($('[data-direct-input]')){toast('작성 중인 변형을 먼저 적용하거나 닫아 주세요.');return;}const target=caseSource();if(!target)return;state=target.sheet;state.active=target.index;activeAuxId=isAux()?state.id:null;historyStart=null;selectionView=null;dockExpanded=false;save();render();$(`[data-work-row="${state.active}"]`)?.scrollIntoView?.({block:'nearest'});}
function openCaseResult(){
 if(!state.caseWork||preserveWritingTask())return;if($('[data-direct-input]')){toast('작성 중인 변형을 먼저 적용하거나 닫아 주세요.');return;}
 const result=state.caseWork.result;task={kind:'case-result',sheet:state};
 showTask('별도 경우의 결론·이유',`<div class="work-case-result"><p>${esc(state.caseWork.condition)}인 경우 · ${esc(state.name)}</p><label>결론<textarea data-case-conclusion maxlength="1000" rows="2" placeholder="예: x=0은 원래 방정식의 해입니다.">${esc(result?.conclusion||'')}</textarea></label><label>이유와 원식 확인<textarea data-case-reason maxlength="4000" rows="4" placeholder="예: 원래 조건에서 0이 허용되고, 0²=0으로 원식이 성립합니다.">${esc(result?.reason||'')}</textarea></label><p class="work-tip">입력한 결론·이유를 그대로 기록합니다. 참·거짓, 다른 경우의 해, 전체 해의 누락은 자동 검증하지 않습니다. 취소하면 이번 편집을 반영하지 않습니다.</p></div>`,`<button class="primary" data-case-result-save>결론·이유 저장</button>`,true);
}
function saveCaseResult(){
 if(task?.kind!=='case-result'||task.sheet!==state||!state.caseWork)return;
 const conclusion=$('[data-case-conclusion]').value.trim(),reason=$('[data-case-reason]').value.trim();if(!conclusion||!reason)throw Error('결론과 이유를 모두 적어 주세요. 입력 내용은 그대로 있습니다.');
 const old=state.caseWork.result,previousHistory=history.slice();checkpoint();state.caseWork.result={conclusion:conclusion.slice(0,1000),reason:reason.slice(0,4000)};
 if(!save()){if(old===undefined)delete state.caseWork.result;else state.caseWork.result=old;history=previousHistory;throw Error('결론·이유를 저장하지 못했습니다. 작성 내용은 이 창에 남아 있습니다. 다시 저장해 주세요.');}
 render();toast('결론·이유를 기록했습니다. 수학적 검증은 하지 않았습니다.');
}
function openBalance(options={}){const raw=current().value,inequality=hasInequality(raw),parsed=inequality?parseWorkspaceFormula(raw):equationInfo(raw);task={kind:'balance',raw,inequality,mode:options.mode||'add',operand:'',side:options.side??0,selected:options.selected||[],operandPicks:[],manual:false,tab:'number',simplify:true,terms:equationTerms(inequality?parsed.parts.join(' = '):raw),suggestions:inequality?[]:balanceSuggestions(raw)};drawBalance();}
function pickBalanceOperand(){const t=task;const values=t.operandPicks.map(key=>{const [side,id]=key.split(':').map(Number);return t.terms[side][id].value;});t.operand=values.length===1?values[0]:values.map(v=>`(${v})`).join('+');}
function operandTerms(t){return `<p class="work-tip">양변에 적용할 항을 누르세요. 여러 항을 고르면 합으로 사용합니다.</p><div class="balance-operand-sides">${t.terms.map((list,side)=>`<section><small>${side===0?'좌변의 항':'우변의 항'}</small><div class="balance-terms">${list.map(v=>`<button data-operand-term="${side}:${v.id}" aria-pressed="${t.operandPicks.includes(`${side}:${v.id}`)}">${directMath(v.label)}</button>`).join('')}</div></section>`).join('')}</div>`;}
function redrawBalanceControl(button,attribute){const value=button.getAttribute(attribute),scroll=$(".work-task-body")?.scrollTop||0;drawBalance();const body=$(".work-task-body");if(body)body.scrollTop=scroll;const replacement=[...app.querySelectorAll("["+attribute+"]")].find(el=>el.getAttribute(attribute)===value);(replacement||$("[data-balance-apply]:not([disabled])")||$("[data-task-close]"))?.focus({preventScroll:true});}
function drawBalance(){const t=task,needs=['add','subtract','multiply','divide'].includes(t.mode),suggestions=t.suggestions.map((s,i)=>({s,i})).filter(v=>v.s.operation===t.mode),quick=['1','-1','2','-2'],title=BALANCE_GROUPS.flatMap(g=>g.modes).find(([id])=>id===t.mode)?.[1]||'양변 계산';
 showTask((t.inequality?'부등식 양변조작 · ':'양변조작 · ')+title,`
 ${t.inequality?`<p class="work-tip">${REAL_INEQUALITY_SCOPE}인 범위에서 적용합니다. 조건 메모·양화사 기록을 증명이나 부호 판정으로 사용하지 않습니다.</p>`:''}
 ${t.mode==='transpose'?`<div class="balance-side-choice"><button data-balance-side="0" aria-pressed="${t.side===0}">좌변 → 우변</button><button data-balance-side="1" aria-pressed="${t.side===1}">우변 → 좌변</button></div><div class="balance-terms">${t.terms[t.side].map(v=>`<button data-balance-term="${v.id}" aria-pressed="${t.selected.includes(v.id)}">${directMath(v.label)}</button>`).join('')}</div><p class="work-tip">옮길 항을 누르세요. 여러 항을 함께 선택할 수 있습니다.</p>`:''}
 ${needs?`${operandTerms(t)}${suggestions.length?`<div class="balance-suggestions">${suggestions.map(({s,i})=>`<button data-balance-suggest="${i}">${esc(s.label)} <strong>${directMath(s.operand)}</strong></button>`).join('')}</div>`:''}<div class="balance-values">${quick.map(v=>`<button data-balance-value="${esc(v)}" aria-pressed="${t.operand===v}">${directMath(v)}</button>`).join('')}</div><div class="balance-operand-preview"><small>적용할 값</small><span>${t.operand?directMath(t.operand):'항 또는 숫자를 선택하세요'}</span></div><button class="direct-manual-toggle" data-balance-manual>${t.manual?'선택으로 입력':'직접 입력'}</button>${t.manual?`<label class="work-input-label">양변에 적용할 값 또는 식<input data-balance-input inputmode="none" autocomplete="off" maxlength="160" value="${esc(t.operand)}" placeholder="예: 2, -7, x+1"></label><div data-balance-pad>${inputPad('balance',t.tab)}</div>`:''}`:''}
 ${!['swap','simplify'].includes(t.mode)?`<label class="balance-simplify"><input type="checkbox" data-balance-simplify${t.simplify?' checked':''}> 계산한 결과도 다음 줄에 남기기</label>`:''}<div data-balance-preview></div>`,`<button class="primary" data-balance-apply disabled>적용하기</button>`);previewBalance();}
function previewBalance(){const t=task;t.change=null;error('');const shown=$('.balance-operand-preview span');if(shown)shown.innerHTML=t.operand?directMath(t.operand):'항 또는 숫자를 선택하세요';try{
 if(['add','subtract','multiply','divide'].includes(t.mode)&&!t.operand.trim()){$('[data-balance-preview]').innerHTML='<p class="work-tip">양변에 적용할 값을 선택하세요.</p>';$('[data-balance-apply]').disabled=true;return;}
 if(t.mode==='transpose'&&!t.selected.length){$('[data-balance-preview]').innerHTML='';$('[data-balance-apply]').disabled=true;return;}
 const opts={simplify:t.simplify,existingTerm:t.operandPicks.length>0,assumptions:current().assumptions||[],bindings:current().bindings||{}};t.change=t.inequality?balanceInequality(t.raw,t.mode,t.operand,opts):t.mode==='transpose'?transposeTerms(t.raw,t.side,t.selected,opts):balanceEquation(t.raw,t.mode,t.operand,opts);
 const c=t.change;$('[data-balance-preview]').innerHTML=`<div class="balance-preview"><small>양변 변경 미리보기</small>${c.steps.map(s=>`<div>${directMath(s.value)}</div>`).join('')}<p>${esc(c.steps[0].explanation)}</p>${c.steps[0].conditions.length?`<p>유지할 조건: ${esc(c.steps[0].conditions.join(' · '))}</p>`:''}${c.branch?`<div class="balance-branch"><strong>${esc(c.branch.condition)}인 경우도 따로 남깁니다.</strong><p>${esc(c.branch.note)}</p></div>`:''}</div>`;$('[data-balance-apply]').disabled=false;$('[data-balance-apply]').textContent=c.branch?'경우를 나누어 적용':'적용하기';
 }catch(err){$('[data-balance-preview]').innerHTML='';$('[data-balance-apply]').disabled=true;error(err.message);}measureTask();}
function applyBalance(){if(!task.change||task.raw!==current().value)return;const parent=current(),c=task.change,added=c.steps[0].conditions.filter(v=>!(parent.assumptions||[]).includes(v)),assumptions=[...new Set([...(parent.assumptions||[]),...added])],pendingCases=[...(parent.pendingCases||[])];if(c.branch)pendingCases.push(captureZeroCase(c.branch,parent));const condition=[parent.condition,added.join(' · ')].filter(Boolean).join('; ');append(c.steps.map(s=>({...s,condition,assumptions,pendingCases,...(task.inequality?{conditions:[...new Set([...(parent.conditions||[]),...s.conditions])]}:{})})));}
function retainFreeInput(){
 if(task?.kind==='remove-row')return task.freeInput||null;
 return task?.kind==='input'&&task.mode==='free'?{draft:captureInputDraft(),back:taskReturn}:null;
}
function resumeFreeInput(saved){if(!saved)return;openInput('free',saved.draft);taskReturn=saved.back;}
function captureInputDraft(){
 const f=$('[data-work-expression]');
 return {mode:task.mode,value:f.value,tab:task.tab,context:task.context,recoveryDisabled:task.recoveryDisabled,inputHistory:task.inputHistory?.snapshot(),selection:{start:f.selectionStart,end:f.selectionEnd,direction:f.selectionDirection}};
}
function writingLessonLink(href,label){
 return `<p class="work-writing-lesson"><a data-writing-lesson href="${href}" target="_blank" rel="noopener">${label} · 새 탭</a><small>읽은 뒤 원래 작업실 탭에서 이어 쓰세요.</small></p>`;
}
// Page-local expression preference. Board and answer keyboards are independent.
let expressionSystemKeyboard=false;
function openInput(mode='line',draft=null){
 if(recoveryCandidate){toast('먼저 보관된 초안을 복구하거나 버려 주세요.');return;}
 const free=mode==='free',auxiliary=mode==='auxiliary',practice=mode==='line'?currentPractice():null,selected=!current().displayLatex&&(selectionView?.selected?.length||selectionView?.scoped);
 const seed=draft?.value??(free?'':auxiliary?(selected?editor.transformContext().raw:''):current().displayLatex?'':current().value);
 clearTimeout(taskTimer);task={kind:'input',mode,raw:current().value,tab:draft?.tab||'number',context:draft?.context||null,systemKeyboard:expressionSystemKeyboard,recoverable:Boolean(practice),recoveryDisabled:Boolean(draft?.recoveryDisabled||draft?.context),recoverySource:practice?draftSource():null};
 showTask(free?'자유 수식 작성':auxiliary?'보조 식 쓰기':practice?'이 문제의 풀이 줄 추가':'수식 작성 · 새 줄',`<div class="work-expression-entry"><label class="work-input-label" for="work-expression">수식 · LaTeX</label><div><input id="work-expression" data-work-expression inputmode="none" autocomplete="off" spellcheck="false" maxlength="2000" value="${esc(seed)}" placeholder="예: (x+1)/2 또는 x^2=4" aria-describedby="work-input-guide work-input-draft work-input-history-guide work-input-error"><button type="button" data-work-keyboard aria-pressed="false" title="기기 자판으로 문자·LaTeX 입력">기기 자판</button></div></div><div class="work-input-history" role="group" aria-label="작성 중인 수식 입력 이력"><button type="button" data-input-undo disabled>입력 되돌리기</button><button type="button" data-input-redo disabled>입력 다시하기</button></div><p id="work-input-history-guide" class="work-tip">이 입력칸의 글자·커서만 복원합니다. 풀이 기록의 실행 취소는 풀이 관리에서 합니다.</p>${auxiliary?'<div class="work-aux-input-actions"><button data-aux-use-current>현재 식 가져오기</button><span>본식은 그대로 두고 따로 계산합니다.</span></div>':''}<p id="work-input-guide" class="work-input-guide">아래첨자 <code>a_1</code> · 위첨자 <code>a^1</code><br>분수 <code>(x+1)/2</code> · 지수 <code>x^(2+1)</code> · 부등식 <code>x+1≤3</code><br>문자·기호 탭의 aₙ으로 아래첨자를 넣고 →로 빠져나오세요. 위첨자는 xʸ를 사용합니다. 여러 항은 괄호로 묶으세요.</p><p id="work-input-draft" class="work-input-draft">${free?'새 풀이 시작을 눌러 입력한 식을 저장하세요.':auxiliary?'보조 식 시작을 눌러 따로 계산할 식을 저장하세요.':practice?'풀이 줄 추가를 눌러 이 문제의 계산을 이어 가세요.':'수식 기록을 눌러 다음 줄을 저장하세요.'} 닫으면 초안은 저장되지 않습니다.</p><div data-input-preview class="work-input-preview" aria-label="수식 미리보기"></div><div data-work-pad>${inputPad('work',task.tab,true)}</div><details class="work-expression-options"><summary>입력 도움말 · 전용 계산</summary>${typeTabs('expression')}<button class="btn small" data-draft-context>조건·치환 보드${task.context?' · 설정됨':''}</button>${free?'<p class="work-tip">이전 풀이와 보조 식은 그대로 남습니다. 새 풀이의 조건·치환은 여기에서 새로 설정하세요.</p>':''}<p class="work-tip">${free?'조건·정의는 위 보드에서 초안에 설정하거나 시작한 뒤 기록할 수 있습니다. 직접 입력한 식과 조건은 자동 검증하지 않습니다.':'새로 작성한 줄은 앞줄과 동치인지 확인하지 않습니다. 같은 식으로 고치려면 항 선택 → 치환·직접 → 직접 변형을 사용하세요.'} 함수 탭에서 sin · log · e · π 등을 넣을 수 있습니다. 문자·LaTeX를 직접 쓰거나 붙여넣으려면 기기 자판을 선택하세요.</p>${inputHelp()}</details>`,`<button class="primary" data-input-save>${free?'새 풀이 시작':auxiliary?'보조 식 시작':practice?'풀이 줄 추가':'수식 기록'}</button>`,free);
 $('.work-task').classList.add('work-expression-task');
 $('[data-work-pad]').insertAdjacentHTML('afterend',writingLessonLink('/learn/','수식·조건 해설'));
 $('.work-task-error').id='work-input-error';
 const f=$('[data-work-expression]');
 if(free)task.updateBrackets=mountBracketHighlight(f);
 const selection=draft?.selection;applyExpressionKeyboard(f);f.focus({preventScroll:true});f.setSelectionRange?.(selection?.start??0,selection?.end??f.value.length,selection?.direction||'none');
 const owner=task;
 task.inputHistory=mountInputHistory(f,{state:draft?.inputHistory,onChange:()=>{if(task===owner)previewInput();},onState:()=>{if(task===owner)updateInputHistoryControls();}});
 updateInputHistoryControls();previewInput();
 if(task.recoverable){
  $('#work-input-draft').insertAdjacentHTML('afterend','<p class="work-tip" data-draft-save-status role="status"></p>');
  for(const type of ['input','select','keyup','pointerup','compositionend'])f.addEventListener(type,persistPracticeDraft);
  persistPracticeDraft();
 }
}
function updateInputHistoryControls(){
 const h=task?.inputHistory;if(!h)return;
 $('[data-input-undo]').disabled=!h.canUndo;$('[data-input-redo]').disabled=!h.canRedo;
 if(h.composing){clearTimeout(taskTimer);$('[data-input-save]').disabled=true;}
}
function applyExpressionKeyboard(f){
 const system=task.systemKeyboard;
 setInputKeyboard(f,system,window.matchMedia?.('(pointer: coarse)').matches||false);
 $('[data-work-pad]').hidden=system;
 const button=$('[data-work-keyboard]');
 button.textContent=system?'수식 키패드':'기기 자판';
 button.title=system?'수식 키패드로 입력':'기기 자판으로 문자·LaTeX 입력';
 button.setAttribute('aria-pressed',String(system));
}
function toggleExpressionKeyboard(){
 const f=$('[data-work-expression]'),start=f.selectionStart,end=f.selectionEnd,direction=f.selectionDirection,system=!task.systemKeyboard;
 expressionSystemKeyboard=system;task.systemKeyboard=system;f.blur();applyExpressionKeyboard(f);
 f.focus({preventScroll:true});f.setSelectionRange?.(start,end,direction);updateInputPosition(f,true);measureTask();
}

function togglePracticeKeyboard(){
 const f=$('[data-practice-answer]'),start=f.selectionStart,end=f.selectionEnd,direction=f.selectionDirection,system=!task.systemKeyboard;
 task.systemKeyboard=system;f.blur();setInputKeyboard(f,system,window.matchMedia?.('(pointer: coarse)').matches||false);
 $('[data-practice-pad]').hidden=system;const button=$('[data-practice-keyboard]');button.textContent=system?'수식 키패드':'기기 자판';button.setAttribute('aria-pressed',String(system));
 f.focus({preventScroll:true});f.setSelectionRange?.(start,end,direction);updateInputPosition(f,true);measureTask();
}

function openContextBoard(owner=null){
 if(!owner){
  if(task?.kind==='context-board'){if(taskCollapsed)toggleTools();const field=boardField();field.focus({preventScroll:true});field.scrollIntoView?.({block:'nearest'});return;}
  if(preserveWritingTask())return;
 }
 const base=owner?.context||(owner?.mode==='free'?{}:current());
 task={kind:'context-board',owner,row:current(),sheet:state,mode:'condition',tab:'number',systemKeyboard:false,selections:{},context:{condition:base.condition||'',bindings:{...(base.bindings||{})},logicStatements:JSON.parse(JSON.stringify(base.logicStatements||[]))},condition:base.condition||'',definition:'',recordOnly:false,domain:'',meaning:''};drawContextBoard();
}
function resumeBoardInput(owner,context=owner.context){openInput(owner.mode,{...owner,context});}
function renderBoardLogicRecords(){
 const host=$('[data-board-logic-records]'),open=host.querySelector('details')?.open,records=task.context.logicStatements;
 host.innerHTML=records.length?`<details${open?' open':''}><summary>기호 기록 ${records.length}개 · 보드 저장 시 함께 반영</summary>${records.map((v,i)=>`<p class="work-logic-formula">${esc(v.formula)}</p><button class="btn small" data-board-logic-edit="${i}">${i+1}번째 기호 편집</button>`).join('')}</details>`:'';
}
function openBoardLogic(index=null){
 if(task?.kind!=='context-board')return;stashContextBoard();const board=task;
 board.logicView={nodes:[...$('[data-work-task]').childNodes],focus:document.activeElement,scroll:$('.work-task-body').scrollTop,index};openLogic(index,board);
}
function resumeContextBoard(board){
 const view=board.logicView;delete board.logicView;task=board;taskCollapsed=false;
 const host=$('[data-work-task]');host.replaceChildren(...view.nodes);host.hidden=false;$('[data-work-dock]').hidden=true;
 renderBoardLogicRecords();previewContextBoard();$('.work-task-body').scrollTop=view.scroll;
 const focus=view.focus?.isConnected?view.focus:(view.index!==null?$('[data-board-logic-edit="'+view.index+'"]'):null)||$('[data-board-logic-open]');focus?.focus?.({preventScroll:true});measureTask();
}
function boardField(){return $(task.mode==='condition'?'[data-board-condition]':'[data-board-definition]');}
function stashContextBoard(){
 if(!task||task.kind!=='context-board')return;
 const field=boardField();task.selections[task.mode]={start:field.selectionStart,end:field.selectionEnd,direction:field.selectionDirection};
 task.condition=$('[data-board-condition]').value;task.definition=$('[data-board-definition]').value;task.recordOnly=$('[data-board-record-only]').checked;task.domain=$('[data-board-domain]').value;task.meaning=$('[data-board-meaning]').value;
}
function boardFieldError(field,message){return Object.assign(Error(message),{boardField:field});}
function boardContext(){
 stashContextBoard();const t=task,next={...t.context,condition:t.condition,bindings:{...t.context.bindings},logicStatements:[...t.context.logicStatements]};
 if(t.recordOnly){
  for(const [field,label]of [['definition','기호 정의'],['domain','정의역'],['meaning','자연어 뜻']]){
   if(!t[field].trim())throw boardFieldError(field,`${label} 항목이 비어 있습니다. 세 항목을 모두 적어 주세요.`);
   if(t[field].trim().length>1000)throw boardFieldError(field,`${label}: 1,000자 이내로 적어 주세요.`);
  }
  if(next.logicStatements.length>=20)throw boardFieldError('definition','한 줄에는 기호 기록을 20개까지 보관합니다.');
  next.logicStatements.push({...logicStatement(t.domain,t.definition,t.meaning),kind:'정의'});
 }else if(t.definition.trim()){
  try{next.bindings=definitionBinding(t.definition,next.bindings).bindings;}catch(err){throw boardFieldError('definition',err.message);}
 }
 return next;
}
function boardModeTabs(){return [...app.querySelectorAll('.work-board-tabs [role="tab"]')];}
function focusBoardModeTab(tab){if(!tab)return;for(const item of boardModeTabs())item.setAttribute('tabindex',item===tab?'0':'-1');tab.focus({preventScroll:true});tab.scrollIntoView?.({block:'nearest'});}
function navigateBoardModeTabs(event){
 if(event.isComposing||event.keyCode===229||event.ctrlKey||event.altKey||event.metaKey||event.shiftKey||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
 const tab=event.target.closest?.('.work-board-tabs [role="tab"]');if(!tab)return;
 const tabs=boardModeTabs(),index=tabs.indexOf(tab),next=event.key==='Home'?0:event.key==='End'?tabs.length-1:(index+(event.key==='ArrowLeft'?-1:1)+tabs.length)%tabs.length;
 event.preventDefault();event.stopPropagation();focusBoardModeTab(tabs[next]);
}
function drawContextBoard(){
 const t=task,scope=t.owner?(t.owner.mode==='free'?'새 본식 풀이 초안':t.owner.mode==='auxiliary'?'새 보조 식 초안':`${isAux()?state.name:'본식'} · 새 줄 초안`):`${isAux()?state.name:'본식'} · ${state.active+1}번째 줄`;
 showTask('조건·치환 보드',`<p class="work-board-scope">적용 대상: <strong>${esc(scope)}</strong><small>직접 기록 · 자동 검증 안 됨</small></p><div class="work-board-tabs" role="tablist" aria-label="조건 또는 치환 정의"><button role="tab" data-board-mode="condition" tabindex="${t.mode==='condition'?0:-1}" aria-selected="${t.mode==='condition'}">조건 기록</button><button role="tab" data-board-mode="definition" tabindex="${t.mode==='definition'?0:-1}" aria-selected="${t.mode==='definition'}">치환 정의</button><button data-board-key="${t.mode==='definition'?':=':'='}" aria-label="${t.mode==='definition'?'정의 기호 :=':'같다 ='}">${t.mode==='definition'?':=':'='}</button><button data-board-keyboard aria-pressed="false">기기 자판</button></div><label class="work-board-field work-board-entry"${t.mode==='condition'?'':' hidden'}>조건 · 관계 기록<textarea data-board-condition aria-describedby="work-board-guide" inputmode="none" maxlength="1000" rows="2" placeholder="예: θ ∈ ℝ, 도(°) 단위, k ∈ ℤ">${esc(t.condition)}</textarea></label><div class="work-board-entry"${t.mode==='definition'?'':' hidden'}><label class="work-board-field">치환 정의 · 이름 := 식<input data-board-definition aria-describedby="work-board-guide" inputmode="none" maxlength="600" autocomplete="off" spellcheck="false" value="${esc(t.definition)}" placeholder="a := sin θ"></label></div><p id="work-board-guide" class="work-input-guide">${t.mode==='condition'?'<code>a = sin θ</code>는 두 값이 같다는 관계입니다. 부등식·∀·∃도 조건으로 기록하며, 참·거짓을 검증하거나 자동으로 풀지 않습니다.':'<code>a := sin θ</code>는 <code>sin θ</code>에 이름 <code>a</code>를 붙이는 정의입니다. 저장만으로 식은 바뀌지 않습니다.'}</p><div data-board-pad>${t.mode==='condition'?`<div class="work-board-symbols">${['x','θ','a','k','∈','ℝ','ℤ','<','≤','>','≥','≠','∀','∃','∧','∨',',','°','−','0','1','(',')','⌫'].map(k=>`<button data-board-key="${esc(k)}" aria-label="${k==='⌫'?'한 글자 또는 선택 영역 지우기':esc(k)}">${esc(k)}</button>`).join('')}</div>`:inputPad('board',t.tab,true)}</div><p class="work-tip">∀·∃ 버튼은 조건 메모에 문자를 넣습니다. 변수·범위를 조립하려면 아래 도구를 사용하세요.</p><button class="btn" data-board-logic-open>양화사 조립</button><div data-board-logic-records></div><p data-board-preview class="work-tip" role="status"></p><details class="work-board-options"${t.recordOnly?' open':''}><summary>조건·정의·보조 식 사용법</summary><ul class="work-board-roles"><li><strong>조건</strong>은 이 풀이에 사용할 범위·관계입니다. 입력은 증명이 아닙니다.</li><li><strong>치환 정의</strong>는 식에 이름을 붙입니다. 저장 후 적용·복원으로 수식을 바꿉니다.</li><li><strong>보조 식</strong>은 따로 계산하는 공간입니다. 이 입력을 기록하거나 취소한 뒤 ＋ 보조 식에서 시작하세요.</li></ul><div class="work-board-definition-tools"><label><input type="checkbox" data-board-record-only${t.recordOnly?' checked':''}>기호 정의로만 기록</label></div><div class="work-board-symbolic"${t.recordOnly?'':' hidden'}><label>기호의 정의역<input data-board-domain maxlength="1000" value="${esc(t.domain)}" placeholder="예: θ ∈ ℝ, k ∈ ℤ, 도(°) 단위"></label><label>자연어 뜻<textarea data-board-meaning maxlength="1000" rows="2">${esc(t.meaning)}</textarea></label></div><p class="work-tip">조건과 정의는 직접 기록이며 자동 검증하지 않습니다. 정의 저장은 수식을 바꾸지 않습니다. 실제 치환은 저장 뒤 적용·복원에서 별도로 실행하세요.${t.owner?' 초안에만 설정하며 수식을 시작하기 전에는 저장되지 않습니다.':''}</p><p class="work-tip">나누는 식이 0인 경우, 제곱 뒤의 불필요한 해, 삼각함수의 범위·각도 단위·주기를 따로 확인하세요. 해의 대입 확인은 모든 해를 찾았다는 증명이 아닙니다. 일반해의 동치는 자동 판정하지 않습니다.</p></details>`,`<button class="primary" data-board-save>${t.owner?'초안에 설정':'조건·정의 저장'}</button>`,true);
 $('.work-task').classList.add('work-context-board');for(const key of ['condition','definition','domain','meaning'])$(`[data-board-${key}]`).value=t[key];const f=boardField(),selection=t.selections[t.mode],touch=window.matchMedia?.('(pointer: coarse)').matches||false;setInputKeyboard(f,t.systemKeyboard,touch);
 $('[data-board-pad]').hidden=t.systemKeyboard;const keyboard=$('[data-board-keyboard]');keyboard.textContent=t.systemKeyboard?'수식 키패드':'기기 자판';keyboard.setAttribute('aria-pressed',String(t.systemKeyboard));
 $('[data-board-pad]').insertAdjacentHTML('afterend',writingLessonLink('/learn/substitute/#notation','조건·치환·복원 해설'));
 $('.work-task-navigation [data-task-close]').textContent=t.owner?'설정 취소 · 입력으로':'취소 · 풀이로';
 $('.work-task-error').id='work-board-error';$('.work-task-error').insertAdjacentHTML('afterend','<button class="work-board-fix" data-board-fix hidden></button>');
 for(const field of ['definition','domain','meaning'])$(`[data-board-${field}]`).setAttribute('aria-describedby','work-board-guide work-board-error');
 const cancel=$('.work-task>header [data-task-close]');cancel.textContent='취소';cancel.setAttribute('aria-label',t.owner?'이번 보드 변경 취소 · 수식 입력으로':'이번 보드 변경 취소 · 풀이로');
 $('.work-board-scope').insertAdjacentHTML('afterend','<p class="work-board-cancel-guide" id="work-board-cancel-guide">취소·Esc는 이번 보드 변경을 반영하지 않고 돌아갑니다.</p>');
 for(const button of app.querySelectorAll('.work-context-board [data-task-close]'))button.setAttribute('aria-describedby','work-board-cancel-guide');
 if(!t.owner&&Object.keys(t.context.bindings).length)$('.work-task-navigation').insertAdjacentHTML('beforeend','<button data-task-fold data-show-bindings>초안 유지 · 접고 정의 확인</button>');
 f.focus({preventScroll:true});f.setSelectionRange?.(selection?.start??f.value.length,selection?.end??f.value.length,selection?.direction||'none');updateInputPosition(f,true);
 renderBoardLogicRecords();previewContextBoard();
}
function previewContextBoard(){
 task.boardIssue=null;for(const field of ['definition','domain','meaning'])$(`[data-board-${field}]`).setAttribute('aria-invalid','false');
 const fix=$('[data-board-fix]');fix.hidden=true;$('[data-board-save]').textContent=task.saveError?'다시 저장 시도':task.owner?'초안에 설정':'조건·정의 저장';
 try{const next=boardContext();$('[data-board-save]').disabled=false;$('[data-board-preview]').textContent=task.definition.trim()?(task.recordOnly?'기호 기록만 보관합니다. 계산·치환에는 적용하지 않습니다.':Object.entries(next.bindings).map(([n,v])=>`${n} := ${v}`).join(' · ')):'새 치환 정의가 없으면 기존 정의는 유지합니다. 조건 메모는 현재 입력대로 기록하며, 참·거짓을 검증하지 않습니다.';error(task.saveError?'브라우저에 저장하지 못했습니다. 초안은 보드에 남아 있습니다. 다시 저장 시도를 눌러 주세요.':'');}
 catch(err){task.boardIssue=err.boardField||'definition';const field=$(`[data-board-${task.boardIssue}]`);field.setAttribute('aria-invalid','true');fix.hidden=false;fix.textContent=({definition:'치환 정의 고치기',domain:'정의역 채우기',meaning:'자연어 뜻 채우기'})[task.boardIssue];$('[data-board-save]').disabled=true;$('[data-board-preview]').textContent='입력은 그대로 남아 있습니다. 표시된 항목을 고친 뒤 저장하세요.';error(`${({definition:'치환 정의',domain:'기호 정의역',meaning:'자연어 뜻'})[task.boardIssue]}: ${err.message}`);}
 const tab=$('[data-board-mode="definition"]');tab.textContent=task.boardIssue?'정의 확인':'치환 정의';tab.setAttribute('aria-label',task.boardIssue?'치환 정의 · 입력 확인 필요':'치환 정의');
 measureTask();
}
function focusBoardIssue(){
 if(task?.kind!=='context-board'||!task.boardIssue)return;
 const issue=task.boardIssue;stashContextBoard();if(task.mode!=='definition'){task.mode='definition';drawContextBoard();}
 if(issue!=='definition')$('.work-board-options').open=true;
 const field=$(`[data-board-${issue}]`);field.focus({preventScroll:true});field.scrollIntoView?.({block:'nearest'});
}
function toggleBoardKeyboard(){
 const f=boardField(),start=f.selectionStart,end=f.selectionEnd,direction=f.selectionDirection;task.systemKeyboard=!task.systemKeyboard;f.blur();setInputKeyboard(f,task.systemKeyboard,window.matchMedia?.('(pointer: coarse)').matches||false);$('[data-board-pad]').hidden=task.systemKeyboard;const button=$('[data-board-keyboard]');button.textContent=task.systemKeyboard?'수식 키패드':'기기 자판';button.setAttribute('aria-pressed',String(task.systemKeyboard));f.focus({preventScroll:true});f.setSelectionRange?.(start,end,direction);updateInputPosition(f,true);measureTask();
}
function saveContextBoard(){
 const next=boardContext(),t=task;
 if(t.owner){resumeBoardInput(t.owner,next);return;}
 if(t.row!==current()||t.sheet!==state)throw Error('적용할 줄을 다시 선택하세요.');
 if(!storageCurrent())throw Error(STORAGE_CHANGED);
 const old={},priorSaveFailed=saveFailed,priorActiveAux=book.activeAuxId,snapshot=JSON.stringify(book);for(const key of Object.keys(next))old[key]=t.row[key];Object.assign(t.row,next);
 if(!save()){for(const [key,value]of Object.entries(old))if(value===undefined)delete t.row[key];else t.row[key]=value;book.activeAuxId=priorActiveAux;saveFailed=priorSaveFailed;storageNotice();if(storageConflict)throw Error(STORAGE_CHANGED);t.saveError=true;previewContextBoard();return;}
 history.push({book:snapshot,view:null});if(history.length>30)history.shift();
 const back=taskReturn;dockExpanded=back?.expanded??dockExpanded;render();$('.work-context').open=true;restoreTaskFocus(back?.focus,false,true);toast('조건·정의를 기록했습니다. 수식 자체는 바꾸지 않았습니다.');
}

function openSubstitution(definition='',source=current().value){const bindings=current().bindings||{},name=BINDING_NAMES.find(n=>!bindings[n]&&!new RegExp(`\\b${n}\\b`).test(source));if(!name){toast('사용 가능한 치환 이름을 모두 쓰고 있습니다. 기존 정의를 적용하거나 복원하세요.');return;}task={kind:'substitution',source,raw:current().value};showTask('치환 추가',`<p class="work-tip">선택한 식을 짧은 이름으로 바꿉니다. t, u, v 등 여러 정의를 함께 쓸 수 있습니다.</p><div class="work-sub-entry"><label>이름<select data-sub-name>${BINDING_NAMES.filter(n=>!bindings[n]).map(n=>`<option value="${n}"${n===name?' selected':''}>${n}</option>`).join('')}</select></label><span>:=</span><label>치환할 식<input data-sub-definition value="${esc(definition)}" maxlength="500" placeholder="예: x+1 또는 sin(theta)"></label></div><p class="work-tip">이미 만든 치환을 새 정의에 써도 됩니다. 예: t := x+1, u := t².</p>`,`<button class="primary" data-sub-save>적용하기</button>`);}
function openLaws(ctx=editor.transformContext()){
 const category=operationGroup.expression||(/(?:log|ln|exp)\s*\(|\^[a-z(]/.test(ctx.raw)?'power':ctx.actions.some(a=>a.id==='sum')?'split':'group');
 task={kind:'laws',raw:current().value,ctx,category,laws:[],expansion:[],lawIndex:null};drawLaws();
}
function lawList(laws){return `<div class="work-law-list">${laws.map((l,i)=>`<button data-law="${i}"><strong>${esc(l.title)}</strong><span>${directMath(l.value)}</span></button>`).join('')}</div>`;}
function drawLaws(){
 const t=task,group=TRANSFORM_GROUPS.find(g=>g.id===t.category);t.laws=[];t.expansion=[];
 if(t.category==='power')try{t.laws=lawCandidates(t.ctx.raw);}catch{}
 if(t.category==='group')try{t.expansion=expansionSteps(t.ctx.raw,{binding:current().bindings?.t,excluded:current().excluded||[]});}catch{try{t.expansion=symbolicExpansion(t.ctx.raw);}catch{}}
 const actions=t.ctx.actions.filter(a=>group.modes.includes(a.id)),sub=t.category==='edit'&&t.ctx.substitute;
 const shortcuts=selectionView.equation&&!selectionView.scoped?'<div class="operation-shortcuts" aria-label="선택한 항 이동"><button data-selected-balance="transpose">반대변으로 이동</button></div>':'';
 $('[data-operation-content]').innerHTML=shortcuts+categoryTabs(TRANSFORM_GROUPS,t.category,'expression')+`<div class="work-transform-actions">${actions.map(a=>`<button data-transform-mode="${a.id}">${esc(a.title)}</button>`).join('')}${sub?'<button data-transform-substitute>선택한 식 치환</button>':''}${t.category==='edit'?'<button data-new-aux>보조 식으로 계산</button>':''}</div>${t.expansion.length?`<button class="work-expand-button" data-expand-all><strong>전개 과정 ${t.expansion.length}줄 보기</strong><span>분배법칙 · 곱 계산 · 동류항 정리</span></button>`:''}${lawList(t.laws)}${!actions.length&&!sub&&!t.laws.length&&!t.expansion.length?'<p class="work-tip">선택한 부분에 적용할 항목이 없습니다. 다른 분류나 항을 선택하세요.</p>':''}`;
 editor.resize();
}
function preserveOriginalDomain(steps){
 const row=current(),domain=originalDomainConditions(row.value,row.bindings||{});if(!domain.length&&!row.conditions?.length)return steps;
 return steps.map(s=>{const conditions=[...new Set([...(row.conditions||[]),...(s.conditions||[]),...domain])],assumptions=[...new Set([...(row.assumptions||[]),...(s.assumptions||[]),...conditions])],added=conditions.filter(c=>!(row.assumptions||[]).includes(c));return {...s,conditions,assumptions,condition:[s.condition??row.condition,added.join(' · ')].filter(Boolean).join('; ')};});
}
function selectLaw(index){
 const law=preserveOriginalDomain([task.laws[index]])[0];task.laws[index]=law;task.lawIndex=index;const known=new Set(current().assumptions||[]);task.required=law.conditions.filter(c=>!known.has(c));
 showTask(law.title,`<div class="work-law-preview"><div>${directMath(task.ctx.resultFor(law.value))}</div><p>${esc(law.explanation)}</p>${law.conditions.length?`<p>적용 조건: ${esc(law.conditions.join(' · '))}</p>`:''}${task.required.length?'<p>적용하면 필요한 조건을 이 풀이에 추가합니다.</p>':''}</div>`,`<button class="primary" data-law-apply>${task.required.length?'조건을 추가하고 적용':'적용하기'}</button>`);
}
function downloadBackup(){const text=serializeBackup(book),url=URL.createObjectURL(new Blob([text],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download=`susik-backup-${new Date().toISOString().replace(/[:.]/g,'-')}.json`;document.body.append(a);a.click();a.remove();conflictBackup=JSON.stringify(book);setTimeout(()=>URL.revokeObjectURL(url),10000);toast('백업 다운로드를 요청했습니다. 다운로드 목록에서 파일을 확인하세요.');}
function openBackup(){task={kind:'backup'};showTask('백업 복원',`<p class="work-tip">수식연습실에서 내려받은 JSON 백업을 선택하세요. 파일은 서버로 전송되지 않습니다. 내용을 확인한 뒤 복원할 수 있습니다.</p><label>백업 파일<input type="file" data-backup-file accept=".json,application/json"></label><p class="work-tip" data-backup-status role="status"></p><div data-backup-preview></div>`,'');}
async function readBackupFile(file){const pending=task;if(pending?.kind!=='backup')return;const token=Symbol(),current=()=>task===pending&&pending.readToken===token;pending.readToken=token;pending.backup=null;$('[data-backup-preview]').textContent='';error('');const status=$('[data-backup-status]'),name=file?.name||'선택한 백업 파일';status.textContent=file?'불러오는 중: '+name:'백업 파일을 선택하세요.';measureTask();if(!file)return;try{if(file.size>BACKUP_LIMIT)throw Error('8MB 이하의 백업 파일을 선택하세요.');const text=await file.text();if(!current())return;const restored=parseBackup(text);
 // Parse and render before replacing any live data, including offscreen rows.
 for(const s of [restored,...(restored.auxiliary||[])])for(const r of s.rows){if(!r.displayLatex)parseWorkspaceFormula(r.value);rowMath(r);}
 pending.backup=restored;status.textContent='검토할 파일: '+name;$('[data-backup-preview]').innerHTML=`<p>본식 ${restored.rows.length}줄 · 보조 식 ${restored.auxiliary?.length||0}개</p><p>복원하면 현재 작업장을 이 백업으로 바꿉니다. 먼저 현재 풀이를 백업하세요. 복원 직후에는 아래 버튼으로 취소할 수 있습니다.</p><button data-backup-download>현재 풀이 백업</button><button class="primary" data-backup-restore>이 백업으로 복원</button>`;error('');measureTask();
 }catch(err){if(current()){status.textContent='백업을 확인하지 못했습니다: '+name;error(err.message);measureTask();}}}
function restoreBackup(){
 if(!task?.backup)return;
 const previous={book,state,activeAuxId,history:history.slice(),historyStart,selectionView,dockExpanded,saveFailed};
 checkpoint();book=task.backup;activeAuxId=book.activeAuxId||null;state=book.auxiliary?.find(a=>a.id===activeAuxId)||book;
 historyStart=null;selectionView=null;dockExpanded=false;
 if(!save()){
  ({book,state,activeAuxId,history,historyStart,selectionView,dockExpanded,saveFailed}=previous);
  storageNotice();error(storageConflict?STORAGE_CHANGED:'백업을 저장하지 못해 복원하지 않았습니다. 현재 풀이와 선택한 파일은 그대로입니다. 다시 시도하세요.');return;
 }
 render();task={kind:'restored'};showTask('백업을 복원했습니다','<p>본식과 보조 식, 조건·치환 및 풀이 기록을 가져왔습니다.</p>','<button data-backup-undo>복원 취소 · 이전 작업장으로</button>');
}
function openCopy(){if(preserveWritingTask())return;if($('[data-direct-input]')){toast('작성 중인 변형을 먼저 적용하거나 닫아 주세요. 초안은 그대로 있습니다.');return;}task={kind:'copy',augmented:augmentedNotes(current())};showTask('복사·PNG',`<p class="work-tip">현재 선택한 ${state.active+1}번째 줄을 복사하거나, 풀이 전체의 문자 복사·선택 구간의 PNG 저장을 고르세요.</p><div class="work-copy-options"><button data-copy-format="latex"><strong>현재 수식 · LaTeX</strong><span>문서와 수식 편집기에 붙여넣기</span></button><button data-copy-format="text"><strong>현재 수식 · 문자</strong><span>${task.augmented?'행렬 값만 복사 (구분선 제외)':'일반 텍스트로 붙여넣기'}</span></button>${task.augmented?'<button data-copy-format="augmented"><strong>첨가행렬 · 구분선 포함</strong><span>메모용 문자 (행렬 입력용 아님)</span></button>':''}<button data-copy-format="steps"><strong>풀이 전체 · 설명 포함</strong><span>본식과 보조 식, 이유, 조건, 치환, 별도 경우</span></button><button data-png-open><strong>선택 범위 · PNG</strong><span>현재 수식 또는 직접 고른 풀이 구간을 이미지로 내려받기</span></button></div><div data-copy-fallback hidden><label>수동 복사할 내용<textarea data-copy-manual readonly rows="4" style="display:block;box-sizing:border-box;width:100%;max-width:100%;font-size:16px"></textarea></label><p class="work-tip" role="status">자동 복사가 되지 않으면 표시된 내용을 직접 선택하여 복사하세요.</p></div>`,'');$('[data-copy-format]').focus();}
function disposePng(){if(!pngExport)return;pngExport.controller.abort();if(pngExport.url)URL.revokeObjectURL(pngExport.url);pngExport=null;}
function openPng(){
 if(task?.kind!=='copy')return;
 disposePng();task={kind:'png',sheet:state,active:state.active};
 const options=visibleRowIndices(state).map(i=>`<option value="${i}"${i===state.active?' selected':''}>${i+1}번째 줄 · ${esc(state.rows[i].title||'수식')}</option>`).join('');
 showTask('선택한 수식 · PNG',`<div class="work-png-options"><p>${esc(isAux()?state.name:'본식')}의 현재 수식 또는 지정한 구간만 이미지로 만듭니다. 다른 시트·숨긴 줄·미저장 초안·연습 답과 판정은 포함하지 않습니다.</p><label>범위<select data-png-option data-png-scope><option value="current" selected>현재 수식 1줄</option><option value="range">선택한 풀이 구간</option></select></label><div data-png-range hidden><label>시작 줄<select data-png-option data-png-from>${options}</select></label><label>끝 줄<select data-png-option data-png-to>${options}</select></label></div><label><input type="checkbox" data-png-option data-png-context checked> 조건·가정·치환·제외·별도 경우·기호 기록 포함</label><label><input type="checkbox" data-png-option data-png-reasons checked> 변형 이유 포함</label><label><input type="checkbox" data-png-option data-png-notes> 내 설명 메모 포함</label><p class="work-tip">최대 ${PNG_ROW_LIMIT}줄. 긴 수식은 문자 표기로 줄바꿈할 수 있습니다. 구간에 다른 풀이가 섞이지 않았는지 미리보기를 확인하세요. 브라우저에서만 만들며, 전체 기록·복원 코드를 넣거나 서버로 업로드하지 않습니다.</p></div><p data-png-status role="status" aria-live="polite">포함 범위를 고른 뒤 미리보기를 만드세요.</p><div class="work-png-preview" data-png-preview></div>`,`<button data-png-prepare>미리보기 만들기</button><button class="primary" data-png-download disabled>PNG 내려받기</button>`,true);
 $('[data-png-scope]').focus();
}
function changePngOptions(){
 if(task?.kind!=='png')return;disposePng();$('[data-png-range]').hidden=$('[data-png-scope]').value!=='range';$('[data-png-preview]').innerHTML='';$('[data-png-download]').disabled=true;$('[data-png-prepare]').disabled=false;$('[data-png-status]').textContent='범위가 바뀌었습니다. 미리보기를 다시 만드세요.';error('');measureTask();
}
async function preparePng(){
 if(task?.kind!=='png'||$('[data-png-prepare]').disabled)return;
 const owner=task,hadFocus=document.activeElement===$('[data-png-prepare]');let settled=false;disposePng();const pending={owner,controller:new AbortController(),url:null};pngExport=pending;
 $('[data-png-prepare]').disabled=true;$('[data-png-download]').disabled=true;$('[data-png-preview]').innerHTML='';$('[data-png-status]').textContent='이미지를 만들고 있습니다…';error('');
 try{
  const range=$('[data-png-scope]').value==='range',selection=pngSelection(owner.sheet,{from:range?Number($('[data-png-from]').value):owner.active,to:range?Number($('[data-png-to]').value):owner.active,context:$('[data-png-context]').checked,notes:$('[data-png-notes]').checked,reasons:$('[data-png-reasons]').checked});
  const result=await createWorkspacePng(selection,directMath,{signal:pending.controller.signal});
  if(task!==owner||pngExport!==pending)return;
  settled=true;pending.blob=result.blob;pending.url=URL.createObjectURL(result.blob);
  $('[data-png-preview]').innerHTML=`<a href="${pending.url}" target="_blank" rel="noopener" aria-label="PNG 미리보기 크게 보기 · 새 탭"><img src="${pending.url}" alt="선택한 ${selection.rows.length}줄의 PNG 미리보기"></a><small>이미지를 누르면 새 탭에서 크게 볼 수 있습니다.</small>`;
  $('[data-png-status]').textContent=`${selection.sheet} ${selection.from}–${selection.to}번째 줄 중 ${selection.rows.length}줄 · ${result.width} × ${result.height}px${result.plainCount?` · 긴 수식 ${result.plainCount}개는 문자 표기`:''}. 아래 버튼은 이 이미지 그대로 내려받습니다.`;
  $('[data-png-download]').disabled=false;
 }catch(err){if(task===owner&&pngExport===pending){settled=true;disposePng();$('[data-png-status]').textContent='이미지를 만들지 못했습니다. 선택한 범위와 기록은 그대로입니다.';error(/[가-힣]/.test(err.message)?err.message:'이 브라우저에서 PNG를 만들지 못했습니다. 다시 시도하거나 기존 문자·LaTeX 복사를 이용하세요.');}}
 finally{if(task===owner&&(pngExport===pending||!pngExport)){$('[data-png-prepare]').disabled=false;if(settled&&hadFocus&&document.activeElement===document.body)$('[data-png-prepare]').focus({preventScroll:true});measureTask();}}
}
function downloadPng(){
 if(task?.kind!=='png'||pngExport?.owner!==task||!pngExport.blob)return;
 const url=URL.createObjectURL(pngExport.blob),a=document.createElement('a');a.href=url;a.download=`susik-formula-${new Date().toISOString().replace(/[:.]/g,'-')}.png`;document.body.append(a);
 try{a.click();toast('PNG 다운로드를 요청했습니다. 다운로드 목록에서 파일을 확인하세요.');}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);}
}
async function copy(text,trigger){
 const owner=task,request=Symbol(),panel=$('[data-copy-fallback]'),area=$('[data-copy-manual]');
 if(owner?.kind!=='copy'||!panel||!area)return;
 owner.copyRequest=request;panel.hidden=true;area.value='';
 const current=()=>task===owner&&owner.copyRequest===request&&panel.isConnected&&!$('[data-work-task]').hidden;
 const restore=()=>{if(document.activeElement===area)trigger.focus({preventScroll:true});panel.hidden=true;area.value='';measureTask();};
 try{await navigator.clipboard.writeText(text);if(current())toast('복사했습니다.');}
 catch{
  if(!current())return;
  panel.hidden=false;area.value=text;measureTask();
  if([trigger,document.body,area].includes(document.activeElement)){
   area.focus({preventScroll:true});area.select();
   try{if(document.execCommand('copy')){restore();toast('복사했습니다.');return;}}catch{}
  }
  toast('자동 복사에 실패했습니다. 표시된 내용을 직접 선택하여 복사하세요.');
 }
}
for(const type of ['click','change','keydown'])app.addEventListener(type,guardStorageAction,true);
window.addEventListener('storage',e=>{if(e.key===WORK_KEY||e.key===null)storageCurrent();});
window.addEventListener('pageshow',e=>{if(e.persisted)storageCurrent();});
app.addEventListener('toggle',e=>{if(e.target.matches('[data-practice-hint],[data-practice-solution]')&&e.target.closest('[data-work-task]'))measureTask();},true);
app.addEventListener('click',e=>{const button=e.target.closest('button');if(button&&!button.closest('[data-work-task]'))taskTrigger=focusTarget(button);},true);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!e.isComposing&&!task?.inputHistory?.composing&&$('[data-work-task]')&&!$('[data-work-task]').hidden){e.preventDefault();e.stopPropagation();closeTask();}},true);
app.addEventListener('keydown',navigateInputPadTabs);
app.addEventListener('keydown',navigateSheetTabs);
app.addEventListener('keydown',navigateBoardModeTabs);
app.addEventListener('focusout',event=>{
 if(event.target.matches('.work-sheets [role=tab]')&&!event.relatedTarget?.matches?.('.work-sheets [role=tab]'))for(const item of sheetTabs())item.setAttribute('tabindex',item.getAttribute('aria-selected')==='true'?'0':'-1');
 if(event.target.matches('.work-board-tabs [role=tab]')&&!event.relatedTarget?.matches?.('.work-board-tabs [role=tab]'))for(const item of boardModeTabs())item.setAttribute('tabindex',item.getAttribute('aria-selected')==='true'?'0':'-1');
});
app.addEventListener('pointerdown',e=>{if(e.target.matches('[data-work-expression],[data-board-condition],[data-board-definition],[data-practice-answer]')&&e.pointerType==='touch'&&!task?.systemKeyboard)setInputKeyboard(e.target,false,true);if(e.target.closest('[data-adv-key],[data-adv-pad-tab],[data-adv-field-move],[data-work-key],[data-work-pad-tab],[data-work-keyboard],[data-input-undo],[data-input-redo],[data-board-key],[data-board-pad-tab],[data-board-keyboard],[data-practice-key],[data-practice-pad-tab],[data-practice-keyboard],[data-balance-key],[data-balance-pad-tab]'))e.preventDefault();});
app.addEventListener('input',e=>{if(e.target.matches('[data-board-condition],[data-board-definition],[data-board-domain],[data-board-meaning]')){previewContextBoard();return;}if(e.target.matches('[data-logic-field],[data-logic-variable]')){if(e.target.matches('[data-logic-variable]'))$('[data-logic-binding-guide]').textContent='변수 표기를 바꿨습니다. 명제·자연어 뜻은 그대로입니다. 결속 범위를 직접 확인하세요. theta와 θ는 같은 변수입니다.';previewLogic();return;}if(e.target.matches('[data-practice-answer]')){previewPracticeAnswer();return;}if(e.target.matches('[data-adv-input]')&&task?.kind==='advanced'){updateAdvanced(task.entry,e.target.dataset.advInput,e.target.value);refreshCalculusVariables();error('');return;}if(e.target.matches('[data-balance-input]')){task.operand=e.target.value;task.operandPicks=[];clearTimeout(taskTimer);taskTimer=setTimeout(()=>{if(task?.kind==='balance')previewBalance();},100);return;}if(!e.target.matches('[data-work-expression]'))return;queuePreview();});
function previewInput(){if(task?.kind!=='input'||task.inputHistory?.composing)return;const field=$('[data-work-expression]'),raw=field.value;field.setAttribute('aria-invalid','false');try{const p=parseWorkspaceFormula(raw);$('[data-input-preview]').innerHTML=directMath(p.value)+(hasInequality(raw)?`<p class="work-tip">${REAL_INEQUALITY_SCOPE}인 범위의 단일 부등식입니다. 양변 조작의 적용 조건을 확인하세요.</p>`:'');$('[data-input-save]').disabled=false;error('');}catch(err){$('[data-input-preview]').textContent='';$('[data-input-save]').disabled=true;field.setAttribute('aria-invalid',String(Boolean(raw.trim())));error(inputFeedback(raw,err));}task.updateBrackets?.();updateInputPosition(field,true);persistPracticeDraft();measureTask();}
function queuePreview(){clearTimeout(taskTimer);if(!task?.inputHistory?.composing)taskTimer=setTimeout(previewInput,120);}
app.addEventListener('focusin',e=>{if(e.target.matches('[data-adv-input]')&&task?.kind==='advanced'){task.focus=e.target.dataset.advInput;syncAdvancedFieldNav(e.target);}});
app.addEventListener('change',e=>{if(e.target.matches('[data-backup-file]'))readBackupFile(e.target.files?.[0]);});
app.addEventListener('change',e=>{if(e.target.matches('[data-png-option]'))changePngOptions();});
// A confirming double click must not activate a different button after the task disappears.
app.addEventListener('click',e=>{if(suppressRepeatedInputClick&&e.detail>1){e.preventDefault();e.stopImmediatePropagation();$(`[data-work-row="${book.active}"]`)?.focus();return;}suppressRepeatedInputClick=false;},true);
app.addEventListener('change',e=>{if(e.target.matches('[data-board-record-only]')){stashContextBoard();$('.work-board-symbolic').hidden=!task.recordOnly;previewContextBoard();return;}if(e.target.matches('[data-logic-method]')){changeLogicMethod();return;}if(e.target.matches('[data-logic-quantifier],[data-logic-domain],[data-logic-kind]')){previewLogic();return;}if(e.target.matches('[data-adv-option]')&&task?.kind==='advanced'){changeAdvancedOption(e.target);return;}if(e.target.matches('[data-balance-simplify]')&&task?.kind==='balance'){task.simplify=e.target.checked;previewBalance();}});
app.addEventListener('click',e=>{const b=e.target.closest('button');if(!b||b.disabled)return;if(task?.inputHistory?.composing&&b.matches('[data-input-save],[data-work-key],[data-work-keyboard],[data-input-undo],[data-input-redo],[data-draft-context],[data-input-type],[data-aux-use-current]'))return;try{
 if(b.hasAttribute('data-draft-discard')){clearPracticeDraft();return;}
 if(b.hasAttribute('data-draft-recover')){if(task||recoverySource!==draftSource()){toast('현재 입력을 마치거나 원래 연습의 줄을 확인해 주세요.');return;}const draft=recoveryCandidate;recoveryCandidate=null;recoverySource=null;$('[data-draft-recovery]')?.remove();openInput('line',draft);return;}
 if(b.hasAttribute('data-note-edit')){if(guardFoldedNote(+b.dataset.noteEdit,true))return;if((task?.kind==='context-board'||taskCollapsed&&task?.kind==='input')&&preserveWritingTask())return;state.active=+b.dataset.noteEdit;save();render();openNote();}
 if(b.hasAttribute('data-context-board'))openContextBoard();
 if(b.hasAttribute('data-draft-context')){if(!excludePracticeDraft())return;openContextBoard(captureInputDraft());}
 if(b.hasAttribute('data-board-mode')){if(task.mode===b.dataset.boardMode)return;const keyboard=e.detail===0&&document.activeElement===b;stashContextBoard();task.mode=b.dataset.boardMode;drawContextBoard();if(keyboard)focusBoardModeTab(boardModeTabs().find(tab=>tab.dataset.boardMode===task.mode));}
 if(b.hasAttribute('data-board-fix'))focusBoardIssue();
 if(b.hasAttribute('data-board-keyboard'))toggleBoardKeyboard();
 if(b.hasAttribute('data-board-key')){pressInputKey(boardField(),b.dataset.boardKey,task.mode==='condition'?1000:600);previewContextBoard();}
 if(b.hasAttribute('data-board-pad-tab')){task.tab=b.dataset.boardPadTab;preservePadTabFocus(b,()=>{$('[data-board-pad]').innerHTML=inputPad('board',task.tab,true);});measureTask();}
 if(b.hasAttribute('data-board-save'))saveContextBoard();
 if(b.hasAttribute('data-board-logic-open'))openBoardLogic();
 if(b.hasAttribute('data-board-logic-edit'))openBoardLogic(+b.dataset.boardLogicEdit);
 if(b.hasAttribute('data-note-save'))saveNote();
 if(b.hasAttribute('data-logic-symbol')){pressInputKey($('[data-logic-predicate]'),b.dataset.logicSymbol,1000);previewLogic();}
 if(b.hasAttribute('data-logic-template'))fillLogicTemplate(LOGIC_TEMPLATES.find(p=>p.id===b.dataset.logicTemplate));
 if(b.hasAttribute('data-logic-save')){if(task?.kind!=='logic')return;if(task.row!==current())throw Error('현재 줄이 바뀌었습니다. 다시 선택하세요.');const v=readLogic();const r=task.board?.context||current(),old=r.logicStatements||[],kind=$('[data-logic-kind]').value;if(kind)v.kind=kind;else if(task.index!==null&&Object.hasOwn(old[task.index],'kind'))v.kind=old[task.index].kind;else delete v.kind;if(task.index===null&&old.length>=20)throw Error('한 줄에는 기호 조건을 20개까지 보관합니다.');const next=task.index===null?[...old,v]:old.map((entry,i)=>i===task.index?v:entry);if(task.board){r.logicStatements=next;resumeContextBoard(task.board);return;}if(!storageCurrent())throw Error(STORAGE_CHANGED);const priorLogic=r.logicStatements,priorSaveFailed=saveFailed,priorActiveAux=book.activeAuxId,snapshot=JSON.stringify(book);r.logicStatements=next;if(!save()){if(priorLogic===undefined)delete r.logicStatements;else r.logicStatements=priorLogic;book.activeAuxId=priorActiveAux;saveFailed=priorSaveFailed;storageNotice();throw Error(storageConflict?STORAGE_CHANGED:'기호 기록을 저장하지 못했습니다. 작성 내용은 이 창에 남아 있습니다. 같은 버튼으로 다시 시도하세요.');}history.push({book:snapshot,view:null});if(history.length>30)history.shift();render();}
 if(b.hasAttribute('data-linked-dismiss')){linkedPractice=null;$('[data-linked-practice]')?.remove();}
 if(b.hasAttribute('data-practice-preview'))openPracticePreview(b.dataset.practicePreview);
 if(b.hasAttribute('data-practice-start')){
  const p=PRACTICE_PROBLEMS.find(p=>p.id===b.dataset.practiceStart);if(!p)return;
  // Check the destination before clearing the draft, linked prompt or selected sheet.
  if(book.rows.length>=300){toast('한 작업장에는 300줄까지 저장됩니다. 풀이를 복사해 보관하세요.');return;}
  if(preserveWritingTask())return;
  // Undo must restore the selection before leaving an auxiliary sheet.
  const mainIndex=isAux()?(!book.rows[state.sourceIndex]?.archived?Math.min(state.sourceIndex,book.rows.length-1):book.active):null;
  append([{startNew:true,value:p.value,title:p.title,explanation:p.prompt,condition:p.condition,assumptions:[],bindings:{},conditions:[],pendingCases:[],excluded:[],practiceId:p.id,exampleId:null,logicStatements:[]}],{mainIndex,dismissLinked:true});
 }
 if(b.hasAttribute('data-row-remove'))openRowRemoval(+b.dataset.rowRemove);
 if(b.hasAttribute('data-row-remove-confirm'))confirmRowRemoval();
 if(b.hasAttribute('data-deleted-open'))openDeletedRows();
 if(b.hasAttribute('data-row-restore'))restoreDeletedRow(+b.dataset.rowRestore);
 if(b.hasAttribute('data-history-undo'))undo();
 if(b.hasAttribute('data-practice-next'))openPracticeFollowups();
 if(b.hasAttribute('data-practice-resume'))resumePractice(+b.dataset.practiceResume);
 if(b.hasAttribute('data-practice-list-open')&&task?.kind==='practice-followup'){closeTask();const picker=$('[data-practice-picker]');picker.open=true;picker.querySelector('summary').focus();picker.scrollIntoView?.({block:'start'});}
 if(b.hasAttribute('data-practice-open'))openPracticeAnswer();
 if(b.hasAttribute('data-practice-keyboard'))togglePracticeKeyboard();
 if(b.hasAttribute('data-practice-key')){const f=$('[data-practice-answer]');pressInputKey(f,b.dataset.practiceKey,600);previewPracticeAnswer();}
 if(b.hasAttribute('data-practice-pad-tab')){preservePadTabFocus(b,()=>{$('[data-practice-pad]').innerHTML=inputPad('practice',b.dataset.practicePadTab,true);});measureTask();}
 if(b.hasAttribute('data-practice-check')){const r=current(),p=PRACTICE_PROBLEMS.find(p=>p.id===r.practiceId),answer=$('[data-practice-answer]').value;if(!answer.trim()){previewPracticeAnswer();return;}const result=checkPractice(p,answer);if(!storageCurrent())throw Error(STORAGE_CHANGED);const priorAnswer=r.practiceAnswer,priorFeedback=r.practiceFeedback,priorSaveFailed=saveFailed,priorActiveAux=book.activeAuxId,snapshot=JSON.stringify(book);r.practiceAnswer=answer;r.practiceFeedback=result;if(!save()){if(priorAnswer===undefined)delete r.practiceAnswer;else r.practiceAnswer=priorAnswer;if(priorFeedback===undefined)delete r.practiceFeedback;else r.practiceFeedback=priorFeedback;book.activeAuxId=priorActiveAux;saveFailed=priorSaveFailed;storageNotice();throw Error(storageConflict?STORAGE_CHANGED:'답과 확인 결과를 저장하지 못했습니다. 같은 버튼으로 다시 시도하세요.');}history.push({book:snapshot,view:null});if(history.length>30)history.shift();error('');previewPracticeAnswer();renderPractice();renderPracticeProgress();$('[data-history-undo]').disabled=!history.length;}
 if(b.hasAttribute('data-storage-load')){loadLatestWorkspace();return;}
 if(b.hasAttribute('data-save-retry'))save();
 if(b.hasAttribute('data-backup-download'))downloadBackup();
 if(b.hasAttribute('data-backup-open'))openBackup();
 if(b.hasAttribute('data-backup-restore'))restoreBackup();
 if(b.hasAttribute('data-backup-undo'))undo();
 if(b.hasAttribute('data-input-type')){const type=b.dataset.inputType;if((task?.kind==='advanced'&&task.entry.type===type)||(task?.kind==='input'&&type==='expression'&&b.getAttribute('aria-selected')==='true'))return;if(!excludePracticeDraft())return;const draft=task?.kind==='input'?captureInputDraft():task?.expressionDraft;if(task?.kind==='advanced')advancedDrafts[task.entry.type]=task.entry;if(type==='expression')openInput(draft?.mode||'auxiliary',draft);else openAdvanced(type,undefined,draft);}
 if(b.hasAttribute('data-advanced-edit'))openAdvanced(state.entry.type,JSON.parse(JSON.stringify(state.entry)));
 if(b.hasAttribute('data-structured-nav'))navigate(+b.dataset.structuredNav);
 if(b.hasAttribute('data-structured-undo'))undo();
 if(b.hasAttribute('data-structured-input'))openInput();
 if(b.hasAttribute('data-structured-resume'))toggleTools();
 if(b.hasAttribute('data-adv-option'))return;
 if(b.hasAttribute('data-adv-example'))advancedExample();
 if(b.hasAttribute('data-adv-calculate'))calculateAdvanced();
 if(b.hasAttribute('data-adv-pad-tab')){task.tab=b.dataset.advPadTab;preservePadTabFocus(b,()=>{$('[data-adv-pad]').innerHTML=inputPad('adv',task.tab,task.entry.type==='calculus');});measureTask();}
 if(b.hasAttribute('data-adv-key')){const fields=[...app.querySelectorAll('[data-adv-input]')],f=fields.find(f=>f.dataset.advInput===task.focus)||fields[0];if(f){pressInputKey(f,b.dataset.advKey,500);updateAdvanced(task.entry,f.dataset.advInput,f.value);refreshCalculusVariables();error('');}}
 if(b.hasAttribute('data-adv-field-move')){const fields=[...app.querySelectorAll('[data-adv-input]')],index=fields.findIndex(f=>f.dataset.advInput===task.focus),next=index<0?null:fields[index+Number(b.dataset.advFieldMove)];if(next&&next!==fields[index])focusAdvanced(next);}
 if(b.hasAttribute('data-adv-import'))importAdvanced(b);
 if(b.hasAttribute('data-sheet'))switchSheet(b.dataset.sheet,b.matches('.work-sheets [role=tab]')&&e.detail===0&&document.activeElement===b);
 if(b.hasAttribute('data-free-input')&&!preserveWritingTask())openInput('free');
 if(b.hasAttribute('data-new-aux')&&!preserveWritingTask())openInput('auxiliary');
 if(b.hasAttribute('data-aux-use-current'))task.inputHistory.edit(()=>{const f=$('[data-work-expression]');f.value=task.raw;f.focus({preventScroll:true});f.setSelectionRange?.(0,f.value.length);});
 if(b.hasAttribute('data-aux-apply'))openAuxiliaryApply();
 if(b.hasAttribute('data-aux-replacement')){task.pick=+b.dataset.auxReplacement;drawAuxiliaryApply();}
 if(b.hasAttribute('data-aux-confirm'))applyAuxiliary();
 if(b.hasAttribute('data-aux-delete'))openAuxiliaryRemoval();
 if(b.hasAttribute('data-aux-remove-confirm'))confirmAuxiliaryRemoval();
 if(b.hasAttribute('data-operation-group')){const group=b.dataset.operationGroup;operationGroup[operationPage]=group;if(operationPage==='expression'){task.category=group;drawLaws();}else showEquationPage();[...app.querySelectorAll('[data-operation-group]')].find(el=>el.dataset.operationGroup===group)?.focus({preventScroll:true});}
 if(b.hasAttribute('data-equation-mode'))openBalance({mode:b.dataset.equationMode,side:selectionView.side||0,selected:selectionView.scoped?[]:[...selectionView.selected]});
 if(b.dataset.selectedBalance==='transpose')openBalance({mode:'transpose',side:selectionView.side||0,selected:[...selectionView.selected]});
 if(b.hasAttribute('data-operand-term')){const key=b.dataset.operandTerm;task.operandPicks=task.operandPicks.includes(key)?task.operandPicks.filter(k=>k!==key):[...task.operandPicks,key];pickBalanceOperand();redrawBalanceControl(b,'data-operand-term');}
 if(b.hasAttribute('data-history-page'))renderHistory(+b.dataset.historyPage);
 if(b.hasAttribute('data-balance-value')){task.operand=b.dataset.balanceValue;task.operandPicks=[];redrawBalanceControl(b,'data-balance-value');}
 if(b.hasAttribute('data-balance-suggest')){const s=task.suggestions[+b.dataset.balanceSuggest];task.mode=s.operation;task.operand=s.operand;task.operandPicks=[];redrawBalanceControl(b,'data-balance-suggest');}
 if(b.hasAttribute('data-balance-manual')){task.manual=!task.manual;drawBalance();const f=$('[data-balance-input]');f?.focus();f?.setSelectionRange?.(0,f.value.length);}
 if(b.hasAttribute('data-balance-pad-tab')){task.tab=b.dataset.balancePadTab;preservePadTabFocus(b,()=>{$('[data-balance-pad]').innerHTML=inputPad('balance',task.tab);});measureTask();}
 if(b.hasAttribute('data-balance-key')){const f=$('[data-balance-input]');pressInputKey(f,b.dataset.balanceKey,160);task.operand=f.value;task.operandPicks=[];previewBalance();}
 if(b.hasAttribute('data-balance-side')){task.side=+b.dataset.balanceSide;task.selected=[];redrawBalanceControl(b,'data-balance-side');}
 if(b.hasAttribute('data-balance-term')){const i=+b.dataset.balanceTerm;task.selected=task.selected.includes(i)?task.selected.filter(v=>v!==i):[...task.selected,i];redrawBalanceControl(b,'data-balance-term');}
 if(b.hasAttribute('data-balance-apply')){clearTimeout(taskTimer);previewBalance();applyBalance();}
 if(b.hasAttribute('data-equation-case'))openCase(+b.dataset.equationCase);
 if(b.hasAttribute('data-case-continue'))continueCase();
 if(b.hasAttribute('data-case-result-open'))openCaseResult();
 if(b.hasAttribute('data-case-result-save'))saveCaseResult();
 if(b.hasAttribute('data-case-return'))returnFromCase();

 if(b.hasAttribute('data-guided-start'))startGuidedExample(b.dataset.guidedStart);
 if(b.hasAttribute('data-example')){const p=WORK_EXAMPLES.find(p=>p.id===b.dataset.example);if(p.guided){openGuidedExample(p);return;}append([{exampleId:null,startNew:true,value:p.value,title:p.title,explanation:p.goal,logicStatements:[],condition:p.condition,assumptions:['x는 실수',...(p.assumptions||[])],bindings:{},excluded:[],conditions:[],pendingCases:[]}]);}
 if(b.hasAttribute('data-work-row')){const next=+b.dataset.workRow;if(guardFoldedNote(next))return;if((task?.kind==='context-board'||taskCollapsed&&task?.kind==='input')&&(next===state.active||preserveWritingTask()))return;state.active=next;dockExpanded=true;save();render();}
 if(b.hasAttribute('data-copy-menu'))openCopy();
 if(b.hasAttribute('data-png-open'))openPng();
 if(b.hasAttribute('data-png-prepare'))preparePng();
 if(b.hasAttribute('data-png-download'))downloadPng();
 if(b.hasAttribute('data-copy-format')){const format=b.dataset.copyFormat;if(format==='augmented'){if(task?.kind==='copy'&&task.augmented)copy(task.augmented,b);return;}copy(format==='latex'?(current().displayLatex||mathInput(current().value)):format==='text'?(current().displayLatex?current().value:parseWorkspaceFormula(current().value).value):exportWorkspace(book.rows)+(book.auxiliary?.length?'\n\n'+book.auxiliary.map(a=>`[${a.name} · 본식 ${a.sourceIndex+1}번째 줄에서]\n${a.sourceValue}\n\n${caseWorkExport(a.caseWork)}${exportWorkspace(a.rows)}`).join('\n\n'):''),b);}
 if(b.hasAttribute('data-transform-mode')){task=null;editor.begin(b.dataset.transformMode);}
 if(b.hasAttribute('data-transform-substitute'))task.ctx.substitute();
 if(b.hasAttribute('data-task-close'))closeTask();
 if(b.hasAttribute('data-task-fold')){if(b.hasAttribute('data-show-bindings'))peekCurrentBindings();else foldTask();}
 if(b.hasAttribute('data-work-keyboard'))toggleExpressionKeyboard();
 if(b.hasAttribute('data-work-pad-tab')){task.tab=b.dataset.workPadTab;preservePadTabFocus(b,()=>{$('[data-work-pad]').innerHTML=inputPad('work',task.tab,true);});persistPracticeDraft();measureTask();}
 if(b.hasAttribute('data-input-undo'))task.inputHistory.undo();
 if(b.hasAttribute('data-input-redo'))task.inputHistory.redo();
 if(b.hasAttribute('data-work-key'))task.inputHistory.edit(()=>pressInputKey($('[data-work-expression]'),b.dataset.workKey));
 if(b.hasAttribute('data-input-save')){if(task?.kind!=='input')return;const p=parseWorkspaceFormula($('[data-work-expression]').value);if(task.mode==='free')startFreeSolution(p.value,task.context);else if(task.mode==='auxiliary')startAuxiliary(p.value,task.context);else{dockExpanded=true;const continuing=currentPractice()||state.caseWork;if(append([{...(continuing||hasInequality(p.value)?{conditions:current().conditions||[]}:{}),...task.context,startNew:!continuing,value:p.value,title:'직접 입력',explanation:describeOperation(null)}])&&!continuing)focusAppendedRow();}}
 if(b.hasAttribute('data-sub-save')){if(task.raw!==current().value)throw Error('현재 줄이 바뀌었습니다. 다시 선택하세요.');append([substituteMany(task.source,current().bindings||{},$('[data-sub-name]').value,$('[data-sub-definition]').value)]);}
 if(b.hasAttribute('data-expand-all')){task.expansion=preserveOriginalDomain(task.expansion);showTask('전개 과정',`<div class="balance-preview">${task.expansion.map(s=>`<div>${directMath(task.ctx.resultFor(s.value))}</div><p>${esc(s.explanation)}</p>${s.conditions?.length?`<p>유지할 조건: ${esc(s.conditions.join(' · '))}</p>`:''}`).join('')}</div>`,'<button class="primary" data-expansion-apply>적용하기</button>');}
 if(b.hasAttribute('data-expansion-apply')){const ctx=task.ctx;append(task.expansion.map(s=>({...s,value:ctx.resultFor(s.value)})));}
 if(b.hasAttribute('data-law'))selectLaw(+b.dataset.law);
 if(b.hasAttribute('data-law-apply')){const l=task.laws[task.lawIndex],assumptions=[...new Set([...(current().assumptions||[]),...l.conditions])],added=task.required||[];append([{...l,value:task.ctx.resultFor(l.value),assumptions,condition:[current().condition,added.join(' · ')].filter(Boolean).join('; ')}]);}
 }catch(err){if(task)error(err.message);else toast(err.message);}});
function viewport(){const v=window.visualViewport,height=v?.height||window.innerHeight,width=v?.width||window.innerWidth,left=v?.offsetLeft||0,bottom=Math.max(0,window.innerHeight-height-(v?.offsetTop||0));const s=document.documentElement.style;s.setProperty('--visual-height',height+'px');s.setProperty('--visual-width',width+'px');s.setProperty('--visual-left',left+'px');s.setProperty('--visual-bottom',bottom+'px');document.body.classList.toggle('short-viewport',height<550);measureTask();}
window.addEventListener('pagehide',persistPracticeDraft);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')persistPracticeDraft();});
window.addEventListener('resize',viewport);window.visualViewport?.addEventListener('resize',viewport);window.visualViewport?.addEventListener('scroll',viewport);
export function startWorkspace(){return withStorageLock(()=>{if(!workspaceStarted){book=persistence.load();activeAuxId=book.activeAuxId||null;state=book.auxiliary?.find(a=>a.id===activeAuxId)||book;workspaceStarted=true;}else if(!storageCurrent())return;render();viewport();save();if(!recoveryChecked){recoveryChecked=true;recoverySource=draftSource();recoveryCandidate=draftStore.read(recoverySource);if(!recoveryCandidate)draftStore.clear();showPracticeRecovery();}if(linkedExample){const example=linkedExample;linkedExample=null;openGuidedExample(example);}});}
