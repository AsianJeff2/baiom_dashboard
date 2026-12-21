import { useState } from 'react'
import { allowance, channels, dateLabel, dollars, fmt, group, pct, percent, periods, performance, production, shift, type Experiment, type Fact, type Snapshot } from './model.ts'
import {Section,Table} from './tables'
import {Select} from './ui'

export function Cohort({snapshot:s}:{snapshot:Snapshot}){
  const start=s.asOf.slice(0,7)+'-01'
  const total=production(s.production.filter(r=>r.day>=start))
  const p=s.policy
  const {slots,remaining,minutes}=allowance(total.enrolled,total.human,p)
  const range=s.from>start?'Partial month · capacity unavailable':remaining===null?'No eligible cohort':
    remaining<0?'Assignment cap exceeded':remaining===0?'No assignment slots left':fmt(remaining)+' assignment slots left'
  return <Section title="Owner workload">
    <div className="numbers">
      {[
        ['Enrolled this month',fmt(total.enrolled)],['Assigned / cap',s.from>start?'—':fmt(total.human)+' / '+fmt(slots)],
        ['Owner touches',fmt(total.touches)],['Held masters',fmt(total.held)],
        ['Weekly minutes left',fmt(minutes)],['Spent / reserved',fmt(p.spent)+' / '+fmt(p.reserved)+' min']
      ].map(([title,value])=><div key={title}><span>{title}</span><strong>{value}</strong></div>)}
    </div>
    <p className="details">Agency-wide · {dateLabel(start)} – {dateLabel(s.asOf)} · {range} · {minutes===null?'Weekly allowance unset':minutes<=0?'Weekly time exhausted':fmt(p.timeBudget)+' min weekly allowance'}. The allocator checks both limits before each assignment.</p>
  </Section>
}
export function Goals({snapshot:s}:{snapshot:Snapshot}){
  const current=periods(s.performance,s.asOf,30).now
  const lookup=new Map(s.campaigns.map(c=>[c.id,c.client]))
  const data=group(current,r=>lookup.get(r.campaign)!)
  return <Section title="Conversion goals · trailing 30 days">
    <p className="details">All campaigns and traffic sources. Baseline and goal use the same 30-day window.</p>
    <Table head={['Account','Baseline','Conversions','Goal','Goal reached','Last sync (UTC)']}
      rows={s.clients.filter(c=>!c.personal).map(c=>{
        const n=s.from>shift(s.asOf,-29)?null:performance(data.get(c.id)??[]).conversions
        return {id:c.id,cells:[c.name,fmt(c.baseline),fmt(n),fmt(c.target),pct(percent(n,c.target)),<span className={c.sync!==s.asOf?'warning':''}>{c.sync?dateLabel(c.sync):'Unavailable'}</span>]}
      })}/>
  </Section>
}

export function Observations({posts,traffic,network}:{posts:Experiment[],traffic:string,network:string}){
  const [age,setAge]=useState('7')
  const [platform,setPlatform]=useState<string>(network!=='all'?network:channels.find(c=>posts.some(p=>p.channel===c && p.age===7 && p.paid===(traffic==='paid')))??channels[0])
  const [paid,setPaid]=useState(traffic==='paid'?'Paid':'Organic')
  const [format,setFormat]=useState('')
  const pool=posts.filter(p=>p.channel===platform && p.age===+age && p.paid===(paid==='Paid'))
  const formats=[...new Set(pool.map(p=>p.format))]
  const selected=formats.includes(format)?format:formats[0]
  const rows=pool.filter(p=>p.format===selected).sort((a,b)=>b.day.localeCompare(a.day))
  const variants=[...group(rows,r=>r.hook)].map(([hook,posts])=>{
    const rates=posts.flatMap(p=>p.views && p.saves!==null?[p.saves/p.views*100]:[])
    const n=rates.length,mean=n?rates.reduce((a,b)=>a+b,0)/n:null
    const se=mean!==null && n>1?Math.sqrt(rates.reduce((a,v)=>a+(v-mean)**2,0)/(n*(n-1))):null
    return {hook,n,mean,se}
  }).sort((a,b)=>(b.mean??-1)-(a.mean??-1))
  const base=variants.find(v=>v.mean!==null)?.mean
  return <Section title="Post performance & experiments">
    <div className="line filters wrap">
      {network==='all' && <Select small value={platform} label="Post channel" change={setPlatform} options={channels.map(c=>[c,c])}/>}
      <Select small value={age} label="Post age" change={setAge} options={[['1','24 hours'],['7','7 days'],['28','28 days']]}/>
      {traffic==='all' && <Select small value={paid} label="Post traffic" change={setPaid} options={['Organic','Paid'].map(x=>[x,x])}/>}
      {selected && <Select small label="Post format" value={selected} change={setFormat} options={formats.map(f=>[f,f])}/>}
    </div>
    <p className="details">Post dates follow the reporting window. Each row covers the same time since publication. Reach stays separate for each post.</p>
    <Table key={[age,platform,paid,selected].join(':')} limit={5} head={['Published','Hook','Offer','Length','Reach','Views','Watch time','Completion','Saves','Shares','Profile visits']}
      empty="No posts with a complete observation window for these filters."
      rows={rows.map(r=>({id:r.id,cells:[
        r.url?<a href={r.url} rel="noopener noreferrer" target="_blank">{dateLabel(r.day)}</a>:dateLabel(r.day),
        r.hook,r.offer,r.seconds?fmt(r.seconds)+'s':'—',fmt(r.reach),fmt(r.views),r.watchSeconds===null?'—':fmt(r.watchSeconds)+'s',
        pct(percent(r.retained,r.views)),fmt(r.saves),fmt(r.shares),fmt(r.profileVisits)
      ]}))}/>
    {variants.length>0 && <>
      <h3>Hook comparison</h3>
      <Table head={['Hook','Eligible posts','Mean saves / views','Standard error','Gap to leading hook']}
        rows={variants.map(v=>({id:v.hook,cells:[v.hook,fmt(v.n),pct(v.mean,2),v.se===null?'—':fmt(v.se,2)+' pp',
          v.mean===null || base==null?'—':fmt(v.mean-base,2)+' pp']}))}/>
      <p className="details">Equal post weights. Standard error uses variation across posts. These observed differences can guide a controlled test. They do not establish which hook caused the result.</p>
    </>}
  </Section>
}
