import {useState,type ReactNode} from 'react'
import type {Client, Campaign, Fact, Job, Service, Task, Snapshot, periods} from './model.ts'
import {group,performance,production,health,fmt,short,pct,percent,dollars,dateLabel,shift,trend} from './model.ts'
import {colors,Icon,Sprite,Delta,Pages} from './ui'
import {Spark} from './charts'

export function Section({title,action='',click,children,className=''}:{title:string,action?:string,click?:()=>void,children:ReactNode,className?:string}){
  return <section className={'surface section '+className}>
    <div className="line spread bar"><h2>{title}</h2>
      {click && <button className="textlink" onClick={click}>{action}</button>}</div>
    {children}
  </section>
}

export function Table({head,rows,limit=8,empty='No records in this view.'}:{head:ReactNode[],rows:{id:string,cells:ReactNode[],click?:()=>void}[],limit?:number,empty?:string}){
  const [index,setIndex]=useState(0)
  const page=Math.min(index,Math.max(0,Math.ceil(rows.length/limit)-1))
  return rows.length?<><div className="scroll"><table>
    <thead><tr>{head.map((h,i)=><th key={i}>{h}</th>)}</tr></thead>
    <tbody>{rows.slice(page*limit,(page+1)*limit).map(({id,cells,click})=>
      <tr key={id} onClick={click} className={click?'clickable':''}>
        {cells.map((c,i)=><td key={i}>{i===0 && click?<button className="rowBtn">{c}</button>:c}</td>)}
      </tr>
    )}</tbody>
  </table></div><Pages count={rows.length} {...{page,setPage:setIndex,limit}}/></>:<p className="empty">{empty}</p>
}

export function Clients({snapshot,period,select,all,full=false}:{snapshot:Snapshot,period:ReturnType<typeof periods<Fact>>,select:(id:string)=>void,all?:()=>void,full?:boolean}){
  type Sort='impressions'|'rate'|'conversions'|'growth'
  const [sort,setSort]=useState<Sort>('impressions')
  const [asc,setAsc]=useState(false)
  const [find,setFind]=useState('')
  const ids=new Map(snapshot.campaigns.map(c=>[c.id,c.client]))
  const account=(r:Fact)=>ids.get(r.campaign)!
  const now=group(period.now,account),prev=group(period.before,account)
  const rows=snapshot.clients.map((c,i)=>({...c,i})).filter(c=>!c.personal && c.name.toLowerCase().includes(find.toLowerCase()) && (full||now.has(c.id)||prev.has(c.id)))
    .map(c=>{
      const rows=now.get(c.id)??[],current=performance(rows),before=performance(prev.get(c.id)??[])
      const growth=trend(current.impressions,before.impressions)
      const daily=group(rows,r=>r.day)
      const series=Array.from({length:period.days},(_,j)=>performance(daily.get(shift(period.start,j))??[]).impressions)
      return {...c,...current,series,growth,previous:before.impressions}
    }).sort((a,b)=>(asc?1:-1)*((a[sort]??-Infinity)-(b[sort]??-Infinity)))
  function head(key:Sort,title:string) {
    return <button className="line" onClick={()=>{setSort(key);setAsc(key===sort?!asc:false)}}>{title}
      {sort===key && <Icon name={asc?'arrow-up':'arrow-down'} size={13}/>}</button>
  }
  return <section className="surface section">
    <div className="line spread bar"><h2>{full?'Client portfolio':'Client performance'}</h2>
      {full?<label className="query"><Icon name="search" size={15}/><input type="search" name="client" autoComplete="off" placeholder="Find client…" aria-label="Search clients" value={find} onChange={e=>setFind(e.target.value)}/></label>:
        <button className="textlink" onClick={all}>View all</button>}
    </div>
    <Table limit={full?8:5} head={['Client',head('impressions','Impressions'),head('rate','Eng. rate'),head('conversions','Conversions'),head('growth','Growth'),...(full?['Trend']:[])]}
      rows={rows.slice(0,full?undefined:5).map(r=>({id:r.id,click:()=>select(r.id),cells:[
        <span className="line"><Sprite index={r.i}/>{r.name}</span>,short(r.impressions),pct(r.rate,2),fmt(r.conversions),
        <Delta now={r.impressions} before={r.previous}/>,...(full?[<Spark values={r.series} color={(r.growth??0)<0?'#ff8991':colors[1]}/>]:[])
      ]}))}/>
  </section>
}

