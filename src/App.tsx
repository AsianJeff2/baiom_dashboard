import { useState, useEffect, useMemo, useRef } from 'react'
import { collect } from './adapter.ts'
import { Cohort, Goals, Observations } from './insights'
import { Channels, Trends, Cards } from './charts'
import { Brand, Modal, colors, display, Icon, metrics, Select, type Metric } from './ui'
import { Campaigns, Clients, Conversion, PersonalBreakdown, Operations, Services, Tasks, Automation, Capacity, Table, Section } from './tables'
import { channels, csv, dateLabel, dollars, fmt, pct, group, validate, periods, buckets, shift, performance, production, health, type Task, type Snapshot } from './model.ts'

export const pages={
  overview:['Overview','layout-dashboard','Agency overview','Executive overview'],
  personal:['Personal','user-round','Personal performance','Audience growth & brand'],
  clients:['Clients','users','Client performance','Client portfolio'],
  operations:['Operations','layers','Operational performance','Production & costs'],
  system:['System health','activity','System health','Infrastructure'],
  actions:['Priority actions','list-checks','Priority actions','Work queue'],
  approvals:['Approvals','clipboard-check','Pending approvals','Work queue']
} as const
type Page=keyof typeof pages
const cards:Record<string,Metric[]>={
  overview:['impressions','rate','conversions','posts'],
  clients:['impressions','rate','conversions','posts'],
  personal:['followers','impressions','rate','posts'],
  operations:['delivered','unit','turn','auto'],
  system:['uptime','requests','errors','infra']
}
const options=[['7','Last 7 days'],['30','Last 30 days'],['90','Last 90 days']]
const order=['High','Medium','Low']
const endpoint='/api/v1/dashboard'
export type Source='Demo data'|'Imported data'|'API snapshot'
function download(name:string,content:string,type='text/csv;charset=utf-8') {
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob([content],{type}))
  link.download=name
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),2000)
}
function readSetting(key:string,defaultValue:boolean) {
  try {return JSON.parse(localStorage.getItem('baiom.v1.'+key)??String(defaultValue))===true}
  catch {return defaultValue}
}
function saveSetting(key:string,value:boolean) {
  try {localStorage.setItem('baiom.v1.'+key,String(value))}catch{/* restricted storage */}
}

