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
