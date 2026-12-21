export const channels = ['Instagram','TikTok','YouTube','Facebook'] as const
export type Channel = typeof channels[number]
export type Client = { id:string, name:string, sector:string, personal:boolean, baseline:number|null, target:number|null, sync:string|null }
export type Campaign = { id:string, client:string, name:string }
export type Fact = {
  day:string, campaign:string, channel:Channel, paid:boolean, posts:number|null, impressions:number|null,
  engagements:number|null, clicks:number|null, conversions:number|null, spendCents:number|null,
  valueCents:number|null, netFollowers:number|null, unmatched:number|null
}
export type Job = {
  day:string, client:string, delivered:number, human:number, hours:number, costCents:number,
  enrolled:number, cleared:number, held:number, firstPass:number, due:number,
  handsOff:number, promised:number, revisions:number, touches:number, approved:number
}
export type Service = {
  day:string, name:string, requests:number, errors:number, costCents:number,
  queue:number, capacity:number, latencyMs:number, oldestMinutes:number, quota:number|null,
  slackMinutes:number|null, syncMinutes:number
}
export type Experiment = {
  id:string, campaign:string, channel:Channel, day:string, age:number, paid:boolean,
  hook:string, format:string, seconds:number, offer:string, url:string|null,
  reach:number|null, views:number|null, watchSeconds:number|null, shares:number|null,
  saves:number|null, profileVisits:number|null, retained:number|null
}
export type Policy = {
  ownerCap:number, clearanceGoal:number, timeBudget:number|null, spent:number, reserved:number,
  overheadCents:number, attributionDays:number, missing:string[]
}
export type Task = {
  id:string, kind:'action'|'approval', title:string, detail:string, due:string,
  client:string|null, severity:'High'|'Medium'|'Low'
}
export type Snapshot = {
  version:1, asOf:string, from:string, clients:Client[], campaigns:Campaign[],
  performance:Fact[], production:Job[], services:Service[], tasks:Task[], experiments:Experiment[], policy:Policy
}

export function shift(day:string, by:number) {
  const d=new Date(day+'T00:00:00Z')
  d.setUTCDate(d.getUTCDate()+by)
  return d.toISOString().slice(0,10)
}
export function dateLabel(day:string, year=false) {
  return new Date(day+'T00:00:00Z').toLocaleDateString('en-US',{
    month:'short', day:'numeric', year:year?'numeric':undefined, timeZone:'UTC'
  })
}
const date=(v:unknown)=>typeof v==='string' && /^\d{4}-\d\d-\d\d$/.test(v)
    && Number.isFinite(Date.parse(v)) && shift(v,0)===v
function ensure(ok:unknown, label:string): asserts ok {
  if(!ok) throw new Error('Invalid snapshot · '+label)
}
const label=(v:unknown)=>typeof v==='string' && v.trim().length>0 && v.length<=250
const id=(v:unknown)=>typeof v==='string' && /^[A-Za-z0-9_-]{1,80}$/.test(v)
const observed=(v:unknown)=>v===null || whole(v)
const whole=(v:unknown)=>Number.isSafeInteger(v) && Number(v)>=0
function unique<T>(rows:T[], key:(v:T)=>string, table:string) {
  const keys=new Set(rows.map(key))
  ensure(keys.size===rows.length, 'duplicate key in '+table)
  return keys
}
function keys(obj:object, allowed:string) {
  const fields=allowed.split(' ')
  ensure(obj && typeof obj==='object' && Object.keys(obj).length===fields.length &&
    fields.every(k=>Object.hasOwn(obj,k)), 'expected fields '+allowed)
}

