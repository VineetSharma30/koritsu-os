export const apps = [
  {id:'today', label:'Overview', icon:'overview'},
  {id:'day-plan', label:'Day Plan', icon:'plan', singular:'block'},
  {id:'tasks', label:'Tasks', icon:'tasks', singular:'task'},
  {id:'habits', label:'Habits', icon:'repeat', singular:'habit'},
  {id:'goals', label:'Goals', icon:'goals', singular:'goal'},
  {id:'projects', label:'Projects', icon:'projects', singular:'project'},
  {id:'people', label:'People', icon:'people', singular:'person'},
  {id:'notes', label:'Notes', icon:'notes', singular:'note'},
  {id:'review', label:'Review', icon:'review'},
  {id:'terminal', label:'Terminal', icon:'terminal'},
  {id:'settings', label:'Settings', icon:'settings'}
]
export const themes = [
  {id:'olive', name:'Olive Dusk', colors:['#252d23','#687b54','#c5d397']},
  {id:'blue', name:'Blue Hour', colors:['#222c3a','#5c7599','#a1bddf']},
  {id:'ember', name:'Red August', colors:['#382624','#99664d','#e3b18e']},
  {id:'rose', name:'Rose', colors:['#32252d','#8a6374','#d6adbf']},
  {id:'teal', name:'Teal', colors:['#172d2c','#477b71','#9acfc0']}
]
export const appById = id => apps.find(a=>a.id===id)
export const collections=apps.filter(app=>app.singular)
export const followUpCadences=new Map([[0,'Manual'],[7,'Every week'],[14,'Every two weeks'],[30,'Every 30 days'],[90,'Every 90 days']])
export function searchRecords(data,query,sources=collections){
  const term=query.trim().toLowerCase()
  if(!term)return []
  return sources.flatMap(app=>data[app.id]
    .filter(record=>[record.title,record.details,record.tag].some(value=>value?.toLowerCase().includes(term)))
    .map(record=>({app,record})))
}
export const today = () => dateKey(new Date())
export function dateKey(date) {
  const pad = n => String(n).padStart(2,'0')
  return [date.getFullYear(),pad(date.getMonth()+1),pad(date.getDate())].join('-')
}
export function shift(day,n) {
  const date=new Date(day+'T12:00:00')
  date.setDate(date.getDate()+n)
  return dateKey(date)
}
export const fmt = (day,opts) => new Date(day+'T12:00:00').toLocaleDateString('en-US',opts)
export function weekStart(day) { return shift(day,-((new Date(day+'T12:00:00').getDay()+6)%7)) }
export function recentDays() { return Array.from({length:7},(_,i)=>shift(today(),i-6)) }
export function streak(habit) {
  const set=new Set(habit.days)
  let day=today(),count=0
  if(!set.has(day)) day=shift(day,-1)
  while(set.has(day)){count++;day=shift(day,-1)}
  return count
}
export function dueLabel(day) {
  if(!day) return 'No date'
  if(day===today()) return 'Today'
  if(day===shift(today(),1)) return 'Tomorrow'
  if(day===shift(today(),-1)) return 'Yesterday'
  return fmt(day,{month:'short',day:'numeric'})
}
export const uid = () => globalThis.crypto?.randomUUID?.() || 'id-'+Date.now().toString(36)+Math.random().toString(36).slice(2)
export const esc = s => String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const DB_KEY='koritsu.workspace.v1'
export {DB_KEY}
function initial() {
  const day=today(), tomorrow=shift(day,1), days=n=>Array.from({length:n},(_,i)=>shift(day,-i))
  return {
    version:1, theme:'olive',
    tasks:[
      {id:'brief',title:'Finish the project brief',tag:'Work',priority:'High',due:day},
      {id:'reading',title:'Plan next week’s reading',tag:'Personal',priority:'Medium',due:day},
      {id:'budget',title:'Review monthly budget',tag:'Finance',priority:'Low',due:day}
    ].map(t=>({...t,done:false,details:'',completed:''})),
    habits:[
      {id:'morning',title:'Morning walk',tag:'Wellness',days:days(5),icon:'sunrise'},
      {id:'read',title:'Read 10 pages',tag:'Learning',days:[-6,-5,-3,-2,-1].map(i=>shift(day,i)),icon:'book'},
      {id:'journal',title:'Daily journal',tag:'Mindfulness',days:days(3),icon:'notes'}
    ],
    goals:[{id:'books',title:'Read 12 books this year',details:'Track each book as I finish it.',current:4,target:12,unit:'books',due:shift(day,90)}],
    projects:[{id:'studio',title:'Personal website',details:'Design and launch a home for my work.',status:'In progress',due:shift(day,14)},{id:'shelf',title:'Home library',details:'Organize the shelves and build a reading list.',status:'Planning',due:shift(day,28)}],
    people:[{id:'maya',title:'Maya Chen',details:'Catch up on the design project.',due:tomorrow,tag:'Work',contacted:''},{id:'alex',title:'Alex Rivera',details:'Make plans for a weekend walk.',due:shift(day,3),tag:'Friend',contacted:''}],
    notes:[{id:'ideas',title:'Ideas for a slower morning',details:'Leave the phone on the desk.\\nTake a walk before opening my inbox.'.replace('\\n','\n'),tag:'Personal',updated:day}],
    'day-plan':[{id:'block1',title:'Deep work',due:day,start:'09:00',end:'10:30',tag:'Work'},{id:'block2',title:'Lunch & a walk',due:day,start:'12:30',end:'13:15',tag:'Personal'}],
    review:{}
  }
}
let lastStored = null
const same = (a,b) => JSON.stringify(a)===JSON.stringify(b)