export function App({snapshot,source,replace,initial='overview'}:{
  snapshot:Snapshot,source:Source,replace:(s:Snapshot|null,source:Source)=>void,initial?:Page
}) {
  const [page,setPage]=useState<Page>(initial)
  const [client,setClient]=useState('all')
  const [campaign,setCampaign]=useState('all')
  const [network,setNetwork]=useState('all')
  const [traffic,setTraffic]=useState('all')
  const [days,setDays]=useState(30)
  const [step,setStep]=useState(1)
  const [metric,setMetric]=useState<Metric>(cards[initial]?.[0]??'impressions')
  const [panel,setPanel]=useState('')
  const [query,setQuery]=useState('')
  const [collapsed,setCollapsed]=useState(()=>readSetting('collapsed',false))
  const [compare,setCompare]=useState(()=>readSetting('compare',true))
  const [mobile,setMobile]=useState(false)
  const [channel,setChannel]=useState('')
  const [task,setTask]=useState<Task|null>(null)
  const [resolved,setResolved]=useState<Map<string,string>>(new Map())
  const [issue,setIssue]=useState('')
  const [loading,setLoading]=useState(false)
  const file=useRef<HTMLInputElement>(null)
  const [toast,setToast]=useState('')
  const request=useRef<AbortController|null>(null)
  const {clients,campaigns,asOf}=snapshot
  const isDemo=source==='Demo data', personal=page==='personal', system=page==='system', ops=page==='operations'
  const queue=page==='actions'||page==='approvals'
  const scope=clients.find(c=>c.id===client)
  const title=page==='clients' && scope?scope.name:pages[page][2]
  const keys=cards[page]??cards.overview
  const color=colors[Math.max(0,keys.indexOf(metric))]
  const selectClient=(id:string)=>{setClient(id);setCampaign('all')}
  function show(name:string){setPanel(name);setQuery('');setIssue('');setMobile(false)}
  function close(){request.current?.abort();setLoading(false);show('')}
  function go(next:Page,id='all'){
    if(location.hash!=='#'+next) {
      try {history.pushState(null,'','#'+next)}catch{/* Some offline viewers disallow history changes. */}
    }
    setPage(next);selectClient(id);setNetwork('all');setTraffic('all');setMetric(cards[next]?.[0]??'impressions')
    setStep(1);close();window.scrollTo(0,0)
  }
  const selectTask=(t:Task)=>{setTask(t);show(t.kind==='approval'?'Review request':'Action details')}
  const inspect=(c:string)=>{setChannel(c);show(c+' performance')}

  useEffect(()=>{
    document.title='BAIOM · '+title
    function key(e:KeyboardEvent){
      if(e.key==='Escape')setMobile(false)
      if(e.key.toLowerCase()==='k' && (e.metaKey||e.ctrlKey)) {
        e.preventDefault()
        if(!document.querySelector('dialog[open]'))show('Search')
      }
    }
    window.addEventListener('keydown',key)
    return ()=>window.removeEventListener('keydown',key)
  },[title])
  useEffect(()=>{
    function navigate(){
      const name=location.hash.slice(1) as Page
      const next=Object.hasOwn(pages,name)?name:initial
      setPage(next);selectClient('all');setStep(1);setTraffic('all');setNetwork('all')
      setMetric(cards[next]?.[0]??'impressions');close()
    }
    function resize(){if(window.innerWidth>1050)setMobile(false)}
    if(location.hash)navigate()
    window.addEventListener('popstate',navigate)
    window.addEventListener('resize',resize)
    return ()=>{window.removeEventListener('popstate',navigate);window.removeEventListener('resize',resize)}
  },[])
  useEffect(()=>{if(toast){const t=setTimeout(()=>setToast(''),3200);return()=>clearTimeout(t)}},[toast])
  useEffect(()=>()=>request.current?.abort(),[])
  useEffect(()=>{
    if(mobile)document.querySelector<HTMLButtonElement>('aside .mobile')?.focus()
  },[mobile])

  const {performanceRange,workRange,serviceRange,choices,accounts,posts}=useMemo(()=>{
    const accounts=clients.filter(c=>personal?(c.personal && (client==='all'||c.id===client)):client==='all'?(ops||!c.personal):client===c.id)
    const ids=new Set(accounts.map(c=>c.id))
    const choices=campaigns.filter(c=>ids.has(c.client))
    const selected=new Set(choices.filter(c=>campaign==='all'||campaign===c.id).map(c=>c.id))
    return {performanceRange:periods(snapshot.performance.filter(r=>selected.has(r.campaign) && (network==='all'||network===r.channel) && (traffic==='all'||r.paid===(traffic==='paid'))),asOf,days),
      posts:snapshot.experiments.filter(r=>selected.has(r.campaign) && (network==='all'||network===r.channel) && r.day>=shift(asOf,1-days)),
      workRange:periods(snapshot.production.filter(r=>ids.has(r.client)),asOf,days),
      serviceRange:periods(snapshot.services,asOf,days),choices,accounts}
  },[snapshot,client,campaign,personal,ops,days,traffic,network])
  const perf=performanceRange
  const policy=snapshot.policy
  const stale=clients.filter(c=>c.sync!==asOf)
  const missing=[...policy.missing,...stale.map(c=>c.name+' sync '+(c.sync?dateLabel(c.sync):'unavailable'))]
  const delayed=asOf<shift(new Date().toISOString().slice(0,10),-1)
  const partial=perf.prior<snapshot.from
  const range=system?serviceRange:ops?workRange:perf
  const {current,prior,series}=useMemo(()=>{
    function summarize<T extends {day:string}, U extends Record<string,number|null>>(
      r:ReturnType<typeof periods<T>>, calc:(rows:T[])=>U
    ) {
      const daily=buckets(r.now,r.start,days,1,calc)
      return {current:calc(r.now), prior:calc(r.before), series:{
        daily,show:step===1?daily:buckets(r.now,r.start,days,step,calc),
        before:buckets(r.before,r.prior,days,step,calc)
      }}
    }
    return system?summarize(serviceRange,health):ops?summarize(workRange,production):summarize(perf,performance)
  },[system,ops,serviceRange,workRange,perf,days,step])
  const apiHistory=useMemo(()=>buckets(snapshot.services,shift(asOf,-29),30,1,health),[snapshot])
  const availability=useMemo(()=>health(periods(snapshot.services,asOf,30).now).uptime,[snapshot])
  const allTasks=useMemo(()=>[...snapshot.tasks].sort((a,b)=>order.indexOf(a.severity)-order.indexOf(b.severity)||a.due.localeCompare(b.due)),[snapshot])
  const active=allTasks.filter(t=>!resolved.has(t.id))
  const actions=active.filter(t=>t.kind==='action'), approvals=active.filter(t=>t.kind==='approval')
  const taskList=(page==='actions'?actions:approvals).filter(t=>client==='all'||t.client===client)
  const filtered=accounts.length===1?accounts[0]:null
  const scopedActions=actions.filter(t=>!filtered||!t.client||t.client===filtered.id)
  const graph=<Trends key={page+metric+days+step+client+campaign+network+traffic+compare} data={series.show} previous={series.before}
    metric={metric} color={color} step={step} setStep={setStep} compare={compare&&!partial} describe={()=>show('Metric details')}/>
  const channelRows=perf.now.filter(r=>r.channel===channel)
  const labels=new Map(clients.map(c=>[c.id,c.name]))
  function exportRows(){
    const mode=isDemo?'demo':source==='Imported data'?'import':'api'
    const records=queue?taskList.map(t=>({...t,account:labels.get(t.client??'')??'Agency',asOf,mode})):
      series.daily.map(r=>({mode,scope:personal?(filtered?.name??'Personal'):system?'System':filtered?.name??(ops?'All accounts':'All clients'),
        campaign:campaign==='all'?'All':campaign,traffic,network,day:r.day,...r.values}))
    download('BAIOM-'+page+'-'+mode+'-'+asOf+'.csv',csv(records))
    setToast('CSV prepared · '+records.length+' rows')
  }
  function resolve(value:string){
    if(!isDemo||!task)return
    setResolved(new Map(resolved).set(task.id,value))
    close();setToast(value+' · Demo only')
  }
  function install(text:string,kind:Source){
    if(text.length>25_000_000)throw new Error('Snapshot exceeds 25 MB')
    try {replace(validate(JSON.parse(text)),kind)}
    catch(e){throw new Error(e instanceof Error && e.message.startsWith('Invalid snapshot')?e.message:'Invalid snapshot · check JSON and required fields.')}
  }
  async function api(multi=false){
    if(location.protocol!=='https:' && location.hostname!=='localhost' && location.hostname!=='127.0.0.1'){
      setIssue('Use a private HTTPS deployment to load the API. Local files support JSON import.');return
    }
    const abort=new AbortController()
    request.current=abort
    setLoading(true);setIssue('')
    const timer=setTimeout(()=>abort.abort('timeout'),15000)
    try{
      async function read(path:string){
        const response=await fetch(path,{credentials:'same-origin',redirect:'error',cache:'no-store',
          headers:{Accept:'application/json'},signal:abort.signal})
        if(!response.ok || !response.headers.get('content-type')?.includes('application/json'))throw new Error()
        if(Number(response.headers.get('content-length'))>25_000_000)throw new Error()
        return response.text()
      }
      if(multi){
        const view=await collect(read)
        if(!abort.signal.aborted)replace(view,'API snapshot')
      }else{
        const content=await read(endpoint)
        if(!abort.signal.aborted)install(content,'API snapshot')
      }
    }catch(e){
      if(!abort.signal.aborted||abort.signal.reason==='timeout')
        setIssue(e instanceof Error && e.message.startsWith('Invalid snapshot')?e.message:'Could not load a complete snapshot. Check the API route and sign-in. Current data is unchanged.')
      abort.abort()
    }finally{clearTimeout(timer);if(request.current===abort)setLoading(false)}
  }
  function item(id:Page){
    const [name,icon]=pages[id]
    const badge=id==='actions'?actions.length:id==='approvals'?approvals.length:0
    return <a href={'#'+id} key={id} title={name} aria-label={name} onClick={e=>{
      if(e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return
      e.preventDefault();go(id)
    }} aria-current={page===id?'page':undefined} className="navitem line">
      <Icon name={icon} size={19}/><span>{name}</span>{badge>0 && <b>{badge}</b>}</a>
  }
  const pageList=Object.keys(pages) as Page[]
  const results=panel==='Search'?[
    ...pageList.map(p=>({label:pages[p][2],icon:pages[p][1],click:()=>go(p)})),
    ...clients.map(c=>({label:c.name,icon:'store',click:()=>go(c.personal?'personal':'clients',c.id)})),
    ...campaigns.map(c=>({label:c.name+' · '+labels.get(c.client),icon:'megaphone',
      click:()=>{go(clients.find(x=>x.id===c.client)?.personal?'personal':'clients',c.client);setCampaign(c.id)}})),
    ...active.map(t=>({label:t.title,icon:'inbox',click:()=>selectTask(t)}))
  ].filter(x=>x.label.toLowerCase().includes(query.toLowerCase())).slice(0,18):[]
  const selectAccount=<Select label="Account" icon="users" value={client}
    options={[['all',personal?'Personal accounts':ops||queue?'All accounts':'All clients'],...clients.filter(c=>personal?c.personal:ops||queue||!c.personal).map(c=>[c.id,c.name])]} change={selectClient}/>

  return <div className={'app '+(collapsed?'collapsed ':'')+(mobile?'drawer':'')}>
    <button className="skip" onClick={()=>document.getElementById('main')?.focus()}>Skip to performance data</button>
    {mobile && <button className="shade" aria-label="Dismiss menu" onClick={()=>setMobile(false)}/>}
    <aside aria-label="Dashboard navigation">
      <div className="brandRow"><button aria-label="BAIOM home" onClick={()=>go('overview')}><Brand/></button>
        <button className="icon mobile" aria-label="Close navigation" onClick={()=>setMobile(false)}><Icon name="x"/></button></div>
      <nav aria-label="Main"><div className="group">Workspace</div>{pageList.slice(0,5).map(item)}
        <div className="group">Workflow</div>{pageList.slice(5).map(item)}</nav>
      <div className="bottomNav">
        <button className="health" onClick={()=>go('system')} aria-label="View API availability">
          <span className="line"><i className={availability===null?'grey':availability>=99.5?'':'amber'}/>API availability</span>
          <div className="bars">{apiHistory.map(r=>
            <i key={r.day} className={r.values.uptime===null?'grey':r.values.uptime>=99.9?'':r.values.uptime>=99.5?'mid':'amber'}/>)}</div>
          <small className="line spread">Last 30 days <b>{pct(availability,2)}</b></small>
        </button>
        <button className="navitem line" aria-label="Data sources" onClick={()=>show('Data sources')}><Icon name="database"/><span>Data sources</span></button>
        <button className="navitem line" aria-label="Settings" onClick={()=>show('Settings')}><Icon name="settings"/><span>Settings</span></button>
      </div>
    </aside>
    <div className="workspace" inert={mobile}>
      <header>
        <button aria-label="Toggle sidebar" className="icon desktop" onClick={()=>{setCollapsed(!collapsed);saveSetting('collapsed',!collapsed)}}><Icon name="panel-left" size={19}/></button>
        <button aria-label="Open navigation" aria-expanded={mobile} className="icon mobile" onClick={()=>setMobile(true)}><Icon name="menu" size={21}/></button>
        <span className="divider"/><span className="crumb">Dashboard</span><span className="crumb"><Icon name="chevron-right" size={14}/></span>
        <b>{pages[page][0]}</b>
        <div className="line tools">
          <button className="search line" aria-label="Search" onClick={()=>show('Search')}><Icon name="search" size={17}/><span>Search…</span><kbd>⌘ K</kbd></button>
          <button className="icon bell" aria-label="Notifications" title={active.length+" open items"} onClick={()=>show('Notifications')}><Icon name="bell" size={20}/>{active.length>0 && <i/>}</button>
          <span className="divider"/><button className="avatar" title="Workspace settings" aria-label="Workspace settings" onClick={()=>show('Settings')}>BA</button>
        </div>
      </header>
      <main id="main" tabIndex={-1}>
        <div className="heading">
          <div className="line headline"><h1>{title}</h1><button onClick={()=>show('Data sources')} className="mode"><i/>{source}</button></div>
          <div className="line controls">
            {!system && (!personal || clients.filter(c=>c.personal).length>1) && selectAccount}
            {!queue && <Select label="Date range" value={String(days)} change={d=>{setDays(+d);setStep(1)}} icon="calendar-days" options={options}/>}
            <button className="btn primary" onClick={exportRows} disabled={queue && !taskList.length} aria-label="Export CSV"><Icon name="download" size={16}/><span>Export</span></button>
          </div>
        </div>
        {!isDemo && <div className="notice">Reporting through {dateLabel(asOf,true)} · {delayed?'Stale data · ':''}{partial?'Partial window · ':''}{missing.length?'Missing or delayed sources · '+missing.join(', '):'Snapshot loaded in this tab only.'} <button className="textlink" onClick={()=>show('Data sources')}>Refresh data</button></div>}
        {(page==='clients'||personal) && <div className="line subhead">
          {page==='clients' && <button className="textlink" onClick={()=>go('clients')}>Client portfolio</button>}
          {personal && <h2>Audience growth</h2>}
          <Select small label="Platform" value={network} change={setNetwork} options={[['all','All platforms'],...channels.map(c=>[c,c])]}/>
          <Select small label="Traffic" value={traffic} change={setTraffic} options={[['all','All traffic'],['paid','Paid'],['organic','Organic']]}/>
          {filtered && <span className="muted">{filtered.sector}</span>}
          <Select small label="Campaign" value={campaign} change={setCampaign} options={[['all','All campaigns'],...choices.map(c=>[c.id,c.name])]}/>
        </div>}
        {!queue && <>
          <Cards {...{keys,current,prior:partial?{}:prior}} data={series.daily} selected={metric} select={setMetric}/>
          <div className="pair">{graph}{ops?<Automation total={production(workRange.now)} cap={policy.ownerCap} goal={policy.clearanceGoal}/>:system?<Capacity services={serviceRange.now} day={asOf}/>:<Channels rows={perf.now} open={inspect}/>}</div>
        </>}
        {page==='overview' && <div className="pair lower">
          {scope?<Campaigns campaigns={choices} rows={perf.now} select={id=>{go('clients',client);setCampaign(id)}}/>:
            <Clients snapshot={snapshot} period={partial?{...perf,before:[]}:perf} select={id=>go('clients',id)} all={()=>go('clients')}/>}
          <Tasks title="Priority actions" clients={clients} tasks={scopedActions} day={asOf} select={selectTask} openAll={()=>go('actions')} limit={3}/>
        </div>}
        {(personal || page==='clients') && <>
          {!personal && !scope && campaign==='all' && <Clients snapshot={snapshot} period={partial?{...perf,before:[]}:perf} select={selectClient} full/>}
          <Campaigns campaigns={choices.filter(c=>campaign==='all'||campaign===c.id)} rows={perf.now} select={id=>{setCampaign(id);setClient(choices.find(c=>c.id===id)!.client);window.scrollTo(0,0)}} personal={personal}/>
          {personal?<PersonalBreakdown rows={perf.now}/>:<Conversion total={performance(perf.now)} windowDays={policy.attributionDays}/>}
          {page==='clients' && !scope && <Goals snapshot={snapshot}/>}
          <Observations key={client+campaign+days+traffic+network} posts={posts.filter(p=>traffic==='all'||p.paid===(traffic==='paid'))} traffic={traffic} network={network}/>
        </>}
        {ops && <><Cohort snapshot={snapshot}/><Operations clients={accounts} rows={workRange.now} cap={policy.ownerCap}/>
          <p className="details">Current-month unallocated overhead · {dollars(policy.overheadCents/100)}. The monthly owner limit applies agency-wide. Workspace and rolling-period rates are diagnostic.</p></>}
        {system && <Services rows={serviceRange.now} day={asOf}/>}
        {queue && <>
          <div className="notice">{isDemo?'Practice queue · Changes stay in this tab. No content is published.':'Read-only snapshot · Review and record decisions in the production system.'}</div>
          <Tasks title={taskList.length+' open'} tasks={taskList} clients={clients} day={asOf} select={selectTask}/>
          {isDemo && resolved.size>0 && <Section title="Demo history" action="Reset demo decisions" click={()=>setResolved(new Map())}>
            <Table head={['Item','Account','Decision']} rows={allTasks.filter(t=>resolved.has(t.id)).map(t=>({id:t.id,cells:[t.title,labels.get(t.client??'')??'Agency',resolved.get(t.id)]}))}/>
          </Section>}
        </>}
        <footer>{isDemo?'Synthetic data':'Snapshot'} · UTC · {queue?'As of ':dateLabel(range.start)+' – '}{dateLabel(asOf,true)}
          {!queue && !partial && <> · Compared with {dateLabel(range.prior)} – {dateLabel(shift(range.start,-1))}</>}
          {missing.length>0 && <> · <button className="textlink" onClick={()=>show('Data sources')}>{missing.length} delayed or missing</button></>}
        </footer>
      </main>
    </div>
    {panel && <Modal title={panel} close={close} key={panel}>
      {panel==='Search' && <>
        <label className="query big"><Icon name="search"/><input type="search" autoComplete="off" name="search" aria-label="Search pages, accounts, campaigns, tasks" placeholder="Search pages, accounts, campaigns, tasks…" value={query} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')results[0]?.click()}}/></label>
        {results.map((r,i)=><button key={i} className="result line" onClick={r.click}><Icon name={r.icon}/>{r.label}</button>)}
        {!results.length && <p>No matches found.</p>}
      </>}
      {panel==='Notifications' && <Tasks title={active.length+' open items'} tasks={active} clients={clients} select={selectTask} day={asOf}/>}
      {panel==='Settings' && <>
        <label className="line spread setting">Show previous period on charts<input type="checkbox" checked={compare} onChange={e=>{setCompare(e.target.checked);saveSetting('compare',e.target.checked)}}/></label>
        <label className="line spread setting">Compact desktop sidebar<input type="checkbox" checked={collapsed} onChange={e=>{setCollapsed(e.target.checked);saveSetting('collapsed',e.target.checked)}}/></label>
        <p>Reporting currency · USD<br/>Reporting dates · UTC<br/>Unattended clearance target · {policy.clearanceGoal}%<br/>Owner assignment cap · {policy.ownerCap}%</p>
        <button className="btn" onClick={()=>show('Data sources')}><Icon name="database"/>Data sources</button>
      </>}
      {panel==='Data sources' && <>
        <p><b>{source}</b> · {dateLabel(asOf,true)}<br/>{isDemo?'All figures are simulated. No production connectors are active.':'Snapshot mode. Data is held in memory and cleared on reload.'}</p>
        <p>UTC · {missing.length?'Delayed or missing · '+missing.join(', '):'No missing feeds reported'}</p>
        <input type="file" name="snapshot" aria-label="BAIOM JSON snapshot" hidden ref={file} accept=".json,application/json" onChange={async e=>{
          const selected=e.target.files?.[0]; e.target.value=''
          if(!selected)return
          setLoading(true);setIssue('')
          try{if(selected.size>25e6)throw new Error('Snapshot exceeds 25 MB')
            const content=await selected.text()
            if(file.current)install(content,'Imported data')
          }catch(e){setIssue(e instanceof Error?e.message:"Import failed")}finally{setLoading(false)}
        }}/>
        <div className="line wrap">
          <button className="btn primary" disabled={loading} onClick={()=>file.current?.click()}><Icon name="upload"/>Import JSON</button>
          <button className="btn" disabled={loading} onClick={()=>api()}><Icon name="refresh-cw"/>Load from API</button>
          <button className="btn" disabled={loading} onClick={()=>api(true)}><Icon name="workflow"/>Sync blueprint routes</button>
        </div>
        {loading && <p role="status">Validating the reporting window…</p>}
        <p>Load one complete BAIOM v1 snapshot. Files are processed locally. API mode reads the authenticated same-origin route <code>{endpoint}</code>. Blueprint sync reads the six scoped <code>/v1/</code> collections.</p>
        {issue && <p role="alert" className="warning">{issue}</p>}
        <div className="line wrap">
          {isDemo?<button className="textlink" onClick={()=>download('BAIOM-demo.snapshot.json',JSON.stringify(snapshot),'application/json')}>Download sample JSON</button>:
            <button className="textlink" onClick={()=>replace(null,'Demo data')}>Clear snapshot and return to demo</button>}
        </div>
      </>}
      {panel==='Metric details' && <>
        <p><b>{metrics[metric][0]}</b><br/>{metrics[metric][2]}</p>
        <p>Current · {display(metric,(current as Record<string,number|null>)[metric],false)}<br/>Previous · {partial?'—':display(metric,(prior as Record<string,number|null>)[metric],false)}</p>
        {metric==='rate' && <p>{fmt(performance(perf.now).engagements)} engagements / {fmt(performance(perf.now).impressions)} impressions</p>}
        <p>A dash marks an unavailable reading or denominator. Select a metric to change the chart.</p>
        <Table head={['Period (UTC)','Current','Prior date','Prior']} rows={series.show.map((row,i)=>({
          id:row.day,cells:[dateLabel(row.day)+(row.day!==row.end?' – '+dateLabel(row.end):''),
            display(metric,(row.values as Record<string,number|null>)[metric],false),
            partial?'—':dateLabel(series.before[i].day),partial?'—':display(metric,(series.before[i].values as Record<string,number|null>)[metric],false)]
        }))}/>
      </>}
      {panel===channel+' performance' && <>
        <p>{dateLabel(range.start)} – {dateLabel(asOf,true)} · {filtered?.name??'All clients'}</p>
        <Table head={['Metric','Value']} rows={(['impressions','engagements','rate','clicks','conversions','posts','followers'] as Metric[]).map(k=>({id:k,cells:[metrics[k][0],display(k,(performance(channelRows) as Record<string,number|null>)[k],false)]}))}/>
      </>}
      {task && (panel==='Action details'||panel==='Review request') && <>
        <p className="muted">{labels.get(task.client??'')??'Agency'} · {task.severity} priority · Due {dateLabel(task.due,true)}</p>
        <h2>{task.title}</h2><p>{task.detail}</p>
        <button className="textlink" onClick={()=>go(!task.client?'system':clients.find(c=>c.id===task.client)?.personal?'personal':'clients',task.client??'all')}>Inspect performance</button>
        {isDemo?<><p>Demo only. This decision stays in your tab.</p><div className="line wrap">
          {task.kind==='approval' && <button className="btn" onClick={()=>resolve('Changes requested')}>Request changes</button>}
          <button className="btn primary" onClick={()=>resolve(task.kind==='approval'?'Approved':'Completed')}>{task.kind==='approval'?'Approve demo':'Mark complete'}</button>
        </div></>:<p>Decisions are disabled for snapshots.</p>}
      </>}
    </Modal>}
    {toast && <div className="toast line" role="status" aria-live="polite"><Icon name="circle-check"/>{toast}</div>}
  </div>
}