// Validate atomically before replacing a view. Never mix fixtures with partial data.
export function validate(s:Snapshot) {
  keys(s, 'version asOf from clients campaigns performance production services tasks experiments policy')
  ensure(s.version===1 && date(s.asOf) && date(s.from) && s.from<=s.asOf && s.asOf<=new Date().toISOString().slice(0,10),
    'version 1 requires a valid reporting window')
  for(const k of ['clients','campaigns','performance','production','services','tasks','experiments'] as const) {
    ensure(Array.isArray(s[k]),k+' must be an array')
  }
  const p=s.policy
  keys(p,'ownerCap clearanceGoal timeBudget spent reserved overheadCents attributionDays missing')
  ensure([p.ownerCap,p.clearanceGoal,p.spent,p.reserved,p.overheadCents,p.attributionDays].every(whole)
    && p.ownerCap<=100 && p.clearanceGoal<=100 && observed(p.timeBudget) && Array.isArray(p.missing)
    && p.missing.every(label),'policy and coverage')
  ensure(s.clients.length>0,'missing workspace scope')
  s.clients.forEach(c=>{
    keys(c,'id name sector personal baseline target sync')
    ensure(id(c.id) && c.id!=='all' && label(c.name) && label(c.sector) && typeof c.personal==='boolean'
      && observed(c.baseline) && observed(c.target) && (c.sync===null || date(c.sync) && c.sync<=s.asOf),'account')
  })
  const clients=unique(s.clients,c=>c.id,'clients')
  s.campaigns.forEach(c=>{
    keys(c,'id client name')
    ensure(id(c.id) && c.id!=='all' && clients.has(c.client) && label(c.name),'campaign')
  })
  const campaigns=unique(s.campaigns,c=>c.id,'campaigns')
  const inside=(v:string)=>date(v) && v>=s.from && v<=s.asOf
  s.performance.forEach(r=>{
    keys(r,'day campaign channel paid posts impressions engagements clicks conversions spendCents valueCents netFollowers unmatched')
    ensure(inside(r.day) && campaigns.has(r.campaign) && channels.includes(r.channel)
      && [r.posts,r.impressions,r.engagements,r.clicks,r.conversions,r.spendCents,r.valueCents,r.unmatched].every(observed) && typeof r.paid==='boolean'
      && (r.netFollowers===null || Number.isSafeInteger(r.netFollowers)),'performance row')
  })
  unique(s.performance,r=>[r.day,r.campaign,r.channel,r.paid].join('|'),'performance')
  s.production.forEach(r=>{
    keys(r,'day client delivered human hours costCents enrolled cleared held firstPass due handsOff promised revisions touches approved')
    ensure(inside(r.day) && clients.has(r.client) && [r.delivered,r.human,r.costCents,r.enrolled,r.cleared,
      r.held,r.firstPass,r.due,r.handsOff,r.promised,r.revisions,r.touches,r.approved].every(whole)
      && r.human+r.cleared<=r.enrolled && r.held+r.cleared<=r.enrolled
      && r.handsOff<=r.due && r.firstPass<=r.cleared && Number.isFinite(r.hours) && r.hours>=0 && (r.delivered>0 || r.hours===0),'production row')
  })
  unique(s.production,r=>r.day+'|'+r.client,'production')
  s.services.forEach(r=>{
    keys(r,'day name requests errors costCents queue capacity latencyMs oldestMinutes quota slackMinutes syncMinutes')
    ensure(inside(r.day) && label(r.name) && [r.requests,r.errors,r.costCents,r.queue,r.capacity,r.latencyMs,r.oldestMinutes,r.syncMinutes].every(whole)
      && (r.quota===null || whole(r.quota) && r.quota<=100) && (r.slackMinutes===null||Number.isSafeInteger(r.slackMinutes))
      && r.errors<=r.requests && r.capacity>0,'service row')
  })
  const svc=unique(s.services,r=>r.day+'|'+r.name,'services')
  for(const name of new Set(s.services.map(r=>r.name))) {
    ensure(svc.has(s.asOf+'|'+name),'service without a current reading')
  }
  s.experiments.forEach(r=>{
    keys(r,'id campaign channel day age paid hook format seconds offer url reach views watchSeconds shares saves profileVisits retained')
    ensure(id(r.id) && campaigns.has(r.campaign) && channels.includes(r.channel) && inside(r.day)
      && [1,7,28].includes(r.age) && shift(r.day,r.age)<=s.asOf && typeof r.paid==='boolean'
      && label(r.hook) && label(r.format) && label(r.offer) && whole(r.seconds)
      && [r.reach,r.views,r.watchSeconds,r.shares,r.saves,r.profileVisits,r.retained].every(observed)
      && (r.retained===null || r.views!==null && r.retained<=r.views)
      && (r.url===null || /^https:\/\/(www\.)?(instagram\.com|facebook\.com|tiktok\.com|youtube\.com)\/[^\s]+$/i.test(r.url)),'post observation')
  })
  unique(s.experiments,r=>[r.id,r.age].join('|'),'post observations')
  s.tasks.forEach(t=>{
    keys(t,'id kind title detail due client severity')
    ensure(id(t.id) && label(t.title) && label(t.detail) && date(t.due)
      && (t.client===null || clients.has(t.client)) && ['action','approval'].includes(t.kind)
      && ['High','Medium','Low'].includes(t.severity),'task')
  })
  unique(s.tasks,t=>t.id,'tasks')
  return s
}