export function Campaigns({campaigns,rows,select,personal=false}:{campaigns:Campaign[],rows:Fact[],select:(id:string)=>void,personal?:boolean}){
  const grouped=group(rows,r=>r.campaign)
  return <Section title={personal?'Content performance':'Campaign analytics'}>
    <Table head={['Campaign','Posts','Impressions','Engagements','Eng. rate','Clicks','Conversions','Ad spend','ROAS']}
      rows={campaigns.map(c=>{
        const x=performance(grouped.get(c.id)??[])
        return {id:c.id,click:()=>select(c.id),cells:[c.name,fmt(x.posts),fmt(x.impressions),fmt(x.engagements),pct(x.rate,2),fmt(x.clicks),fmt(x.conversions),dollars(x.spend),x.roas===null?'—':fmt(x.roas,2)+'×']}
      })}/>
  </Section>
}

export function PersonalBreakdown({rows}:{rows:Fact[]}){
  return <Section title="Personal brand">
    <Table head={['Channel','Net followers','Published','Impressions','Eng. rate','Conversions']}
      rows={[...group(rows,r=>r.channel)].map(([channel,data])=>{
        const x=performance(data)
        return {id:channel,cells:[channel,fmt(x.followers),fmt(x.posts),fmt(x.impressions),pct(x.rate,2),fmt(x.conversions)]}
      })}/>
  </Section>
}
export function Conversion({total,windowDays}:{windowDays:number,total:ReturnType<typeof performance>}){
  const {impressions,clicks,conversions,cvr,value,cpa}=total
  return <Section title="Conversion tracking">
    <p className="details">{windowDays}-day attribution · {fmt(clicks)} clicks from {fmt(impressions)} impressions · {fmt(conversions)} attributed conversions · {fmt(total.unmatched)} unmatched outcomes</p>
    <div className="numbers">
      {[['Link clicks',fmt(clicks)],['Click-through rate',pct(percent(clicks,impressions),2)],['Conversion rate',pct(cvr,2)],['Cost per conversion',dollars(cpa)],['Attributed value',dollars(value)]].map(([title,value])=>
        <div key={title}><span>{title}</span><strong>{value}</strong></div>)}
    </div>
  </Section>
}

export function Tasks({tasks,clients,day,select,openAll,limit=8,action='View all',title}:{tasks:Task[],clients:Client[],day:string,select:(t:Task)=>void,openAll?:()=>void,limit?:number,action?:string,title:string}){
  const [index,setIndex]=useState(0)
  const page=openAll?0:Math.min(index,Math.max(0,Math.ceil(tasks.length/limit)-1))
  const names=new Map(clients.map(c=>[c.id,c.name]))
  return <Section title={title} action={action} click={openAll}>
    <div className="tasklist">{tasks.slice(page*limit,(page+1)*limit).map(t=>{
      const due=t.due<day?'Overdue · '+dateLabel(t.due):t.due===day?'Today':t.due===shift(day,1)?'Tomorrow':dateLabel(t.due)
      return <button className="task line" key={t.id} onClick={()=>select(t)}>
        <span className={'priority '+t.severity}><Icon size={17} name={t.kind==='approval'?'clipboard-check':t.severity==='High'?'circle-alert':t.severity==='Medium'?'chart-no-axes-combined':'server'}/></span>
        <span className="grow"><b>{t.title}</b><small>{names.get(t.client??'')??'Agency'} · {due}</small></span>
        <span className={'severity '+t.severity}>{t.severity}</span>
        <Icon name="chevron-right" size={16}/>
      </button>
    })}{!tasks.length && <p className="empty">Nothing waiting for review.</p>}</div>
    {!openAll && <Pages count={tasks.length} limit={limit} page={page} setPage={setIndex}/>}
  </Section>
}

