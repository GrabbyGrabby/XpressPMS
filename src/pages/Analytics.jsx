import { useEffect, useState } from 'react'
import { getKpis } from '../data/mock'

function AnimatedNumber({value}){
  const [v, setV] = useState(0)
  useEffect(()=>{
    let start = 0
    const dur = 700
    const step = 16
    const it = setInterval(()=>{
      start += (value - start) * 0.2
      setV(Math.round(start))
      if(Math.abs(value - start) < 0.5) { setV(value); clearInterval(it) }
    }, step)
    return ()=>clearInterval(it)
  },[value])
  return <div className="text-3xl font-semibold">{v}</div>
}

export default function Analytics(){
  const k = getKpis()
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Analytics</h1>
        <div className="text-sm text-slate-500">Mock analytics (client-only)</div>
      </div>

      <div className="grid md:grid-cols-3 gap-4">
        <div className="card">
          <div className="text-xs text-slate-500">Arrivals </div>
          <AnimatedNumber value={k.arrivals} />
        </div>
        <div className="card">
          <div className="text-xs text-slate-500">Departures </div>
          <AnimatedNumber value={k.departures} />
        </div>
        <div className="card">
          <div className="text-xs text-slate-500">In-house</div>
          <AnimatedNumber value={k.inHouse} />
        </div>
      </div>

      <div className="card">
        <div className="font-medium mb-2">Occupancy Trend (7 days)</div>
        <svg viewBox="0 0 600 120" className="w-full h-36">
          <polyline fill="none" stroke="#6366f1" strokeWidth="3" points="0,80 80,60 160,50 240,70 320,40 400,30 480,60 560,50"></polyline>
        </svg>
      </div>
    </div>
  )
}
