import {channels, shift, type Snapshot} from './model.ts'

// All account, campaign and queue names are fictional. Use a repeatable seed for QA.
export function sample():Snapshot {
  let seed=71
  const random=()=>{seed=seed*16807%2147483647;return seed/2147483647}
  const asOf=shift(new Date().toISOString().slice(0,10),-1)
  const names=[
    ['Forma Studio','Design','Studio sessions','Form in motion'],
    ['Orbit Coffee','Food & beverage','Morning ritual','Seasonal menu'],
    ['Layers','Technology','Build in public','Product tours'],
    ['Acme Outdoor','Retail','Trail diaries','Winter collection'],
    ['Vertex Health','Wellness','Training days','Member stories'],
    ['Noma Living','Interiors','Open spaces','Design notes'],
    ['Founder','Personal brand','Founder journal','Behind BAIOM']
  ]
  const clients=names.map(([name,sector],i)=>({id:'acct'+i,name,sector,personal:i===6,baseline:Math.round(460-i*57),target:Math.round(600-i*65),sync:shift(asOf,i===3?-2:0)}))
  const campaigns=clients.flatMap(({id},i)=>names[i].slice(2).map((name,j)=>({id:'camp'+i+j,client:id,name})))
  const s:Snapshot={version:1,from:shift(asOf,-179),asOf,clients,campaigns,performance:[],production:[],services:[],tasks:[],experiments:[],
    policy:{ownerCap:10,clearanceGoal:98,timeBudget:30,spent:12,reserved:8,overheadCents:5200,attributionDays:7,missing:[]}}
  const curve=[22,26,24,30,33,28,32,41,38,36,43,49,45,37,39,44,48,46,54,61,52,49,52,58,56,51,55,64,60,68]
  const last=[20,24,29,25,28,32,30,34,29,27,35,30,34,36,39,34,32,40,45,40,37,43,40,47,42,39,48,45,43,49]
  for(let i=0;i<180;i++) {
    const day=shift(s.from,i), j=i%30
    const wave=i>=150?curve[j]:i>=120?last[j]:19+i*.13+6*Math.sin(i*.31)+6*random()
    clients.forEach(({id},k)=>{
      const strength=[.245,.209,.176,.15,.13,.09,.12][k]
      const volume=wave*980*strength*(.81+random()*.39)*(i>=150 && k===3?.67:1)
      for(let c=0;c<2;c++) {
        const chan=(2*c+k)%4
        for(let a=0;a<2;a++) {
          const idx=(chan+a)%4, channel=channels[idx]
          const impressions=Math.round(volume*[.427,.286,.183,.104][idx]*(.65+random()*.7))
          const engagements=Math.round(impressions*(.024+random()*.037+(i>=150?.005:0)))
          const clicks=Math.round(impressions*(.011+random()*.014))
          const conversions=Math.round(clicks*(.041+random()*.125+(i>=150?.008:0)))
          const spendCents=Math.round(impressions*(.34+random()*.6))
          const posts=random()<(i>=150?.38:.335)?1:0
          s.performance.push({day,campaign:'camp'+k+c,channel,impressions,posts,engagements,clicks,conversions,paid:(i+a+k)%3===0,unmatched:i%5===0?1:0,
            spendCents:(i+a+k)%3===0?spendCents:0,valueCents:conversions*(1600+300*k),netFollowers:Math.floor(engagements*random()*.16)-1})
          if(posts)for(const age of [1,7,28]){
            if(i+age>=180)continue
            const views=Math.round(impressions*(age===1?.54:age===7?.88:1))
            s.experiments.push({id:'p'+i+'_'+k+c+a,day,campaign:'camp'+k+c,channel,paid:(i+a+k)%3===0,age,
              format:a?'Short video':'Carousel',hook:['Question','Reveal','Before and after'][i%3],
              offer:c?'Trial':'Newsletter',seconds:a?15:0,url:null,reach:Math.round(views*.81),views,
              retained:a?Math.round(views*(.19+.02*(i%3))):null,watchSeconds:a?views*6:null,
              saves:Math.round(views*.012),shares:Math.round(views*.007),profileVisits:Math.round(views*.005)})
          }
        }
      }
      const delivered=1+Math.floor(random()*4)
      const human=random()<.12?1:0,held=(i+k)%41===0?1:0
      const enrolled=delivered+held, cleared=delivered-human
      s.production.push({day,client:id,delivered,human,held,enrolled,cleared,
        promised:enrolled,due:enrolled,approved:delivered,handsOff:cleared,revisions:i%4===0?1:0,
        touches:human*(i%2+1),firstPass:Math.max(0,cleared-(i%4===0?1:0)),
        hours:Math.round((random()*16+3)*delivered),costCents:Math.round((260+random()*500)*delivered)})
    })
    ;['Meta Graph','TikTok','YouTube','Facebook','Model gateway','Render workers','Supabase','EventBridge'].forEach((name,n)=>{
      const requests=Math.round(1200+random()*4200)
      const busy=n===5 && i>175
      s.services.push({day,name,requests,errors:Math.floor(random()*6)+(busy?12:0),
        costCents:Math.round((n===4?1100:90)+random()*140),queue:busy?44:Math.floor(random()*21),
        capacity:50,oldestMinutes:busy?36:n,quota:n<4?82-n*6:null,
        slackMinutes:busy?12:null,syncMinutes:n*7,latencyMs:Math.round((busy?500:60)+random()*120)})
    })
  }
  s.tasks=[
    {kind:'action',id:'a1',client:'acct1',title:'Reconnect Instagram',detail:'The account token expires today. Renew it before the next publishing window, then confirm the next metrics sync.',due:asOf,severity:'High'},
    {kind:'action',id:'a2',client:'acct3',title:'Investigate reach decline',detail:'Review impressions by campaign and channel for Trail diaries. Compare distribution with the previous period before changing the schedule.',due:shift(asOf,1),severity:'Medium'},
    {kind:'action',id:'a3',client:null,title:'Check render capacity',detail:'Inspect the oldest render jobs and pending retries before scheduling another batch. Check the queue diagnostics in System health.',due:shift(asOf,2),severity:'Low'},
    {kind:'approval',id:'r1',client:'acct0',title:'Studio sessions · Reel',detail:'Music rights need confirmation before publishing the 15-second studio tour. Request a licensed track if the release is missing.',due:asOf,severity:'High'},
    {kind:'approval',id:'r2',client:'acct2',title:'Product launch carousel',detail:'Confirm the revised opening line and launch timing against the signed brief. The final frame names the new product tier.',due:shift(asOf,1),severity:'Medium'},
    {kind:'approval',id:'r3',client:'acct4',title:'Training days · Caption',detail:'The caption includes a health claim. Verify the supporting evidence or request a revision.',due:shift(asOf,1),severity:'High'},
    {kind:'approval',id:'r4',client:'acct5',title:'December story sequence',detail:'Check whether the client has cleared the featured room photography for paid promotion.',due:shift(asOf,3),severity:'Medium'}
  ]
  return s
}
