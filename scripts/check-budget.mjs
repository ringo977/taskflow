import assert from 'node:assert/strict'
import {amounts,units,summarize} from '../src/views/budgetMath.js'
const a={wp:'wp1',entity:'org',planPM:'6',actualPM:'2'}
const b={wp:'wp1',entity:'partner:1',planPM:'3',actualPM:'1'}
const data={rows:[a,b],rates:{org:'8000','partner:1':'7000'}}
assert.deepEqual(summarize(data,true).total,[600,4800000,200,1600000])
assert.deepEqual(summarize(data,false).total,[900,6900000,300,2300000])
data.rows.push({...a,wp:'wp2',planPM:'0,25',actualPM:'1',actualpersonnel:'2500',plantravel:'12,01'})
assert.deepEqual(summarize(data,false).byWp.get('wp2'),[25,201201,100,250000])
assert.deepEqual(summarize(data,false).byEntity.get('org'),[625,5001201,300,1850000])
assert.deepEqual(amounts({...a,planpersonnel:'0',actualpersonnel:'0'},''),[600,0,200,0])
assert(Number.isNaN(amounts(a,'')[1]))
for (const bad of ['-1','1,223','1e3','1.000,00']) assert(Number.isNaN(units(bad)))
console.log('Budget OK')
const extended={...data,rows:[a,b],funding:{org:'70','partner:1':'100'},policy:{enabled:true,keys:['personnel'],rate:'25'}}
const report=summarize(extended,false)
assert.deepEqual(report.total,[900,8625000,300,2875000])
assert.equal(report.contribution(),6825000)
assert.equal(summarize(extended,true).contribution(),4200000)
assert(Number.isNaN(summarize(data,false).contribution()))
assert.equal(amounts({...a,planindirect:'300'},8000,{...extended.policy,enabled:false})[1],4830000)
assert.equal(amounts({...a,planindirect:'300',plantravel:'500'},8000,extended.policy)[1],6050000)
assert.equal(amounts(a,8000,{...extended.policy,rate:'1,5'})[1],4872000)
assert(Number.isNaN(amounts(a,8000,{...extended.policy,rate:'101'})[1]))
assert.equal(report.indirect(),1725000)
assert.equal(report.indirect('wp1'),1725000)
assert.equal(report.indirect(null,'org'),1200000)
assert.equal(report.indirect(null,'partner:1'),525000)
assert.equal(report.total[1]-report.indirect(),6900000)
const own=summarize(extended,true)
assert.equal(own.total[1]-own.indirect(),4800000)
assert.equal(own.indirect(),1200000)
assert.equal(summarize({...data,rows:[{...a,planindirect:'500',actualindirect:'90'}]},true).indirect(),50000)
console.log('Planned direct and indirect costs OK')

import {validPeriod,projectMonths,setStatus} from '../src/views/budgetMath.js'
const rp1={id:'a',kind:'official',name:'RP1',start:'2026-01-01',end:'2027-06-30'}
const rp2={id:'b',kind:'official',name:'RP2',start:'2027-07-01',end:'2028-12-31'}
const monitor={...rp1,id:'c',kind:'monitor',name:'INT1'}
assert.equal(projectMonths('2026-01-01',rp2),'M19–M36')
assert(validPeriod(rp2,[rp1]))
assert(validPeriod(monitor,[rp1]))
assert(!validPeriod({...rp2,start:rp1.end},[rp1]))
assert(!validPeriod(rp1,[],'2026-02-01'))
const periodic={...extended,periods:[rp1,rp2,monitor],rows:[{...a,actualPM:'0.5',
  entries:{a:{actualPM:'1'},b:{actualPM:'2'},c:{actualPM:'1.5'}}}]}
const spent=(selection,d=periodic)=>summarize(d,true,selection).total[3]
assert.equal(spent('official'),3500000)
assert.equal(spent('monitor'),1500000)
assert.equal(spent('a'),1000000)
assert.equal(spent('legacy'),500000)
const frozen={...setStatus(periodic,'a','sent'),rates:{org:'9000'}}
assert.equal(spent('a',frozen),1000000)
assert.equal(spent('a',setStatus(frozen,'a','open')),1125000)
console.log('Periods OK')
