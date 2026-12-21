import { createElement, useEffect, useRef } from 'react'
import { icons } from './icons'
import { fmt, pct, short, dollars, trend } from './model.ts'

export function Icon({name,size=18}:{name:string,size?:number}) {
  return <svg width={size} height={size} aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    {icons[name]?.map(([tag,props],key)=>createElement(tag,{...props,key}))}
  </svg>
}
export function Brand(){
  return <span className="brand" translate="no"><svg viewBox="0 0 40 36" fill="none" width="36" height="34" aria-hidden="true">
    <defs><linearGradient id="brand" x2=".8" y2="1"><stop stopColor="#d7c8ff"/><stop offset="1" stopColor="#8961ff"/></linearGradient></defs>
    <path d="M1 31.5 14.3 5A3.7 3.7 0 0 1 17.6 3H24L10 31.5zM14 31.5 27 5l4.7 9.2-8.4 17.3zM27.4 31.5l6.2-12.8 6.3 12.8z" fill="url(#brand)"/>
  </svg><b>BAIOM</b></span>
}

export const colors=['#a78bfa','#42d6bb','#66abff','#ffab72']
export const art=['#c9bbff','#ffb885','#92c4ff','#a7dfc8','#ff9fa8','#f6dc92']
const marks=[
  <path d="M4 20V4h16v4h-11v2h8v4h-8v6z"/>,
  <g fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="6.5"/><ellipse cx="12" cy="12" rx="11" ry="3.8" transform="rotate(-35 12 12)"/></g>,
  <path d="m2 8 10-5 10 5-10 5zm1 4 2-1 7 3.5 7-3.5 2 1-9 4.6zm0 4 2-1 7 3.5 7-3.5 2 1-9 4.6z"/>,
  <path d="M1 20 10 4l3 5-6 11zm8 0 7-13 7 13z"/>,
  <path d="m1 4 11 17 11-17h-6l-5 8-5-8z"/>,
  <g><circle cx="8" cy="8" r="4"/><circle cx="16" cy="16" r="4"/><circle cx="8" cy="16" r="4"/><circle cx="16" cy="8" r="4"/></g>
]
export function Sprite({index}:{index:number}){
  const i=index%marks.length
  return <span className="sprite" style={{background:art[i]}}><svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="currentColor">{marks[i]}</svg></span>
}
export function Platform({index}:{index:number}) {
  return <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="white">
    {index===0?<><defs><linearGradient id="ig" x1="0" y1="1" x2=".7" y2="0"><stop stopColor="#ffce4a"/><stop offset=".47" stopColor="#ff3468"/><stop offset="1" stopColor="#9851ed"/></linearGradient></defs>
      <rect x="1" y="1" width="22" height="22" rx="6" fill="url(#ig)"/><g fill="none" stroke="white" strokeWidth="1.7"><rect x="4.7" y="4.7" width="14.6" height="14.6" rx="4.6"/><circle cx="12" cy="12" r="3.5"/></g><circle cx="16.6" cy="7.6" r="1.1"/></>:
    index===1?['#30edef','#ff285e','#fff'].map((fill,i)=><path key={i} fill={fill} transform={['translate(-1 -.6)','translate(1 .7)',''][i]} d="M13 2h3.5c.2 2.6 1.5 4.6 4.5 5v3.6a8 8 0 0 1-4.5-1.5v6.5a6 6 0 1 1-6.9-5.9v3.7a2.5 2.5 0 1 0 3.4 2.3Z"/>):
    index===2?<><rect x=".5" y="4" width="23" height="16" rx="5" fill="#ff343f"/><path d="M10 8v8l6-4z"/></>:
    <><circle cx="12" cy="12" r="11" fill="#3079fc"/><path d="M14 23v-8h2.8l.5-3H14V9c0-1 1-1.5 2-1.5h1.5V5h-3c-2.5 0-4 1.6-4 4v3H8v3h2.5v8z"/></>}
  </svg>
}
export const metrics={
  impressions:['Total impressions','eye','Times scoped content was displayed. Repeat views count.'],
  rate:['Engagement rate','heart','Total engagements divided by impressions. The comparison shows relative change.'],
  conversions:['Conversions','target','Deduplicated attributed events under the connected source’s conversion rules.'],
  posts:['Content published','send','Published placements. One piece released on two platforms counts twice.'],
  engagements:['Engagements','heart','Total measured interactions across placements.'],
  followers:['Net followers','users','New follows less unfollows in the period.'],
  clicks:['Link clicks','mouse-pointer-click','Clicks through to campaign destinations.'],
  cvr:['Conversion rate','target','Attributed conversions divided by link clicks.'],
  delivered:['Deliverables','package','Distinct masters confirmed live across required destinations.'],
  unit:['Cost per deliverable','circle-dollar-sign','Attributable production costs including failed attempts divided by verified live masters.'],
  turn:['Avg. turnaround','timer','Total elapsed hours from assignment to completion divided by deliveries.'],
  auto:['Auto clearance','zap','Masters cleared without human work divided by all masters enrolled at first QA, including holds.'],
  uptime:['API availability','activity','Successful requests divided by all requests. This is request-based availability.'],
  requests:['API requests','workflow','Total attempts across reporting services, including failures.'],
  errors:['Errors','triangle-alert','Failed requests across reporting services.'],
  infra:['Infrastructure','server','Metered infrastructure charges for this period.']
} as const
export type Metric=keyof typeof metrics
export const display=(key:Metric,v:number|null,compact=true)=>{
  if(v===null || v===undefined)return '—'
  if(['rate','cvr','auto','uptime'].includes(key))return pct(v,2)
  if(key==='turn')return fmt(v,1)+'h'
  if(key==='infra'||key==='unit')return dollars(v)
  return compact?short(v):fmt(v)
}
export function Delta({now,before,invert=false}:{now:number|null,before:number|null,invert?:boolean}){
  const t=trend(now,before)
  return <span className={'delta '+(t===null || Math.abs(t)<.05?'neutral':(t>0)!==invert?'gain':'loss')}>
    {t!==null && Math.abs(t)>=.05 && <Icon size={14} name={t>0?'arrow-up-right':'arrow-down-right'}/>}
    {t===null?'—':pct(Math.abs(t),1)}
  </span>
}
export function Select({value,options,change,icon,label,small=false}:{
  value:string,options:string[][],change:(s:string)=>void,icon?:string,label:string,small?:boolean
}) {
  return <label className={'btn pick '+(small?'small':'')}>
    {icon && <Icon name={icon} size={16}/>}
    <span>{options.find(([k])=>k===value)?.[1]}</span><Icon name="chevron-down" size={15}/>
    <select name={label} aria-label={label} value={value} onChange={e=>change(e.target.value)}>
      {options.map(([k,v])=><option key={k} value={k}>{v}</option>)}
    </select>
  </label>
}
export function Modal({title,children,close}:{title:string,children:React.ReactNode,close:()=>void}){
  const el=useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    const dialog=el.current!
    const opener=document.activeElement
    dialog.showModal()
    if(window.innerWidth>700)dialog.querySelector<HTMLInputElement>('input[type=search]')?.focus()
    return ()=>{
      dialog.close()
      if(opener instanceof HTMLElement && opener.isConnected)opener.focus({preventScroll:true})
    }
  },[])
  return <dialog ref={el} aria-label={title} onCancel={close} onClick={e=>{if(e.target===el.current)close()}}>
    <section className="dialogBody"><div className="line spread"><h2>{title}</h2><button className="icon" aria-label="Close" onClick={close}><Icon name="x"/></button></div>{children}</section>
  </dialog>
}
export function Pages({count,page,setPage,limit=8}:{count:number,page:number,setPage:(n:number)=>void,limit?:number}) {
  if(count<=limit)return null
  return <div className="line pagination"><span>{page*limit+1}–{Math.min(count,(page+1)*limit)} of {count}</span>
    <button className="icon" aria-label="Previous page" disabled={!page} onClick={()=>setPage(page-1)}><Icon name="chevron-left"/></button>
    <button className="icon" aria-label="Next page" disabled={(page+1)*limit>=count} onClick={()=>setPage(page+1)}><Icon name="chevron-right"/></button>
  </div>
}
