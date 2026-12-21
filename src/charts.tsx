import { useState, useId } from 'react'
import { colors, Icon, Delta, metrics, display, Select, Platform, type Metric } from './ui'
import { channels, dateLabel, measured, short, pct, percent, fmt, type Fact } from './model.ts'

type NumberList=(number|null)[]
type Entry={day:string,end:string,values:Partial<Record<Metric,number|null>>}
function curve(points:[number,number][]) {
  return points.map(([x,y],i)=>{
    if(!i)return 'M'+x+' '+y
    const [a,b]=points[i-1], dx=(x-a)*.42
    const left=points[i-2]?.[1]??b, right=points[i+1]?.[1]??y
    const clamp=(v:number)=>Math.max(Math.min(y,b),Math.min(Math.max(y,b),v))
    return 'C'+[a+dx,clamp(b+(y-left)*.17),x-dx,clamp(y-(right-b)*.17),x,y].join(' ')
  }).join('')
}
function Series({values,lo,hi,color,ghost=false,spark=false}:{values:NumberList,lo:number,hi:number,color:string,ghost?:boolean,spark?:boolean}){
  const uid=useId(), width=600, height=200
  const groups:[number,number][][]=[]
  values.forEach((v,i)=>{
    if(v===null)return
    if(!i || values[i-1]===null)groups.push([])
    groups.at(-1)!.push([values.length===1?width/2:i*width/(values.length-1),height*(hi-v)/(hi-lo)])
  })
  return <svg viewBox="0 0 600 200" preserveAspectRatio="none" width="100%" height="100%" aria-hidden="true">
    <defs><linearGradient id={uid} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor={color} stopOpacity={spark?.31:.34}/><stop offset="1" stopColor={color} stopOpacity=".005"/>
    </linearGradient></defs>
    {groups.map((g,i)=>{
      const path=curve(g)
      return <g key={i}>
        {!ghost && <path d={path+'L'+g.at(-1)![0]+' 200L'+g[0][0]+' 200Z'} fill={'url(#'+uid+')'}/>}
        <path d={g.length===1?path+'h2':path} fill="none" stroke={color} strokeLinecap="round" strokeLinejoin="round"
          strokeWidth={spark?1.85:ghost?1.7:2.6} strokeDasharray={ghost?'4 5':undefined} vectorEffect="non-scaling-stroke"/>
      </g>
    })}
  </svg>
}
export function Spark({values,color}:{values:NumberList,color:string}) {
  const ns=values.filter(v=>v!==null)
  if(!ns.length)return null
  const floor=Math.min(...ns),top=Math.max(...ns),gap=top-floor||1
  return <div className="spark"><Series values={values} lo={floor-gap*.15} hi={top+gap*.12} color={color} spark/></div>
}
export function Cards({keys,current,prior,data,select,selected}:{keys:Metric[],current:Record<string,number|null>,prior:Record<string,number|null>,data:Entry[],select:(k:Metric)=>void,selected:Metric}){
  return <div className="cards">{keys.map((key:Metric,i:number)=>{
    const [title,icon,desc]=metrics[key], color=colors[i]
    const values=data.map(r=>r.values[key]??null)
    const n=Math.max(1,Math.ceil(values.length/17))
    const spark=values.filter((_,i)=>i%n===0 || i===values.length-1)
    return <button key={key} className="surface card" aria-pressed={selected===key} onClick={()=>select(key)}
      title={desc+' Current · '+display(key,current[key],false)+' · Prior · '+display(key,prior[key],false)} style={{'--accent':color} as React.CSSProperties}>
      <span className="line"><span className="tileIcon"><Icon name={icon} size={17}/></span>{title}</span>
      <strong>{display(key,current[key])}</strong>
      <span className="line compare"><Delta now={current[key]} before={prior[key]} invert={['turn','unit','infra','errors'].includes(key)}/><span>vs prior</span></span>
      <Spark values={spark} color={color}/>
    </button>
  })}</div>
}

function bounds(values:NumberList) {
  const nums=values.filter(v=>v!==null)
  const high=Math.max(0,...nums), low=Math.min(0,...nums)
  const raw=(high-low||4)/4, scale=10**Math.floor(Math.log10(raw))
  const step=([1,1.25,1.5,2,2.5,3,4,5,6,8,10].find(x=>x*scale>=raw)??10)*scale
  const lo=Math.floor(low/step)*step,hi=Math.max(lo+step*4,Math.ceil(high/step)*step)
  return {lo,hi,levels:Array.from({length:Math.round((hi-lo)/step)+1},(_,i)=>hi-i*step)}
}
function axis(k:Metric,v:number) {
  const base=Math.abs(v)>=1000?Number((v/1000).toFixed(2))+'K':Number(v.toFixed(3))
  if(['unit','infra'].includes(k))return '$'+base
  if(['rate','auto','uptime','cvr'].includes(k))return base+'%'
  return base+(k==='turn'?'h':'')
}

