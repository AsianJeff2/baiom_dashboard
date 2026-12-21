import test from 'node:test'
import assert from 'node:assert/strict'
import {sample} from '../src/demo.ts'
import {validate,allowance,shift,periods,buckets,performance,production,health,csv,trend} from '../src/model.ts'

test('current and prior periods tile the calendar without overlap, including leap day',()=>{
  const rows=Array.from({length:16},(_,i)=>({day:shift('2024-03-02',-i)}))
  const {now,before,start,prior}=periods(rows,'2024-03-01',7)
  assert.equal(now.length,7)
  assert.equal(before.length,7)
  assert.equal(start,'2024-02-24')
  assert.equal(prior,'2024-02-17')
  assert.equal(now[1].day,'2024-02-29')
  assert.equal(before[0].day,shift(start,-1))
})
test('engagement, conversions, attribution and spend use weighted totals',()=>{
  const base={netFollowers:0,posts:1,clicks:10,conversions:2,spendCents:150,valueCents:750}
  const x=performance([{...base,impressions:90,engagements:1},{...base,impressions:10,engagements:4}])
  assert.equal(x.rate,5)
  assert.equal(x.cvr,20)
  assert.equal(x.roas,5)
  assert.equal(x.cpa,.75)
  assert.equal(x.posts,2)
  assert.equal(x.spend,3)
})
test('empty denominators remain unknown',()=>{
  for(const v of [performance([]).rate,performance([]).cpa,production([]).auto,health([]).uptime,trend(5,0)])assert.equal(v,null)
  assert.equal(trend(-3,-6),50)
})
test('review, hours and service failures are weighted by deliveries and requests',()=>{
  const x=production([{delivered:5,enrolled:5,cleared:3,human:2,costCents:100,hours:2},{delivered:15,enrolled:15,cleared:14,human:1,costCents:900,hours:38}])
  assert.equal(x.review,15)
  assert.equal(x.auto,85)
  assert.equal(x.turn,2)
  assert.equal(x.unit,.5)
  assert.equal(health([{requests:1,errors:1,costCents:0},{requests:99,errors:0,costCents:0}]).uptime,99)
})
test('weekly buckets preserve partial weeks and conserve totals across all ranges',()=>{
  const s=validate(sample())
  for(const days of [7,30,90]){
    const {now,start}=periods(s.performance,s.asOf,days)
    const array=buckets(now,start,days,7,performance)
    assert.equal(array.at(-1).end,s.asOf)
    assert.equal(array.length,Math.ceil(days/7))
    assert.equal(array.reduce((sum,b)=>sum+b.values.impressions,0),performance(now).impressions)
  }
})
test('version, row keys, dates, types, uniqueness and foreign keys fail closed',()=>{
  const s=sample()
  const one={...s,performance:s.performance.slice(0,2),production:s.production.slice(0,2),services:s.services.slice(-2),experiments:s.experiments.slice(0,2)}
  validate(one)
  for(const breakIt of [
    a=>a.version=2,a=>a.secret='extra',a=>a.from=a.asOf,a=>a.asOf='2026-02-30',
    a=>a.clients[0].personal=2,a=>a.campaigns[1].client='missing',
    a=>a.performance[0].impressions='12',a=>a.performance[0].spendCents=-1,
    a=>a.performance[1].campaign='bad',a=>a.performance.push(a.performance[0]),
    a=>a.production[1].human=9,a=>a.production[0].hours=Infinity,
    a=>a.services[0].capacity=0,a=>a.services[0].errors=1e9,
    a=>a.tasks[0].client='missing',a=>a.tasks[1].id=a.tasks[0].id
  ]) {
    const copy=structuredClone(one)
    breakIt(copy)
    assert.throws(()=>validate(copy),/Invalid snapshot/)
  }
})
test('CSV guards user text against spreadsheet formulas and escapes delimiters',()=>{
  assert.equal(csv([{a:'=SUM(A1)',b:'x,"y"',c:-5}]),'"a","b","c"\r\n"\'=SUM(A1)","x,""y""","-5"')
  assert.equal(csv([]),'')
})
