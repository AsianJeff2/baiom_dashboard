import {validate,type Campaign,type Client,type Snapshot} from './model.ts'

// Binding proposed for the v3 read routes. All workspace checks are server-side.
// No tokens or untrusted absolute URLs are accepted by this client.
type RecordSet<T> = {
  items:T[], next_cursor:string|null, as_of:string, definition_version:string,
  coverage:{from:string,missing:string[]}
}
type Portfolio={account:Client,campaigns:Campaign[]}
type Reader=(path:string)=>Promise<string>

export async function collect(read:Reader) {
  const missing=new Set<string>()
  let stamp='', start='', used=0
  async function pages<T>(path:string) {
    const cursors=new Set<string>()
    const result:T[]=[]
    let cursor:string|null=null
    do {
      const params=new URLSearchParams({scope:'authorized',days:'180',limit:'500'})
      if(cursor!==null)params.set('cursor',cursor)
      if(stamp)params.set('as_of',stamp)
      const raw=await read(path+'?'+params)
      used+=new TextEncoder().encode(raw).length
      if(used>25_000_000)throw Error('Snapshot exceeds 25 MB')
      const page:RecordSet<T>=JSON.parse(raw)
      if(!Array.isArray(page.items)||page.items.length>500||page.definition_version!=='baiom.dashboard.v1'||
        !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(page.as_of)||!Number.isFinite(Date.parse(page.as_of))||
        !Array.isArray(page.coverage?.missing)||!page.coverage.from)throw Error('Invalid collection envelope')
      if(!stamp){stamp=page.as_of;start=page.coverage.from}
      if(page.as_of!==stamp||page.coverage.from!==start)throw Error('Inconsistent snapshot window')
      for(const label of page.coverage.missing)missing.add(label)
      result.push(...page.items)
      cursor=page.next_cursor
      if(cursor!==null){
        if(typeof cursor!=='string'||!cursor||cursor.length>1024||cursors.has(cursor)||cursors.size>=499)
          throw Error('Invalid pagination cursor')
        cursors.add(cursor)
      }
    }while(cursor!==null)
    return result
  }
  const portfolio=await pages<Portfolio>('/v1/portfolio')
  const clients=portfolio.map(x=>x.account), campaigns=portfolio.flatMap(x=>x.campaigns)
  // Pin the portfolio timestamp before any independent reads. Page cursors
  // stay sequential per collection. Never fan out to every client at once.
  const jobs=portfolio.map(({account,campaigns:local})=>{
    if(!/^[A-Za-z0-9_-]{1,80}$/.test(account.id)||local.some(c=>c.client!==account.id))
      throw Error('Invalid workspace binding')
    const allowed=new Set(local.map(c=>c.id))
    return async()=>{
      const rows=await pages<Snapshot['performance'][number]>('/v1/workspaces/'+account.id+'/posts')
      if(rows.some(row=>!allowed.has(row.campaign)))throw Error('Foreign campaign on workspace route')
      return rows
    }
  })
  async function readWorkspaces(){
    const rows:Snapshot['performance'][]=[]
    let next=0, failed=false
    async function runner(){
      while(next<jobs.length && !failed){
        const i=next++
        try{rows[i]=await jobs[i]()}catch(error){failed=true;throw error}
      }
    }
    await Promise.all(Array.from({length:Math.min(4,jobs.length)},runner))
    return rows.flat()
  }
  const [tasks,experiments,operations,services,performance]=await Promise.all([
    pages<Snapshot['tasks'][number]>('/v1/today'),
    pages<Snapshot['experiments'][number]>('/v1/experiments'),
    pages<{policy:Snapshot['policy']}|{job:Snapshot['production'][number]}>('/v1/operations'),
    pages<Snapshot['services'][number]>('/v1/health'),
    readWorkspaces()
  ])
  const policies=operations.flatMap(r=>'policy' in r?[r.policy]:[])
  const production=operations.flatMap(r=>'job' in r?[r.job]:[])
  if(policies.length!==1 || production.length+1!==operations.length)throw Error('Invalid operations collection')
  const policy=policies[0]
  policy.missing=[...new Set([...policy.missing,...missing])]
  return validate({version:1,from:start,asOf:stamp.slice(0,10),clients,campaigns,performance,
    tasks,experiments,production,services,policy})
}
