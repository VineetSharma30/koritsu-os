import test from 'node:test'
import assert from 'node:assert/strict'
import {freeSlot,overlaps,saveEditedRecord} from '../planning.js'

const day='2032-01-01'
const block=(id,start,end,due=day)=>({id,title:id,start,end,due})

test('saving a draft keeps unrelated edits and rechecks a stale conflict choice',()=>{
  const base={id:'brief',title:'Brief',due:day}
  const latest={...base,due:'2032-01-03'}
  const workspace={tasks:[latest]}
  const edit={kind:'tasks',existing:true,base,fields:{title:'New brief',due:day}}
  assert.equal(saveEditedRecord(workspace,edit),undefined)
  assert.equal(latest.due,'2032-01-03')
  edit.fields.due='2032-01-05'
  const {conflicts}=saveEditedRecord(workspace,edit)
  assert.deepEqual(conflicts,[{key:'due',mine:'2032-01-05',current:'2032-01-03'}])
  edit.resolutions={due:{...conflicts[0],use:'mine'}}
  latest.due='2032-01-04'
  assert.equal(saveEditedRecord(workspace,edit).conflicts[0].current,latest.due)
  assert.equal(latest.due,'2032-01-04')
})

test('older contacts can set a cadence without a false conflict',()=>{
  const person={id:'maya',title:'Maya'}
  const workspace={people:[person]}
  assert.equal(saveEditedRecord(workspace,{kind:'people',existing:true,base:{...person},fields:{cadence:14}}),undefined)
  assert.equal(person.cadence,14)
})

test('next free time handles back-to-back blocks, midnight and exact boundaries',()=>{
  const rows=[block('a','09:00','10:30'),block('b','10:30','11:15')]
  assert.equal(freeSlot(rows,day,'09:45',30).start,'11:15')
  assert.deepEqual(overlaps(block('c','11:15','11:45'),rows),[])
  const late=[block('late','23:00','23:59'),block('early','00:00','00:05','2032-01-02')]
  assert.deepEqual(freeSlot(late,day,'23:30',30),{due:'2032-01-02',start:'00:05',end:'00:35'})
})

test('Keep both requires fresh consent if the list of conflicts changes',()=>{
  const workspace={'day-plan':[block('a','09:00','10:30')]}
  const base=block('new','09:30','10:00'),edit={kind:'day-plan',base,fields:base}
  const first=saveEditedRecord(workspace,edit)
  assert.equal(first.collisions[0].minutes,30)
  workspace['day-plan'].push(block('b','09:45','10:15'))
  const second=saveEditedRecord(workspace,{...edit,keepOverlap:first.signature})
  assert.deepEqual(second.collisions.map(c=>c.minutes),[30,15])
  assert.equal(workspace['day-plan'].length,2)
  assert.equal(saveEditedRecord(workspace,{...edit,keepOverlap:second.signature}),undefined)
  assert.equal(workspace['day-plan'].length,3)
})
