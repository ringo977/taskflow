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

const {relatedEvents,subChanges,assignedSubs}=await import('../src/utils/subtaskEvents.js')
const oldSub={id:'a',t:'Prima',done:false}
const nextSub={...oldSub,t:'Dopo',assigneeId:'u',due:'2026-12-31',done:true}
const beforeTask={id:'p',subs:[oldSub],due:'2027-01-03'}
const events=relatedEvents(beforeTask,{subs:[nextSub],attachments:[{id:'file',name:'test.pdf'}],teamId:'team',cmts:[{id:'comment'}]},'Marco','2026-12-21')
for(const key of ['subTitle','subDone','subOwner','subDue','fileAdded','teamId','commentAdded']){
  if(!events.some(e=>e.field===key))throw Error(key)
}
if(relatedEvents(beforeTask,{subs:[]})[0].field!=='subDeleted'||
  relatedEvents({subs:[]},{subs:[oldSub]})[0].field!=='subAdded'||
  subChanges([oldSub],[{...oldSub,due:null}]).length||
  assignedSubs([{...beforeTask,subs:[nextSub]}],'u')[0].parent.due!=='2027-01-03'||
  assignedSubs([{subs:[nextSub]}],'other').length)throw Error('Subtasks')
console.log('Subtasks and events OK')

const {inboxItems,mentionIds}=await import('../src/utils/inbox.js')
const directory=[{id:'a',name:'Marco Rasponi'},{id:'b',name:'Roberta Visone'},{id:'c',name:'Marco'}]
assert.deepEqual(mentionIds('@Marco Rasponi, ciao @Roberta Visone! @Roberta Visone',directory,{}),['a','b'])
assert.deepEqual(mentionIds('email@Marco oppure @Robertina',directory,{}),[])
const sameName=[...directory,{id:'d',name:'Marco'}]
assert.deepEqual(mentionIds('@Marco',sameName,{}),[])
assert.deepEqual(mentionIds('@Marco',sameName,{Marco:'d'}),['d'])
const parentTask={id:'p',title:'Parent',subs:[{id:'s',t:'Child',due:'2026-12-29'}]}
const notice={id:'1',actor:'a',kind:'sub_assigned',task_id:'p',sub_id:'s',is_read:false}
const reminder={...notice,id:'2',kind:'due_approaching',actor:null,due:'2026-12-29',is_read:true}
const feed=inboxItems([notice,reminder,{...notice,task_id:'private'},{...notice,sub_id:'missing'}],[parentTask],directory,'it')
assert.equal(feed.length,2)
assert.equal(feed.filter(i=>!i.read).length,1)
assert.equal(feed[0].actor,'Marco Rasponi')
assert.equal(feed[0].detail,'Parent')
assert.match(feed[0].message,/Child/)
assert.match(feed[1].message,/29\/12\/2026/)
assert.equal(inboxItems([reminder],[{...parentTask,done:true}],directory,'it').length,0)
assert.equal(inboxItems([{...reminder,due:'2026-12-28'}],[parentTask],directory,'en').length,0)
console.log('Inbox OK')

const {groupTasks}=await import('../src/utils/groupBy.js')
const projectRows=[
  {id:'p1',sec:'Design',who:['Marco','Roberta'],inProgress:true,due:'2026-12-31'},
  {id:'p2',sec:'Design',who:['Marco'],done:true,inProgress:true,due:'2026-12-10'},
  {id:'p3',sec:'Writing',who:[]},
]
const groupIds=by=>groupTasks(projectRows,by).map(g=>g.tasks.map(x=>x.id))
assert.deepEqual(groupIds('state'),[['p3'],['p1'],['p2']])
assert.deepEqual(groupIds('due'),[['p2'],['p1'],['p3']])
assert.deepEqual(groupIds('assignee'),[['p1','p2'],['p1'],['p3']])
assert.equal(projectRows[0].sec,'Design')
console.log('Project groups OK')
