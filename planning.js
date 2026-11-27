import {today,shift} from './model.js'

const minutes=t=>Number(t.slice(0,2))*60+Number(t.slice(3))
const time=n=>[Math.floor(n/60),n%60].map(x=>String(x).padStart(2,'0')).join(':')
export function overlaps(block,blocks){
  return blocks.filter(b=>b.id!==block.id&&b.due===block.due&&b.start<block.end&&b.end>block.start)
    .map(b=>({id:b.id,title:b.title,start:b.start,end:b.end,minutes:Math.min(minutes(b.end),minutes(block.end))-Math.max(minutes(b.start),minutes(block.start))}))
}
export function freeSlot(blocks,day,start,duration,except='',nextDayStart=0){
  // After the last occupied day there is always a free slot.
  for(let n=0;n<=blocks.length+1;n++){
    const due=shift(day,n)
    let from=n===0?minutes(start):nextDayStart
    if(n>0&&from+duration>1439)from=0
    const busy=blocks.filter(b=>b.due===due&&b.id!==except).sort((a,b)=>a.start.localeCompare(b.start))
    for(const b of busy){
      if(from+duration<=minutes(b.start))break
      from=Math.max(from,minutes(b.end))
    }
    if(from+duration<=1439)return {due,start:time(from),end:time(from+duration)}
  }
}
export function scheduleTask(task,blocks){
  const day=task.due&&task.due>today()?task.due:today()
  const now=new Date()
  let from=day===today()?Math.max(540,Math.ceil((now.getHours()*60+now.getMinutes())/15)*15):540
  return {taskId:task.id,title:task.title,tag:task.tag,...freeSlot(blocks,from>=1440?shift(day,1):day,from>=1440?'09:00':time(from),30,'',540)}
}

export function saveEditedRecord(workspace,{kind,base,fields,existing,resolutions={},keepOverlap=''}){
  const latest=existing?workspace[kind].find(r=>r.id===base.id):base
  if(!latest)throw Error('This item was removed in another window.')
  const next={...latest},conflicts=[]
  for(const [key,mine] of Object.entries(fields)){
    const fallback=kind==='people'&&key==='cadence'?0:''
    const before=base[key]??fallback,current=latest[key]??fallback
    if(existing&&mine===before)continue
    if(existing&&current!==before&&current!==mine){
      const choice=resolutions[key]
      if(!choice||choice.current!==current||choice.mine!==mine){conflicts.push({key,mine,current});continue}
      if(choice.use==='current')continue
    }
    next[key]=mine
  }
  if(conflicts.length)return {conflicts}
  if(kind==='day-plan'){
    if(next.start>=next.end)throw Error('End time must follow start time.')
    if(!existing&&next.taskId&&!workspace.tasks.some(t=>t.id===next.taskId))throw Error('The linked task was removed.')
    if(!existing||['due','start','end'].some(k=>next[k]!==latest[k])){
      const collisions=overlaps(next,workspace[kind])
      const signature=JSON.stringify([next.due,next.start,next.end,collisions])
      if(collisions.length&&keepOverlap!==signature){
        return {collisions,signature,slot:freeSlot(workspace[kind],next.due,next.start,minutes(next.end)-minutes(next.start),next.id)}
      }
    }
  }
  if(kind==='notes')next.updated=today()
  if(existing)Object.assign(latest,next);else workspace[kind].unshift(next)
}
