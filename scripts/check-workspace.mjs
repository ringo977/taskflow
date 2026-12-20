import assert from 'node:assert/strict'
import { inWorkspace, isOrgAdmin } from '../src/utils/workspace.js'
const me = { id: 'a', name: 'Marco' }
const delegated = { creatorId:'a', whoIds:['b'], who:['Luca'] }
assert.equal(isOrgAdmin([{id:'b',name:'Marco',role:'admin'}],me),false)
assert.equal(isOrgAdmin([{id:'a',role:'admin'}],me),true)
assert.equal(inWorkspace(delegated,me,'all',false),false)
assert.equal(inWorkspace(delegated,me,'all',true),true)
assert.equal(inWorkspace(delegated,me,'sent'),true)
assert.equal(inWorkspace({...delegated,creatorId:null},me,'sent'),false)
assert.equal(inWorkspace({...delegated,whoIds:['a']},me,'sent'),false)
assert.equal(inWorkspace({...delegated,whoIds:['a','b']},me,'sent'),true)
assert.equal(inWorkspace(delegated,me,'mine'),false)
assert.equal(inWorkspace({...delegated,whoIds:['a']},me,'mine'),true)
assert.equal(inWorkspace({who:'Marco'},me,'mine'),true)

const demo = [
  { title:'Pagare fattura fornitore', teamId:'admin', creatorId:'a', whoIds:['a'] },
  { title:'Prova Task per Administration Team', teamId:'admin', creatorId:'a', whoIds:['b'] },
]
for (const [scope, expected] of Object.entries({mine:1,sent:1,created:2,all:2,'team:admin':2,'team:other':0})) {
  const count = demo.filter(t => inWorkspace(t,me,scope,true)).length
  assert.equal(count, expected)
  console.log(scope, count)
}
assert.equal(inWorkspace({...demo[0],creatorId:null},me,'created'),false)
assert.equal(inWorkspace({...demo[0],creatorId:'b'},me,'created'),false)
assert.equal(inWorkspace({...demo[0],teamId:null,partnerId:'admin'},me,'team:admin'),false)

import {assignment,lane,statePatch,roster,moveBefore} from '../src/utils/teamBoard.js'
import {toTask} from '../src/lib/db/adapters.js'
const members=roster({memberIds:['a','b','missing']},[me,{id:'b',name:'Roberta'},{id:'c'}])
assert.deepEqual(assignment(members),{who:['Marco','Roberta'],whoIds:['a','b']})
for(const key of ['todo','doing','done'])assert.equal(lane(statePatch(key)),key)
assert.deepEqual(moveBefore(['1','2','3'],'3','1'),['3','1','2'])
assert.deepEqual(moveBefore(['1','2','3'],'missing','1'),['1','2','3'])
const dbTask=toTask({id:'1',project_id:null,team_id:'admin',assignee_ids:['a','b'],assignment_events:{b:'2026-12-20'},in_progress:true})
assert.equal(lane(dbTask),'doing')
assert.equal(dbTask.assignmentEvents.b,'2026-12-20')
assert.equal(dbTask.pid,null)
assert.equal(dbTask.teamId,'admin')
console.log('Team and board OK')

import {previewRows} from '../src/utils/preview.js'
const person={id:'b',name:'Roberta',role:'member'}
const sample=[
  {id:'1',pid:null,whoIds:['b'],creatorId:'a'},
  {id:'2',pid:'p',sec:'Lab',whoIds:['b'],creatorId:'a'},
  {id:'3',pid:'hidden',whoIds:['b']},
  {id:'4',pid:null,whoIds:['a'],creatorId:'b'},
  {id:'5',pid:null,whoIds:['a'],who:['Roberta']},
]
const projects=[{id:'p',sectionAccess:{Lab:'editors'}},{id:'hidden'}]
const check=(scope,role)=>previewRows(sample,projects,person,new Map([['p',role]]),scope).map(x=>x.id)
assert.deepEqual(check('mine','editor'),['1','2'])
assert.deepEqual(check('mine','viewer'),['1'])
assert.deepEqual(check('created','viewer'),['4'])
assert.deepEqual(check('sent','viewer'),['4'])
assert.deepEqual(check('all','editor'),[])
console.log('Member preview OK')

const {shortDue}=await import('../src/utils/shortDue.js')
const endYear=new Date(2026,11,31)
if(shortDue('2027-01-01','it',endYear)!=='Domani' ||
   shortDue('2026-12-31','en',endYear)!=='Today' ||
   shortDue(null,'it')!=='') throw Error('Due labels')
console.log('Due labels OK')

const {listGroups}=await import('../src/utils/listGroups.js')
const rows=[
  {id:1,title:'Z',who:['Marco','Roberta'],inProgress:true,pri:'low',pid:'p'},
  {id:2,title:'A',who:'Marco',done:true,pri:'high'},
  {id:3,title:'B',who:null,pri:'medium'}
]
const states=['todo','doing','done'].map(key=>({key,label:key}))
const grouped=(by,dir=1)=>listGroups(rows,by,{key:'title',dir},[{id:'p',name:'Lab'}],states,it=>it,[])
if(grouped('who').find(g=>g.id==='Marco').items[0].title!=='A' ||
   grouped('who',-1).find(g=>g.id==='Marco').items[0].title!=='Z' ||
   grouped('who').length!==3 || grouped('pid').length!==2 ||
   grouped('pri')[0].id!=='high' || grouped('state')[1].items[0].id!==1)
  throw Error('List groups')
console.log('List groups OK')

const {historyText}=await import('../src/utils/history.js')
const prior=historyText({field:'pri',from:'medium',to:'low'},'it')
if(prior.label!=='priorità'||prior.from!=='Media'||prior.to!=='Bassa'||
  historyText({field:'inProgress',to:true},'it').to!=='Sì'||
  historyText({field:'who',to:['Marco','Roberta']},'it').to!=='Marco, Roberta'||
  historyText({field:'due',to:'2026-12-31'},'it').to!=='31 dic 2026'||
  historyText({field:'startDate'},'en').label!=='start date')throw Error('History labels')
console.log('History OK')
