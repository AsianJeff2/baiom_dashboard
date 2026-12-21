import {createRoot} from 'react-dom/client'
import {useState} from 'react'
import {App,type Source} from './App'
import {sample} from './demo.ts'
import {validate} from './model.ts'

function Dashboard(){
  const [view,setView]=useState(()=>({snapshot:validate(sample()),source:'Demo data' as Source,revision:0}))
  return <App key={view.revision} snapshot={view.snapshot} source={view.source} replace={(snapshot,source)=>
    setView({snapshot:snapshot??validate(sample()),source,revision:view.revision+1})}/>
}
createRoot(document.getElementById('root')!).render(<Dashboard/>)