export function Automation({total,cap,goal}:{total:ReturnType<typeof production>,cap:number,goal:number}){
  const stats:[string,number|null,string][]=[['Unattended clearance',total.auto,colors[1]],['Owner assignment',total.review,colors[0]]]
  return <Section title="Automation efficiency" className="diagnostic">
    <div className="inset">
      <div className="line spread"><strong>{fmt(total.cleared)} of {fmt(total.enrolled)}</strong><Icon name="workflow" size={24}/></div>
      <p>Enrolled masters cleared without human work</p>
      {stats.map(([label,n,c])=><div className="gauge" key={label}>
        <div className="line spread"><span>{label}</span><b>{pct(n)}</b></div>
        <div className="track"><div style={{width:(n??0)+'%',background:c}}/></div>
      </div>)}
      <p className={'note '+((total.review??0)>cap || (total.auto??100)<goal?'warning':'')}>
        {total.review===null?'No cohort data.':(total.review>cap?'Above owner cap. ':total.auto!==null && total.auto<goal?'Clearance below target. ':'Within targets. ')}
        {goal}% clearance target · {cap}% owner cap
      </p>
      <p>First-pass yield {pct(total.yield)} · Hands-off delivery {pct(total.live)} of {fmt(total.due)} due</p>
    </div>
  </Section>
}

export function Operations({clients,rows,cap}:{clients:Client[],rows:Job[],cap:number}){
  const grouped=group(rows,r=>r.client)
  return <Section title="Production by account">
    <Table head={['Account','Promised','Verified live','Revisions','Direct cost','Per approved','Per live','Avg. turnaround','Owner share','Auto clearance','Held']}
      rows={clients.map(c=>{
        const p=production(grouped.get(c.id)??[])
        return {id:c.id,cells:[c.name,fmt(p.promised),fmt(p.delivered),fmt(p.revisions),dollars(p.cost),dollars(p.perApproved),dollars(p.unit),p.turn===null?'—':fmt(p.turn,1)+'h',<span className={(p.review??0)>cap?'warning':''}>{pct(p.review)}</span>,pct(p.auto),fmt(p.held)]}
      })}/>
  </Section>
}

export function Capacity({services,day}:{services:Service[],day:string}){
  const list=services.filter(s=>s.day===day).sort((a,b)=>b.queue/b.capacity-a.queue/a.capacity)
  return <Section title="Capacity & bottlenecks" className="diagnostic">
    <div className="inset"><p>Highest queue loads · {dateLabel(day)}</p>
      {list.slice(0,4).map(s=>{
        const load=percent(s.queue,s.capacity)!
        return <div key={s.name} className="gauge">
          <div className="line spread"><span>{s.name}</span><b>{s.queue} / {s.capacity} · {pct(load,0)}</b></div>
          <div className="track"><div style={{width:Math.min(100,load)+'%',background:load>=80?colors[3]:colors[1]}}/></div>
        </div>
      })}{!list.length && <p>No telemetry available.</p>}
    </div>
  </Section>
}
export function Services({rows,day}:{rows:Service[],day:string}){
  return <Section title="API & error monitoring"><Table head={['Service','Requests','Errors','Availability','Latest p95','Latest queue','Oldest job','Deadline slack','Quota left','Sync lag','Infra cost']}
    rows={[...group(rows,r=>r.name)].map(([name,data])=>{
      const h=health(data),s=data.find(r=>r.day===day)!
      return {id:name,cells:[name,fmt(h.requests),fmt(h.errors),<span className={h.uptime!==null && h.uptime<99.5?'warning':'positive'}>{pct(h.uptime,2)}</span>,fmt(s.latencyMs)+' ms',s.queue+' / '+s.capacity,s.oldestMinutes+' min',s.slackMinutes===null?'—':s.slackMinutes+' min',pct(s.quota,0),s.syncMinutes+' min',dollars(h.infra)]}
    })}/></Section>
}
