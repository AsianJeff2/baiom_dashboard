import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {JSDOM,VirtualConsole} from 'jsdom'
import {sample} from '../src/demo.ts'

const html=readFileSync(new URL('../dist/index.html',import.meta.url),'utf8')
const turn=()=>new Promise(resolve=>setImmediate(resolve))
async function mount(t) {
  const errors=[],downloads=[]
  const log=new VirtualConsole()
  log.on('jsdomError',x=>errors.push(x.message))
  log.on('error',x=>errors.push(String(x)))
  const dom=new JSDOM(html,{url:'https://dashboard.invalid/',runScripts:'dangerously',virtualConsole:log,
    beforeParse(w){
      w.scrollTo=()=>{}
      w.HTMLDialogElement.prototype.showModal=function(){this.open=true}
      w.HTMLDialogElement.prototype.close=function(){this.open=false}
      w.URL.createObjectURL=()=> 'blob:download'
      w.URL.revokeObjectURL=()=>{}
      const clickLink=w.HTMLAnchorElement.prototype.click
      w.HTMLAnchorElement.prototype.click=function(){
        if(this.download)downloads.push(this.download)
        else clickLink.call(this)
      }
      w.fetch=()=>{throw Error('Unexpected request')}
    }})
  const w=dom.window,d=w.document
  async function settle(){
    for(let i=0;i<3;i++){await turn();await new Promise(r=>w.setTimeout(r,0))}
    assert.deepEqual(errors,[])
    assert.doesNotMatch(d.body.textContent.slice(0,2000),/NaN|Infinity|undefined/)
  }
  const get=(s)=>{const el=d.querySelector(s);assert.ok(el,'missing '+s);return el}
  const click=async s=>{get(s).click();await settle()}
  const button=async text=>{
    const b=Array.from(d.querySelectorAll('button,a')).find(el=>el.textContent.includes(text))
    assert.ok(b,'missing button '+text); b.click(); await settle()
  }
  const pick=async (name,value)=>{
    const el=get('select[aria-label="'+name+'"]')
    el.value=value
    el.dispatchEvent(new w.Event('change',{bubbles:true}))
    await settle()
  }
  t.after(()=>dom.window.close())
  await settle()
  return {w,d,get,click,button,pick,settle,downloads}
}
test('standalone overview, date filters, chart metrics, frequency and client drill-down',async t=>{
  const {get,click,button,pick,downloads}=await mount(t)
  assert.equal(get('h1').textContent,'Agency overview')
  assert.equal(get('.card strong').textContent,'1.25M')
  await pick('Date range','7')
  assert.notEqual(get('.card strong').textContent,'1.25M')
  await button('Engagement rate')
  assert.match(get('.legend').textContent,/Engagement rate/)
  await pick('Date range','30')
  await pick('Chart frequency','7')
  await button('Previous period')
  assert.equal(get('.legend button.off').getAttribute('aria-pressed'),'false')
  await pick('Account','acct0')
  await button('Studio sessions')
  assert.equal(get('h1').textContent,'Forma Studio')
  assert.equal(get('[aria-label=Campaign]').value,'camp00')
  await click('[aria-label="Export CSV"]')
  assert.match(downloads[0],/clients-demo.*csv/)
})
test('navigation, diagnostics, source detail, settings and search',async t=>{
  const {get,click,button,w,settle}=await mount(t)
  await button('Instagram')
  assert.match(get('dialog').textContent,/Instagram performance/)
  await click('[aria-label=Close]')
  await click('[aria-label=Personal]')
  assert.match(get('main').textContent,/Personal brand/)
  await click('[aria-label=Operations]')
  assert.match(get('main').textContent,/10% owner cap/)
  await click('[aria-label="System health"]')
  assert.match(get('main').textContent,/Render workers/)
  await click('[aria-label=Settings]')
  await click('dialog input')
  assert.equal(w.localStorage.getItem('baiom.v1.compare'),'false')
  await click('[aria-label=Close]')
  w.dispatchEvent(new w.KeyboardEvent('keydown',{key:'k',ctrlKey:true}))
  await settle()
  assert.ok(get('dialog input[type=search]'))
  await button('Client performance')
  assert.equal(get('h1').textContent,'Client performance')
})
test('demo decisions only affect the in-memory queue and can be reset',async t=>{
  const {get,click,button}=await mount(t)
  await click('[aria-label=Approvals]')
  await click('.task')
  await button('Approve demo')
  assert.equal(get('[aria-label=Approvals] b').textContent,'3')
  await button('Reset demo decisions')
  assert.equal(get('[aria-label=Approvals] b').textContent,'4')
  await click('[aria-label="Priority actions"]')
  await click('.task')
  await button('Mark complete')
  assert.equal(get('[aria-label="Priority actions"] b').textContent,'2')
})
test('failed load preserves data, same-origin snapshot replaces it and disables decisions',async t=>{
  const {w,d,click,button,get}=await mount(t)
  await button('Data sources')
  await button('Load from API')
  assert.match(get('[role=alert]').textContent,/unchanged/)
  assert.equal(get('.mode').textContent,'Demo data')
  const next=sample()
  next.performance=[]
  next.clients[0].name='<b>Escaped</b>'
  let req
  w.fetch=async(url,opts)=>{
    req={url,opts}
    return {ok:true,headers:{get:()=> 'application/json'},text:async()=>JSON.stringify(next)}
  }
  await button('Load from API')
  assert.equal(req.url,'/api/v1/dashboard')
  assert.equal(req.opts.credentials,'same-origin')
  assert.equal(get('.mode').textContent,'API snapshot')
  assert.equal(get('.card strong').textContent,'—')
  await click('[aria-label=Approvals]')
  await click('.task')
  assert.match(get('dialog').textContent,/Decisions are disabled/)
  assert.ok(!d.querySelector('dialog .primary'))
  assert.equal(w.localStorage.length,0)
})
test('JSON file import, reset and mobile navigation',async t=>{
  const {d,w,get,click,settle,button}=await mount(t)
  await click('[aria-label="Open navigation"]')
  assert.ok(get('.drawer'))
  await click('[aria-label="Data sources"]')
  const input=get('input[type=file]')
  const load=async obj=>{
    Object.defineProperty(input,'files',{value:[{size:30,text:async()=>JSON.stringify(obj)}],configurable:true})
    input.dispatchEvent(new w.Event('change',{bubbles:true}));await settle()
  }
  await load({version:3})
  assert.match(get('[role=alert]').textContent,/Invalid snapshot/)
  const next=sample();next.tasks=[]
  await load(next)
  assert.equal(get('.mode').textContent,'Imported data')
  assert.ok(!d.querySelector('[aria-label=Approvals] b'))
  await button('Data sources')
  await button('Clear snapshot')
  assert.equal(get('.mode').textContent,'Demo data')
})
test('chart data has a keyboard path and an exact table, including prior dates',async t=>{
  const {get,w,settle,click}=await mount(t)
  const slider=get('[role=slider]')
  slider.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Home',bubbles:true}))
  await settle()
  assert.equal(slider.getAttribute('aria-valuenow'),'0')
  const label=slider.getAttribute('aria-valuetext')
  assert.ok(label.includes(get('.tooltip b').textContent))
  await click('.legend button')
  assert.match(get('dialog').textContent,/Metric details/)
  assert.equal(get('dialog tbody').children.length,8)
  await click('[aria-label="Next page"]')
  assert.match(get('dialog').textContent,/9–16 of 30/)
})
test('traffic, channel and age filters constrain the displayed observations',async t=>{
  const {get,click,pick}=await mount(t)
  await click('[aria-label=Clients]')
  await pick('Platform','Instagram')
  await pick('Traffic','Paid')
  assert.match(get('.breakdown').textContent,/100.0%/)
  await pick('Post age','1')
  assert.equal(get('[aria-label="Post age"]').value,'1')
  assert.match(get('main').textContent,/Paid/)
})
test('every interactive field and button in the main sections has an accessible label or text',async t=>{
  const {d,click}=await mount(t)
  for(const item of d.querySelectorAll('nav a')){
    await click('nav [aria-label="'+item.getAttribute('aria-label')+'"]')
    for(const control of d.querySelectorAll('button,select,input,a')){
      assert.ok(control.getAttribute('aria-label') || control.textContent.trim() || control.closest('label')?.textContent.trim(),control.outerHTML.slice(0,200))
    }
  }
})
