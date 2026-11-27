import {apps,appById,themes,esc,today,shift,weekStart,defaults,load,save,DB_KEY,toggleHabit,recordContact,updateWorkspace} from './model.js'
import {scheduleTask,saveEditedRecord} from './planning.js'
import {icon} from './icons.js'
import {pageHead,dashboard} from './desktop.js'
import {collection,collectionBody,reviewView,fullTerminal} from './views.js'
import {itemForm} from './forms.js'
import {execute,completeCommand,suggestCommand,suggestFlags,RecordMatches} from './terminal.js'
import {settingsView,commandReference} from './settings.js'
import {applySetting,profile,validateSetting} from './profile.js'
import {confirmSetting} from './login.js'
import {matchShortcut} from './shortcuts.js'
import {transcriptKey,windowFromLocation} from './sessions.js'
import {effectiveTheme,wallpaperKey,matchKey,setMatching} from './appearance.js'
import {reviewFields,draftPrefix,writeDraft,clearSavedDraft,draftStatus} from './review-drafts.js'


const shell=document.querySelector('#shell'),overlay=document.querySelector('#overlay')
let data=load(),route=readRoute(),lastOpener,toastTimer,persisted=true,currentDay=today()
let writeVersion=0,pendingWrites=0
const state={filter:'All',query:'',date:today(),week:weekStart(today()),noteId:'',settings:'workspace',commandQuery:''}
const windowId=windowFromLocation(location)
const sessionKey=transcriptKey(windowId)
let session={lines:[],hiddenLines:0,input:''},historyIndex=-1,draft=''
try{
  const saved=JSON.parse(sessionStorage.getItem(sessionKey))
  if(Array.isArray(saved?.lines))session={...session,...saved}
}catch{}
function readRoute(){return location.pathname.split('/').filter(Boolean)[0]||'today'}
function notify(text){
  const toast=document.getElementById('toast')
  toast.textContent=text;toast.classList.add('visible')
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>toast.classList.remove('visible'),3400)
}
function commit(){
  const version=++writeVersion
  pendingWrites++
  return save(structuredClone(data)).then(saved=>{
    if(version===writeVersion && JSON.stringify(saved)!==JSON.stringify(data)){data=saved;render()}
    persisted=true
    return true
  }).catch(()=>{persisted=false;report('');return false}).finally(()=>pendingWrites--)
}
function report(text){notify(persisted?text:'Browser storage is unavailable. Changes last for this session.')}
function rememberTerminal(){try{sessionStorage.setItem(sessionKey,JSON.stringify(session))}catch{}}
function bindSuggestions(input){
  const ghost=input.parentElement.querySelector('.term-ghost'),prefix=ghost.firstElementChild,suffix=ghost.lastElementChild
  const row=document.createElement('div')
  row.className='term-options';row.hidden=true;row.setAttribute('role','group')
  input.form.after(row)
  let composing=false,lastText=null,options=null,selected=0
  const atEnd=()=>!composing&&document.activeElement===input&&input.selectionStart===input.value.length&&input.selectionEnd===input.value.length
  function refresh(){
    const text=atEnd()?input.value:null
    if(text!==lastText){
      lastText=text;selected=0;options=text?suggestFlags(text):null
      const scroll=row.parentElement,atBottom=scroll.scrollHeight-scroll.scrollTop-scroll.clientHeight<3
      row.replaceChildren();row.hidden=!options
      if(options){
        const label=document.createElement('span')
        label.textContent=options.label;row.setAttribute('aria-label',options.label);row.append(label)
        options.choices.forEach(({label},i)=>{
          const button=document.createElement('button')
          button.type='button';button.tabIndex=-1;button.dataset.choice=i
          button.textContent=label;button.disabled=!!options.preview;row.append(button)
        })
        if(atBottom)scroll.scrollTop=scroll.scrollHeight
      }
    }
    const activeChoice=options&&!options.preview?options.choices[selected]:null
    for(const button of row.querySelectorAll('button'))button.classList.toggle('selected',!!activeChoice&&Number(button.dataset.choice)===selected)
    const suggestion=activeChoice?.line||(text?suggestCommand(text,session.lines,options):'')
    prefix.textContent=suggestion?input.value:''
    suffix.textContent=suggestion.slice(input.value.length)
    ghost.hidden=!suffix.textContent
    ghost.scrollLeft=input.scrollLeft
    return suggestion
  }
  function accept(value){
    input.value=value
    input.setSelectionRange(value.length,value.length)
    input.dispatchEvent(new Event('input',{bubbles:true}))
  }
  input.addEventListener('keydown',e=>{
    if(e.altKey&&!e.shiftKey&&!e.ctrlKey&&!e.metaKey&&!e.isComposing&&atEnd()&&
       ['ArrowDown','ArrowUp'].includes(e.key)&&options&&!options.preview){
      e.preventDefault();e.stopPropagation()
      selected=(selected+(e.key==='ArrowDown'?1:-1)+options.choices.length)%options.choices.length
      refresh();return
    }
    if(!['Tab','ArrowRight'].includes(e.key)||e.shiftKey||e.ctrlKey||e.altKey||e.metaKey||e.isComposing||!atEnd())return
    const value=refresh()||(e.key==='Tab'&&completeCommand(input.value))
    if(value){e.preventDefault();accept(value)}
  })
  suffix.addEventListener('pointerdown',e=>{if(e.button===0)e.preventDefault()})
  suffix.addEventListener('click',()=>{const value=refresh();if(value)accept(value)})
  row.addEventListener('pointerdown',e=>{if(e.button===0)e.preventDefault()})
  row.addEventListener('click',e=>{
    const button=e.target.closest('button')
    if(button&&options&&!options.preview)accept(options.choices[Number(button.dataset.choice)].line)
  })
  for(const event of ['focus','input','selectionchange','select','pointerup','keyup'])input.addEventListener(event,refresh)
  input.addEventListener('blur',()=>{lastText=null;options=null;row.hidden=true;ghost.hidden=true;suffix.textContent=''})
  input.addEventListener('scroll',()=>{ghost.scrollLeft=input.scrollLeft})
  input.addEventListener('compositionstart',()=>{composing=true;refresh()})
  input.addEventListener('compositionend',()=>{composing=false;refresh()})
}
function render(){
  document.documentElement.dataset.theme=effectiveTheme(data.theme)
  const active=document.activeElement
  const reflection=active?.matches('#review-form textarea')&&active.form.dataset.week===state.week
    ?{field:active.name,start:active.selectionStart,end:active.selectionEnd,direction:active.selectionDirection}:null
  const oldInput=document.getElementById('term-input'),hadFocus=oldInput&&document.activeElement===oldInput
  const selection=hadFocus?[oldInput.selectionStart,oldInput.selectionEnd,oldInput.selectionDirection]:null
  const app=appById(route)
  document.title=(app?.label||'Page not found')+' · Koritsu OS'
  document.body.classList.toggle('shell-terminal',route==='terminal')
  document.body.dataset.app=app?.id||''
  let body
  if(!app)body='<h1>App not found</h1><a href="/today" class="button outline">Return to overview</a>'
  else if(route==='terminal')body=fullTerminal(data,session)
  else{
    const content=route==='today'?dashboard(data,session):route==='review'?reviewView(data,state.week):
      route==='settings'?settingsView(state.settings,state.commandQuery,data):collection(route,data,state)
    body=pageHead(route,data,state.date)+content
  }
  shell.innerHTML=`<main id="workspace" class="workspace ${route==='today'?'home-page':'inner-page'}">${body}</main>`
  if(reflection){
    const field=document.querySelector('#review-form').elements[reflection.field]
    field.focus({preventScroll:true})
    field.setSelectionRange(reflection.start,reflection.end,reflection.direction)
  }

  const input=document.getElementById('term-input')
  if(input){
    input.value=session.input;input.classList.toggle('filled',!!session.input)
    bindSuggestions(input)
    if(hadFocus){input.focus({preventScroll:true});input.setSelectionRange(...selection)}
  }
  const scroller=document.querySelector('.terminal-scroll')
  if(scroller&&session.lines.length>session.hiddenLines)scroller.scrollTop=scroller.scrollHeight
}
function navigate(id){
  if(!appById(id))return
  dismiss(false)
  parent.postMessage({type:'koritsu-open',id},location.origin)
}
function renderCollection(){
  const target=document.getElementById('collection-body')
  if(target)target.innerHTML=collectionBody(route,data,state)
}
function dismiss(focus=true){
  if(!overlay.firstChild)return
  const pending=overlay.querySelector('#item-form')?.editState?.terminalLine
  if(pending){pending.text='Block creation cancelled.';rememberTerminal();render()}
  const dlg=overlay.querySelector('dialog')
  if(dlg?.open)dlg.close()
  overlay.replaceChildren();document.body.classList.remove('dialog-open')
  if(focus&&lastOpener?.isConnected)lastOpener.focus()
}
function openDialog(title,body,ico,extra=''){
  if(!overlay.firstChild)lastOpener=document.activeElement
  dismiss(false)
  overlay.innerHTML=`<dialog class="modal ${extra}" aria-labelledby="dialog-title"><div class="dialog-head"><span class="panel-icon">${icon(ico,18)}</span><h2 id="dialog-title">${esc(title)}</h2><button type="button" class="icon-button" aria-label="Close dialog" data-action="dismiss">${icon('x',18)}</button></div>${body}</dialog>`
  const dlg=overlay.querySelector('dialog')
  dlg.addEventListener('cancel',e=>{e.preventDefault();dismiss()})
  dlg.addEventListener('click',e=>{if(e.target===dlg){const b=dlg.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dismiss()}})
  document.body.classList.add('dialog-open');dlg.showModal()
  const first=dlg.querySelector('[name="title"], [data-action="follow-next-week"], .theme-option.selected, .launcher-grid a')
  if(first)first.focus()
}
function openItem(kind,id,status,prefill={}){
  const app=appById(kind)
  const existing=id?data[kind]?.find(x=>x.id===id):null
  if(!app?.singular || (id&&!existing))return
  const record=existing||{...defaults(kind),...prefill}
  if(!existing&&kind==='day-plan'&&!prefill.due)record.due=state.date
  if(!existing&&kind==='projects'&&status)record.status=status
  openDialog((existing?'Edit ':'New ')+app.singular,itemForm(kind,record,!!existing),app.icon)
  const form=overlay.querySelector('#item-form')
  form.editState={kind,existing:!!existing,base:{...record},restoreId:data.restoreId}
}
function followUp(person,justContacted=false){
  const next=shift(today(),person.cadence||7)
  openDialog('Set next follow-up',`<form id="follow-up-form" data-id="${esc(person.id)}"><p>${justContacted?'Contact recorded for ':''}<strong>${esc(person.title)}</strong></p>
    <button type="button" class="button outline" data-action="follow-next-week" data-day="${next}" data-id="${esc(person.id)}">${icon('plan',15)}${person.cadence&&person.cadence!==7?'In '+esc(person.cadence)+' days':'Next week'}</button>
    <label class="form-field">Pick a date<input name="due" type="date" value="${esc(person.due||next)}" required></label><p class="form-error" role="alert"></p>
    <div class="form-actions"><span></span><button type="button" class="button outline" data-action="dismiss">${justContacted?'Skip':'Cancel'}</button><button class="button primary">Set date</button></div></form>`,'plan')
  overlay.querySelector('#follow-up-form').editState={kind:'people',existing:true,base:{...person},restoreId:data.restoreId}
}
function focusPerson(id){
  const name=[...document.querySelectorAll('.contact-profile .card-name')].find(b=>b.dataset.id===id)
  name?.focus({preventScroll:true});name?.closest('article')?.scrollIntoView({block:'nearest'})
  return name
}
function setTheme(id){
  if(!themes.some(t=>t.id===id))return
  setMatching(false);data.theme=id;commit();document.documentElement.dataset.theme=id
}
function showEditIssue(form,issue){
  let panel=form.querySelector('.edit-issue')
  if(!panel){panel=document.createElement('section');panel.className='edit-issue';form.querySelector('.form-error').before(panel)}
  form.editState.issue=issue
  if(issue.conflicts){
    panel.innerHTML='<h3>Changed in another window</h3><p>Choose which value to save for each field.</p>'+issue.conflicts.map(({key,mine,current},i)=>{
      const control=form.elements[key],label=control.labels[0]?.textContent||key
      const valueText=v=>esc(control.options?[...control.options].find(o=>o.value===String(v))?.textContent??v:v)||'(empty)'
      return `<fieldset class="field-conflict"><legend>${esc(label)}</legend>${[['mine','Your edit',mine],['current','Latest saved',current]].map(([use,caption,value])=>
        `<label><input type="radio" required name="resolve-${i}" data-resolution="${i}" value="${use}"><span><small>${caption}</small>${valueText(value)}</span></label>`
      ).join('')}</fieldset>`
    }).join('')
    panel.querySelector('input').focus()
  }else{
    const s=issue.slot
    panel.innerHTML='<h3>Time already booked</h3>'+issue.collisions.map(c=>`<p>${esc(c.title)} · ${esc(c.start)}–${esc(c.end)} · ${c.minutes} min overlap</p>`).join('')+
      `<p>Next free time · ${s.due===form.elements.due.value?'':esc(s.due)+' '}${esc(s.start)}–${esc(s.end)}</p><div class="issue-actions"><button type="button" class="button primary" data-action="move-block">Move to next free time</button><button type="button" class="button outline" data-action="keep-block">Keep both</button></div>`
    panel.querySelector('button').focus()
  }
}
async function submitItem(e){
  e.preventDefault()
  const elem=e.target,edit=elem.editState,kind=edit.kind
  if(elem.dataset.saving)return
  const followUpOnly=elem.id==='follow-up-form'
  const fields=followUpOnly?{due:elem.elements.due.value}:{}
  for(const control of elem.querySelectorAll('.form-grid [name]'))fields[control.name]=control.value.trim()
  const error=elem.querySelector('.form-error')
  if(!followUpOnly&&!fields.title){error.textContent='Enter a title.';elem.elements.title.focus();return}
  if(kind==='day-plan'&&fields.end<=fields.start){error.textContent='End time must follow start time.';return}
  if(kind==='goals'){fields.current=Number(fields.current);fields.target=Number(fields.target)}
  if('cadence' in fields)fields.cadence=Number(fields.cadence)
  const resolutions=edit.resolutions||{}
  for(const choice of elem.querySelectorAll('[data-resolution]:checked')){
    const conflict=edit.issue.conflicts[Number(choice.dataset.resolution)]
    resolutions[conflict.key]={...conflict,use:choice.value}
  }
  edit.resolutions=resolutions
  elem.dataset.saving='true';error.textContent=''
  try{
    const result=await updateWorkspace(edit.restoreId,workspace=>elem.isConnected?saveEditedRecord(workspace,{...edit,fields}):{cancelled:true})
    data=result.workspace
    if(!elem.isConnected)return
    if(result.issue){showEditIssue(elem,result.issue);return}
    if(edit.terminalLine){
      const block=data[kind].find(b=>b.id===edit.base.id)
      edit.terminalLine.text=`Added block “${block.title}” · ${block.due} ${block.start}–${block.end}.`
      delete edit.terminalLine;rememberTerminal()
    }
    if(kind==='notes')state.noteId=edit.base.id
    if(kind==='day-plan'&&route==='day-plan')state.date=data[kind].find(block=>block.id===edit.base.id).due
    dismiss();render()
    if(followUpOnly){focusPerson(edit.base.id);notify('Follow-up scheduled.')}
    else notify((edit.existing?'Updated ':'Created ')+appById(kind).singular+'.')
  }catch(err){error.textContent=err.message}
  finally{delete elem.dataset.saving}
}
let terminalBusy=false
function chooseTerminalRecord(command,matches){
  openDialog('Choose a record',`<div class="terminal-choices"><p>Matches for “${esc(matches.query)}”</p>${matches.records.map(r=>{
    const details=[r.due?'Due '+r.due:'',r.start&&r.end?r.start+'–'+r.end:'',r.priority,r.done===undefined?'':r.done?'Complete':'Open',
      r.status,r.tag,r.target?`${r.current}/${r.target} ${r.unit||''}`:'',r.updated?'Edited '+r.updated:'',r.id].filter(Boolean).join(' · ')
    return `<button type="button" data-pick="${esc(r.id)}"><strong>${esc(r.title)}</strong><small>${esc(details)}</small></button>`
  }).join('')}</div>`,'terminal')
  const panel=overlay.querySelector('.terminal-choices'),buttons=[...panel.querySelectorAll('button')]
  buttons[0].focus()
  panel.addEventListener('click',e=>{
    const pick=e.target.closest('[data-pick]');if(!pick)return
    dismiss(false);terminalRun(command,pick.dataset.pick)
  })
  panel.addEventListener('keydown',e=>{
    const i=buttons.indexOf(e.target)
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();buttons[(i+buttons.length+(e.key==='ArrowDown'?1:-1))%buttons.length].focus()}
    if(e.key==='ArrowRight'){e.preventDefault();buttons[i]?.click()}
  })
}
async function terminalRun(command,selectedId){
  if(!command.trim()||terminalBusy)return
  let result,error=false,blockForm
  try{
    result=execute(command,{data,route,navigate,setTheme,commit,history:session.lines,selectedId,prepareBlock:true,
      lock:()=>parent.postMessage({type:'koritsu-workspace-action',action:'lock'},location.origin)})
    if(result?.setting){
      terminalBusy=true
      const {key,value}=result.setting,generation=data.restoreId
      if(await confirmSetting(key,value)){
        await applySetting(key,value,generation);data=load();result='Updated '+key+' to '+value+'.'
      }else result='Setting change cancelled.'
    }
    if(result?.block){
      terminalBusy=true
      const block=result.block
      const saved=await updateWorkspace(data.restoreId,w=>saveEditedRecord(w,{kind:'day-plan',base:block,fields:block}))
      data=saved.workspace
      if(saved.issue){
        openItem('day-plan',null,null,block)
        blockForm=overlay.querySelector('#item-form');showEditIssue(blockForm,saved.issue)
        result='Time overlap. Choose a new time or keep both blocks.'
      }else result='Added block “'+block.title+'”.'
    }
  }catch(e){
    if(e instanceof RecordMatches){chooseTerminalRecord(command,e);return}
    result=e.message;error=true
  }finally{terminalBusy=false}
  if(result?.clear)session.hiddenLines=session.lines.length
  else {
    const line={command,text:String(result),error}
    session.lines.push(line)
    if(blockForm)blockForm.editState.terminalLine=line
    if(session.lines.length>80){session.lines.shift();session.hiddenLines=Math.max(0,session.hiddenLines-1)}
  }
  session.input=''
  historyIndex=-1;draft='';rememberTerminal();render()
  if(!overlay.firstChild)document.getElementById('term-input')?.focus({preventScroll:true})
  if(!persisted)report('')
}
function shiftDate(n){if(route==='review')state.week=shift(state.week,n*7);else state.date=shift(state.date,n);render()}
function actions(action,el){
  const id=el.dataset.id
  switch(action){
    case 'settings-section':
      state.settings=el.dataset.section;render()
      document.querySelector('.settings-nav [aria-pressed="true"]').focus({preventScroll:true});break
    case 'workspace-control':
      parent.postMessage({type:'koritsu-workspace-action',action:el.dataset.control},location.origin);break
    case 'open-terminal':navigate('terminal');break
    case 'dismiss':dismiss();break
    case 'add-task':openItem('tasks');break
    case 'schedule-task':{
      const t=data.tasks.find(t=>t.id===id);if(t)openItem('day-plan',null,null,scheduleTask(t,data['day-plan']));break
    }
    case 'linked-task':parent.postMessage({type:'koritsu-open-record',app:'tasks',id},location.origin);break
    case 'move-block':case 'keep-block':{
      const form=el.form,edit=form.editState
      if(action==='move-block')for(const [key,value] of Object.entries(edit.issue.slot))form.elements[key].value=value
      edit.keepOverlap=action==='keep-block'?edit.issue.signature:''
      form.requestSubmit();break
    }
    case 'add':openItem(route,null,el.dataset.status);break
    case 'edit':openItem(el.dataset.kind,id);break
    case 'review-task':{
      const next=document.querySelector('#review-form [name=next]')
      const text=(next.value.slice(next.selectionStart,next.selectionEnd).trim()||next.value.trim())
      const firstLine=text.split(/\r?\n/)[0].trim()
      if(text)openItem('tasks',null,null,{title:firstLine.slice(0,220),details:text!==firstLine||text.length>220?text:'',due:''})
      break
    }
    case 'follow-up':{const p=data.people.find(p=>p.id===id);if(p)followUp(p);break}
    case 'follow-next-week':el.form.elements.due.value=el.dataset.day;el.form.requestSubmit();break
    case 'task-check':{
      const t=data.tasks.find(x=>x.id===id);if(!t)break
      t.done=!t.done;t.completed=t.done?today():''
      commit();render();report(t.done?'Task completed.':'Task reopened.');break
    }
    case 'habit-day':{
      const h=data.habits.find(x=>x.id===id);if(!h)break
      toggleHabit(h,el.dataset.day);commit();render();report('Habit tracker updated.');break
    }
    case 'goal-plus':{
      const g=data.goals.find(x=>x.id===id);if(!g)break
      g.current=Math.min(g.target,g.current+1);commit();render();report('Goal progress saved.');break
    }
    case 'contacted':{
      const p=data.people.find(x=>x.id===id);if(!p)break
      recordContact(p);commit();render();focusPerson(id);followUp(p,true);break
    }
    case 'reset-search':state.query='';render();document.querySelector('#search')?.focus();break
    case 'read-note':
      state.noteId=id;renderCollection()
      document.querySelector('.note-index [aria-pressed="true"]')?.focus({preventScroll:true})
      break
    case 'pick-day':
      state.date=el.dataset.day;render()
      document.querySelector('.plan-week [aria-pressed="true"]')?.focus({preventScroll:true})
      break
    case 'filter':state.filter=el.dataset.filter;render();document.querySelector('.tabs .selected')?.focus();break
    case 'prev-date':shiftDate(-1);break
    case 'next-date':shiftDate(1);break
    case 'terminal-help':terminalRun('help');break
    case 'request-delete':{
      const k=el.dataset.kind,r=data[k]?.find(x=>x.id===id);if(!r)break
      openDialog('Delete '+appById(k).singular,`<div class="delete-content"><p>Delete “${esc(r.title)}” from your workspace?</p><div class="form-actions"><span></span><button class="button outline" data-action="edit" data-kind="${k}" data-id="${esc(id)}">Cancel</button><button class="button danger" data-action="delete" data-kind="${k}" data-id="${esc(id)}">Delete</button></div></div>`,'trash');break
    }
    case 'delete':{
      const k=el.dataset.kind;data[k]=data[k].filter(x=>x.id!==id);commit();dismiss();render();report('Item deleted.');break
    }
  }
}
document.addEventListener('click',e=>{
  if(route==='terminal'&&e.target.closest('.terminal-scroll')&&!e.target.closest('input,a,button')&&!window.getSelection()?.toString()){
    document.getElementById('term-input')?.focus({preventScroll:true})
  }
  const el=e.target.closest('[data-action],a[href]')
  if(!el || e.defaultPrevented)return
  if(el.tagName==='A'){
    if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||e.button!==0||el.target==='_blank')return
    const dest=new URL(el.href)
    if(dest.origin!==location.origin)return
    const id=dest.pathname.split('/').filter(Boolean)[0]
    if(appById(id)){e.preventDefault();navigate(id)}
  }else actions(el.dataset.action,el)
})
document.addEventListener('input',e=>{
  const form=e.target.form
  if(form?.editState?.issue&&(e.target.closest('.form-grid')||form.id==='follow-up-form'&&e.target.name==='due')){
    form.querySelector('.edit-issue')?.remove()
    form.editState.issue=null;form.editState.keepOverlap=''
  }
  if(e.target.id==='command-search'){
    state.commandQuery=e.target.value;document.querySelector('#command-reference').innerHTML=commandReference(state.commandQuery)
  }
  if(e.target.form?.id==='review-form'&&reviewFields.includes(e.target.name)){
    const form=e.target.form
    writeDraft(form.dataset.week,e.target.name,e.target.value)
    form.querySelector('#draft-status').textContent=draftStatus(form.dataset.week)
    form.querySelector('[data-action="review-task"]').disabled=!form.elements.next.value.trim()
  }
  if(e.target.id==='search'){state.query=e.target.value;renderCollection()}
  if(e.target.id==='term-input'){session.input=e.target.value;e.target.classList.toggle('filled',!!e.target.value);rememberTerminal()}
})
document.addEventListener('change',e=>{
  if(e.target.id==='selected-date'&&e.target.value){
    if(route==='review')state.week=weekStart(e.target.value);else state.date=e.target.value
    render()
  }
})
document.addEventListener('submit',async e=>{
  const f=e.target
  if(f.id==='profile-settings'){
    e.preventDefault()
    const feedback=f.querySelector('.profile-feedback'),name=f.elements.displayName,style=f.elements.loginStyle.value
    try{
      validateSetting('name',name.value);validateSetting('login',style)
      const changeName=name.value.trim()!==name.defaultValue,changeStyle=!f.querySelector('[name=loginStyle]:checked').defaultChecked
      const displayName=name.value.trim()
      const result=await updateWorkspace(data.restoreId,w=>{
        w.profile??={}
        if(changeName)w.profile.displayName=displayName
        if(changeStyle)w.profile.loginStyle=style
      })
      data=result.workspace;render();document.querySelector('.profile-feedback').textContent='Profile saved.'
    }catch(err){feedback.textContent=err.message}
    return
  }
  if(f.id==='item-form'||f.id==='follow-up-form')submitItem(e)
  if(f.classList.contains('terminal-form')){e.preventDefault();terminalRun(document.getElementById('term-input').value)}
  if(f.id==='review-form'){
    e.preventDefault()
    const week=f.dataset.week,values=Object.fromEntries(new FormData(f))
    data.review[week]=values
    if(await commit()){
      clearSavedDraft(week,values)
      if(state.week===week)render()
      report('Weekly review saved.')
    }
  }
})
function workspaceContext(x,y){parent.postMessage({type:'koritsu-context',x,y},location.origin)}
document.addEventListener('contextmenu',e=>{
  e.preventDefault();workspaceContext(e.clientX,e.clientY)
})
document.addEventListener('keydown',e=>{
  const shortcut=matchShortcut(e)
  if(shortcut){
    e.preventDefault()
    if(e.repeat)return
    if(shortcut==='workspace-menu'){
      const box=e.target.getBoundingClientRect()
      workspaceContext(box.left+12,box.top+12)
    }else if(overlay.firstChild&&shortcut!=='lock'){if(shortcut==='launcher')dismiss()}
    else parent.postMessage({type:'koritsu-workspace-action',action:shortcut},location.origin)
    return
  }
  if(e.key==='Escape'&&!document.querySelector('dialog[open]'))parent.postMessage({type:'koritsu-return-desktop'},location.origin)
  if(e.target.id==='term-input'&&!e.isComposing){
    const input=e.target
    if(e.ctrlKey&&!e.altKey&&!e.metaKey&&!e.shiftKey&&e.key.toLowerCase()==='l'){
      e.preventDefault();session.hiddenLines=session.lines.length;rememberTerminal();render();return
    }
  }
  if(e.target.id==='term-input' && ['ArrowUp','ArrowDown'].includes(e.key) && session.lines.length){
    e.preventDefault()
    if(historyIndex===-1)draft=e.target.value
    if(e.key==='ArrowUp')historyIndex=Math.min(historyIndex+1,session.lines.length-1)
    else historyIndex=Math.max(-1,historyIndex-1)
    e.target.value=historyIndex===-1?draft:session.lines[session.lines.length-1-historyIndex].command
    e.target.dispatchEvent(new Event('input',{bubbles:true}))
  }
})
function updateAppearance(){
  data.theme=load().theme
  document.documentElement.dataset.theme=effectiveTheme(data.theme)

}
window.addEventListener('storage',e=>{
  if(route==='review'&&e.key?.startsWith(draftPrefix+state.week+'.'))render()
  if(e.key===DB_KEY && !pendingWrites){
    const fresh=load()
    const sameContent=JSON.stringify({...fresh,theme:data.theme})===JSON.stringify(data)
    data=fresh
    const form=document.querySelector('#profile-settings')
    if(form){
      const p=profile(data),name=form.elements.displayName
      if(name.value===name.defaultValue)name.value=p.name
      name.defaultValue=p.name
      const radios=[...form.querySelectorAll('[name=loginStyle]')],dirty=radios.some(r=>r.checked!==r.defaultChecked)
      const selected=dirty?form.elements.loginStyle.value:p.style
      for(const r of radios){r.defaultChecked=r.value===p.style;r.checked=r.value===selected}
    }
    if(sameContent||route==='settings')updateAppearance();else render()
  }
  if(e.key===wallpaperKey||e.key===matchKey)updateAppearance()
})
const backBar=document.createElement('nav')
backBar.className='page-navigation'
backBar.setAttribute('aria-label','Desktop navigation')
backBar.innerHTML=`<a href="/${route}">${icon('left',15)} Restore window</a>`
if(route!=='terminal')document.body.prepend(backBar)
backBar.addEventListener('click',e=>{
  if(!e.target.closest('a')||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return
  e.preventDefault();e.stopPropagation();parent.postMessage({type:'koritsu-return-desktop'},location.origin)
})
window.addEventListener('message',e=>{
  if(e.origin!==location.origin||e.source!==parent)return
  if(e.data?.type==='koritsu-clear-terminal'&&route==='terminal')terminalRun('clear')
  if(e.data?.type==='koritsu-appearance')updateAppearance()
  if(e.data?.type==='koritsu-record'){
    const id=e.data.id
    if(route==='review'){
      if(!Object.hasOwn(data.review,id)){notify('This review is no longer available.');return}
      state.week=id;render();document.querySelector('#review-form textarea')?.focus();return
    }
    const record=data[route]?.find?.(r=>r.id===id)
    if(!record){notify('This item is no longer available.');return}
    const currentForm=overlay.querySelector('#item-form')
    if(currentForm?.editState?.kind===route&&currentForm.dataset.id===id&&currentForm.editState.restoreId===data.restoreId){
      currentForm.elements.title.focus();return
    }
    dismiss(false);state.query='';state.filter='All'
    if(route==='notes')state.noteId=id
    if(route==='day-plan')state.date=record.due
    render()
    if(route==='people')focusPerson(id)
    else if(route==='notes')document.querySelector('.note-index [aria-pressed="true"]')?.focus()
    else openItem(route,id)
  }
  if(e.data?.type==='koritsu-page-mode')document.body.classList.toggle('page-content',e.data.page===true)
})
parent.postMessage({type:'koritsu-app-ready'},location.origin)
const focusWindow=()=>parent.postMessage({type:'koritsu-focus'},location.origin)
let nearDock=false
function reportDockProximity(near){
  if(near===nearDock)return
  nearDock=near
  parent.postMessage({type:'koritsu-dock-proximity',near},location.origin)
}
document.addEventListener('pointermove',e=>{
  if(!document.body.classList.contains('page-content')||e.pointerType==='touch')return
  reportDockProximity(e.clientY>=innerHeight-88)
},{passive:true})
document.documentElement.addEventListener('pointerleave',()=>reportDockProximity(false))
document.addEventListener('pointerdown',focusWindow,true)
// A restored iframe can receive focus during loading. Only user input raises a window.
document.addEventListener('keydown',e=>{if(e.key==='Tab')focusWindow()},true)
setInterval(()=>{if(currentDay!==today()){currentDay=today();if(route==='today')render()}},20000)
render()