export const sum=<T,>(rows:T[],key:keyof T)=>rows.reduce((a,r)=>a+Number(r[key]),0)
export const ratio=(n:number|null,d:number|null)=>d && n!==null ? n/d : null
export const percent=(n:number|null,d:number|null)=>d && n!==null ? n/d*100 : null
export const fmt=(v:number|null, digits=0)=>v===null?'—':v.toLocaleString('en-US',{maximumFractionDigits:digits,minimumFractionDigits:digits})
export function short(v:number|null) {
  if(v===null) return '—'
  const n=Math.abs(v)
  const scale=n>=1e9?1e9:n>=1e6?1e6:n>=1e4?1e3:1
  return scale===1 ? fmt(v) : Number((v/scale).toFixed(scale===1e3?1:2))+(scale===1e9?'B':scale===1e6?'M':'K')
}
export const dollars=(v:number|null)=>v===null?'—':'$'+fmt(v,2)
export const pct=(v:number|null,n=1)=>v===null?'—':fmt(v,n)+'%'
export const trend=(now:number|null,prev:number|null)=>now==null || prev==null || !prev?null:100*(now-prev)/Math.abs(prev)

export function group<T>(rows:T[], get:(item:T)=>string) {
  const map=new Map<string,T[]>()
  for(const item of rows) {
    const key=get(item)
    if(!map.has(key)) map.set(key,[])
    map.get(key)!.push(item)
  }
  return map
}
export function measured<T>(rows:T[],key:keyof T) {
  return rows.length && rows.every(r=>r[key]!=null) ? sum(rows,key) : null
}
export function performance(rows:Fact[]) {
  const impressions=measured(rows,'impressions'), engagements=measured(rows,'engagements')
  const spend=ratio(measured(rows,'spendCents'),100), value=ratio(measured(rows,'valueCents'),100)
  const conversions=measured(rows,'conversions'), clicks=measured(rows,'clicks')
  return {impressions,engagements,rate:percent(engagements,impressions),conversions,clicks,
    posts:measured(rows,'posts'),followers:measured(rows,'netFollowers'),spend,value,roas:ratio(value,spend),
    cvr:percent(conversions,clicks),cpa:ratio(spend,conversions),unmatched:measured(rows,'unmatched')}
}
export function production(rows:Job[]) {
  const delivered=measured(rows,'delivered'), human=measured(rows,'human'), cost=ratio(measured(rows,'costCents'),100)
  const enrolled=measured(rows,'enrolled'), due=measured(rows,'due'), cleared=measured(rows,'cleared')
  return {delivered,human,cost,enrolled,cleared,due,unit:ratio(cost,delivered),turn:ratio(measured(rows,'hours'),delivered),
    auto:percent(cleared,enrolled),review:percent(human,enrolled),yield:percent(measured(rows,'firstPass'),enrolled),
    live:percent(measured(rows,'handsOff'),due),held:measured(rows,'held'),touches:measured(rows,'touches'),
    promised:measured(rows,'promised'),revisions:measured(rows,'revisions'),perApproved:ratio(cost,measured(rows,'approved'))}
}
export function allowance(enrolled:number|null,assigned:number|null,p:Policy){
  const slots=enrolled===null ? null : Math.floor(enrolled*p.ownerCap/100)
  return {slots,remaining:slots===null || assigned===null?null:slots-assigned,
    minutes:p.timeBudget===null?null:p.timeBudget-p.spent-p.reserved}
}
export function health(rows:Service[]) {
  const requests=measured(rows,'requests'), errors=measured(rows,'errors')
  return {requests,errors,infra:ratio(measured(rows,'costCents'),100),
    uptime:percent(requests!==null && errors!==null?requests-errors:null,requests)}
}

export function periods<T extends {day:string}>(rows:T[], end:string, days:number) {
  const start=shift(end,1-days), prior=shift(start,-days)
  const now:T[]=[], before:T[]=[]
  for(const r of rows) {
    if(r.day>=start && r.day<=end) now.push(r)
    else if(r.day>=prior && r.day<start) before.push(r)
  }
  return {now,before,start,prior,end,days}
}
export function buckets<T extends {day:string},U>(rows:T[],start:string,days:number,step:number,calc:(xs:T[])=>U) {
  const map=group(rows,r=>r.day)
  const out:{day:string,end:string,values:U}[]=[]
  for(let i=0;i<days;i+=step) {
    const batch:T[]=[]
    const end=Math.min(i+step,days)
    for(let j=i;j<end;j++) batch.push(...(map.get(shift(start,j))||[]))
    out.push({day:shift(start,i),end:shift(start,end-1),values:calc(batch)})
  }
  return out
}

export function csv(rows:Record<string,unknown>[]) {
  if(!rows.length) return ''
  const quote=(v:unknown)=>{
    let s=String(v??'')
    if(typeof v==='string' && /^[\s\u0000-\u001f]*[=+@-]/.test(s)) s="'"+s
    return '"'+s.replaceAll('"','""')+'"'
  }
  const head=Object.keys(rows[0])
  return [head,...rows.map(r=>head.map(k=>r[k]))].map(r=>r.map(quote).join(',')).join('\r\n')
}
