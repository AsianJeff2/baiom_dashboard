import {test} from 'node:test'
import assert from 'node:assert/strict'
import {collect} from '../src/adapter.ts'
import {sample} from '../src/demo.ts'
import {allowance,production,performance,validate} from '../src/model.ts'

function fixture(){
  const s=sample()
  const pages={
    '/v1/portfolio':s.clients.map(account=>({account,campaigns:s.campaigns.filter(c=>c.client===account.id)})),
    '/v1/today':s.tasks,
    '/v1/health':s.services,
    '/v1/experiments':s.experiments,
    '/v1/operations':[{policy:s.policy},...s.production.map(job=>({job}))]
  }
  for(const account of s.clients) {
    const allowed=new Set(s.campaigns.filter(c=>c.client===account.id).map(c=>c.id))
    pages['/v1/workspaces/'+account.id+'/posts']=s.performance.filter(r=>allowed.has(r.campaign))
  }
  const read=async path=>{
    const url=new URL(path,'https://dashboard.invalid')
    assert.equal(url.origin,'https://dashboard.invalid')
    const rows=pages[url.pathname]
    assert.ok(rows)
    const offset=Number(url.searchParams.get('cursor')||0)
    const limit=Number(url.searchParams.get('limit'))
    assert.equal(url.searchParams.get('scope'),'authorized')
    return JSON.stringify({items:rows.slice(offset,offset+limit),
      next_cursor:offset+limit<rows.length?String(offset+limit):null,
      as_of:s.asOf+'T23:59:59Z',definition_version:'baiom.dashboard.v1',
      coverage:{from:s.from,missing:[]}})
  }
  return {read,s,pages}
}
test('all six routes and opaque page cursors assemble one authorized snapshot',async()=>{
  const {read,s}=fixture()
  const result=await collect(read)
  assert.deepEqual(result.clients,s.clients)
  assert.equal(result.performance.length,s.performance.length)
  assert.deepEqual(performance(result.performance),performance(s.performance))
  assert.deepEqual(production(result.production),production(s.production))
  assert.equal(result.services.length,s.services.length)
  assert.equal(result.experiments.length,s.experiments.length)
  assert.deepEqual(result.tasks,s.tasks)
})
test('duplicate cursors, moving snapshots, foreign campaigns and wrong definitions fail closed',async()=>{
  const {read,pages}=fixture()
  for(const [key,v,error] of [
    ['next_cursor','again',/cursor/],['as_of','2001-01-01T00:00:00Z',/window/],
    ['definition_version','unknown',/envelope/]
  ]) {
    await assert.rejects(collect(async path=>{
      const page=JSON.parse(await read(path))
      if(!path.startsWith('/v1/portfolio'))page[key]=v
      return JSON.stringify(page)
    }),error)
  }
  pages['/v1/workspaces/acct0/posts'][0].campaign='camp10'
  await assert.rejects(collect(read),/Foreign campaign/)
})
test('holds stay in QA denominators and later delivery has its own denominator',()=>{
  const [r]=sample().production
  const x=production([{...r,enrolled:100,cleared:86,held:12,human:2,due:70,handsOff:35,firstPass:60}])
  assert.equal(x.auto,86)
  assert.equal(x.review,2)
  assert.equal(x.live,50)
  assert.equal(x.yield,60)
})
test('integer admission limits never round up, time is separate, and missing data stays missing',()=>{
  const s=sample()
  const p={...s.policy,timeBudget:30,spent:16,reserved:14}
  assert.deepEqual(allowance(9,0,p),{slots:0,remaining:0,minutes:0})
  assert.equal(allowance(10,1,p).remaining,0)
  assert.equal(allowance(7,0,{...p,ownerCap:15}).slots,1)
  assert.equal(allowance(6,0,{...p,ownerCap:15}).slots,0)
  const r=s.performance[0]
  assert.equal(performance([r,{...r,impressions:null}]).rate,null)
  assert.equal(performance([]).conversions,null)
  assert.equal(performance([{...r,conversions:0}]).conversions,0)
  s.experiments[0].url='javascript:void(0)'
  assert.throws(()=>validate(s),/post observation/)
})