export function Trends({data,previous,metric,color,step,setStep,compare,describe}:{
  data:Entry[],previous:Entry[],metric:Metric,color:string,step:number,setStep:(n:number)=>void,compare:boolean,describe:()=>void
}) {
  const [hover,setHover]=useState<number|null>(null)
  const [hidden,setHidden]=useState(false)
  const curr=data.map(d=>d.values[metric]??null), old=previous.map(d=>d.values[metric]??null)
  const show=compare && !hidden
  const {lo,hi,levels}=bounds([...curr,...(show?old:[])])
  const last=data.length-1
  const idx=hover===null?null:Math.min(hover,last)
  const tick=Math.max(1,Math.round(last/6))
  const title=metrics[metric][0].replace('Total ','')
  const name=title.charAt(0).toUpperCase()+title.slice(1)
  const label=(row:Entry)=>dateLabel(row.day)+(row.end===row.day?'':' – '+dateLabel(row.end))
  const point=(n:number)=>last?100*n/last:50
  return <section className="surface graph">
    <div className="line spread"><h2>Performance trends</h2>
      <Select value={String(step)} label="Chart frequency" small options={data.length===7&&step===1?[['1','Daily']]:[['1','Daily'],['7','Weekly']]} change={v=>setStep(Number(v))}/>
    </div>
    <div className="line legend">
      <button className="line" onClick={describe} aria-label={name+" · View definition and data table"} title={metrics[metric][2]}><i style={{background:color}}/>{name}<Icon name="info" size={14}/></button>
      {compare && <button className={'line '+(hidden?'off':'')} aria-pressed={!hidden} onClick={()=>setHidden(!hidden)}><i className="dashed"/>Previous period</button>}
    </div>
    <div className="plot" tabIndex={0} role="slider" aria-label={name+' by period. Use left and right keys to inspect.'}
      aria-valuenow={idx??0} aria-valuemin={0} aria-valuemax={last} aria-valuetext={label(data[idx??0])+' '+display(metric,curr[idx??0],false)}
      onKeyDown={e=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){
        e.preventDefault()
        setHover(e.key==='Home'?0:e.key==='End'?last:Math.max(0,Math.min(last,(idx??0)+(e.key==='ArrowLeft'?-1:1))))
      }}} onFocus={()=>setHover(last)} onBlur={()=>setHover(null)}
      onPointerMove={e=>{const r=e.currentTarget.getBoundingClientRect();setHover(Math.round(last*Math.max(0,Math.min(1,(e.clientX-r.left)/r.width))))}}
      onPointerLeave={()=>setHover(null)}>
      {levels.map((v,i)=><div className="gridline" key={i} style={{top:(hi-v)*100/(hi-lo)+'%'}}><span>{axis(metric,v)}</span></div>)}
      {data.map((row,i)=>i===last || (i%tick===0 && last-i>=tick*.64)?<span key={i} className="tick" style={{left:point(i)+'%'}}>{dateLabel(row.day)}</span>:null)}
      {show && <Series values={old} lo={lo} hi={hi} color="#787990" ghost/>}
      <Series values={curr} lo={lo} hi={hi} color={color}/>
      {curr.every(v=>v===null) && <small className="nodata">No readings available</small>}
      {idx!==null && <div className="cursor" style={{left:point(idx)+'%'}}>
        {curr[idx]!==null && <i style={{top:(hi-curr[idx]!)*100/(hi-lo)+'%',background:color}}/>}
        <div className={'tooltip '+(point(idx)>52?'flip':'')}>
          <span>{label(data[idx])}</span><b>{display(metric,curr[idx],false)}</b>
          {show && <><span>{label(previous[idx])}</span><b>{display(metric,old[idx],false)}</b></>}
        </div>
      </div>}
    </div>
  </section>
}
export function Channels({rows,open}:{rows:Fact[],open:(name:string)=>void}) {
  const [focus,setFocus]=useState<number|null>(null)
  const total=measured(rows,'impressions')
  const counts=channels.map(c=>measured(rows.filter(r=>r.channel===c),'impressions'))
  const portions=counts.map(n=>percent(n,total)??0)
  const center=focus===null?total:counts[focus]
  return <section className="surface mix">
    <div className="line spread"><h2>Channel mix</h2><span className="muted">Impressions</span></div>
    <div className="ring">
      <svg width="100%" height="100%" viewBox="0 0 180 180" aria-hidden="true">
        <circle cx="90" cy="90" r="75" fill="none" stroke="#262731" strokeWidth="19"/>
        {portions.map((share,i)=>{
          const offset=portions.slice(0,i).reduce((a,b)=>a+b,0),gap=share===100?0:Math.min(.92,share*.25)
          return share>0 && <circle key={i} cx="90" cy="90" r="75" transform="rotate(-90 90 90)" pathLength="100" fill="none"
            stroke={colors[i]} strokeWidth={focus===i?23:19} strokeDasharray={(share-gap)+' '+(100-share+gap)}
            strokeDashoffset={-offset-gap/2} opacity={focus===null||focus===i?1:.46}
            onMouseEnter={()=>setFocus(i)} onMouseLeave={()=>setFocus(null)} onClick={()=>open(channels[i])}/>
        })}
        <circle cx="90" cy="90" r="60" fill="none" stroke="#636471" strokeWidth="4.5" opacity=".58" pathLength="120" strokeDasharray=".24 1.76"/>
      </svg>
      <div title={fmt(center)}><strong>{short(center)}</strong><span>{focus===null?'Total':channels[focus]}</span></div>
    </div>
    <div className="breakdown">{channels.map((c,i)=><button key={c} onClick={()=>open(c)} className="line" onMouseEnter={()=>setFocus(i)} onMouseLeave={()=>setFocus(null)}>
      <i style={{background:colors[i]}}/><Platform index={i}/>{c}<span>{short(counts[i])}</span><b>{pct(percent(counts[i],total))}</b>
    </button>)}</div>
  </section>
}