// Apply only this tab's edits to the most recently saved workspace.
function mergeFields(previous,next,current){
  const merged={...current}
  for(const key of Object.keys(next)){
    if(same(previous[key],next[key]))continue
    if(Array.isArray(previous[key]) && Array.isArray(next[key])){
      const removed=previous[key].filter(v=>!next[key].includes(v))
      const added=next[key].filter(v=>!previous[key].includes(v))
      merged[key]=[...new Set([...(current[key]||[]).filter(v=>!removed.includes(v)),...added])]
    }else merged[key]=next[key]
  }
  return merged
}
function mergeWorkspace(previous,next,current){
  const merged={...current,theme:previous.theme===next.theme?current.theme:next.theme}
  for(const {id} of apps.filter(a=>a.singular)){
    const before=new Map(previous[id].map(r=>[r.id,r]))
    const edits=new Map(next[id].map(r=>[r.id,r]))
    const remoteIds=new Set(current[id].map(r=>r.id))
    const added=next[id].filter(r=>!before.has(r.id)&&!remoteIds.has(r.id))
    const kept=current[id].filter(r=>!before.has(r.id)||edits.has(r.id))
    merged[id]=[...added,...kept.map(r=>before.has(r.id)?mergeFields(before.get(r.id),edits.get(r.id),r):r)]
  }
  merged.review={...current.review}
  for(const [week,notes] of Object.entries(next.review)){
    if(!same(previous.review[week],notes))merged.review[week]=mergeFields(previous.review[week]||{},notes,current.review[week]||{})
  }
  return merged
}
export function load() {
  try {
    const raw=localStorage.getItem(DB_KEY)
    if(raw){
      const data=JSON.parse(raw)
      if(data.version===1 && apps.filter(a=>a.singular).every(a=>Array.isArray(data[a.id]))){
        lastStored=raw
        return data
      }
    }
  } catch {}
  const data=initial()
  try{lastStored=JSON.stringify(data);localStorage.setItem(DB_KEY,lastStored)}catch{}
  return data
}
export async function save(data){
  const previous=lastStored
  const persist=()=>{
    const latest=localStorage.getItem(DB_KEY)
    if(latest&&JSON.parse(latest).restoreId!==data.restoreId){
      lastStored=latest
      return JSON.parse(latest)
    }
    const result=latest && previous && latest!==previous?mergeWorkspace(JSON.parse(previous),data,JSON.parse(latest)):data
    const raw=JSON.stringify(result)
    localStorage.setItem(DB_KEY,raw)
    lastStored=raw
    return result
  }
  return globalThis.navigator?.locks ? navigator.locks.request(DB_KEY,{mode:'exclusive'},persist) : persist()
}
// Read, check and apply a user action under the same lock as ordinary saves.
export async function updateWorkspace(expectedRestoreId,edit){
  const apply=()=>{
    const workspace=load()
    if(workspace.restoreId!==expectedRestoreId)throw Error('The workspace was restored. Reopen this item to continue.')
    const issue=edit(workspace)
    if(!issue){
      const raw=JSON.stringify(workspace)
      localStorage.setItem(DB_KEY,raw);lastStored=raw
    }
    return {workspace,issue}
  }
  return globalThis.navigator?.locks?navigator.locks.request(DB_KEY,apply):apply()
}
export function defaults(id) {
  const base={id:uid(),title:'',details:''}
  const extras={
    tasks:{due:today(),tag:'Personal',priority:'Medium',done:false,completed:''},
    habits:{tag:'Personal',days:[],icon:'leaf'},
    goals:{current:0,target:10,unit:'steps',due:''},
    projects:{status:'Planning',due:''},
    people:{tag:'Friend',due:'',contacted:'',cadence:0},
    notes:{tag:'Personal',updated:today()},
    'day-plan':{due:today(),start:'09:00',end:'10:00',tag:'Personal'}
  }
  return {...base,...extras[id]}
}
export function activeTasks(data){return data.tasks.filter(t=>!t.done && t.due && t.due<=today())}
export function duePeople(data){return data.people.filter(p=>p.due && p.due<=shift(today(),7)).sort((a,b)=>a.due.localeCompare(b.due))}
export function toggleHabit(habit,day){habit.days=habit.days.includes(day)?habit.days.filter(d=>d!==day):[...habit.days,day]}
export function recordContact(person,next=''){
  const day=today()
  person.contactDays=[...new Set([...(person.contactDays||(person.contacted?[person.contacted]:[])),day])]
  person.contacted=day;person.due=next
}
