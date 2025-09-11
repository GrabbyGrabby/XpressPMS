import { useEffect, useState } from 'react'
import { dbGet } from '../data/mock'
export default function GuestProfile(){
  const [open, setOpen] = useState(false)
  const [guestId, setGuestId] = useState(null)
  useEffect(()=>{
    const h = e => { setGuestId(e.detail); setOpen(true) }
    window.addEventListener('guest:open', h)
    return ()=> window.removeEventListener('guest:open', h)
  },[])
  if(!open || !guestId) return null
  const db = dbGet()
  const g = db.guests.find(x=>x.id===guestId) || {}
  const history = db.reservations.filter(r=>r.guestId===guestId)
  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
      <div className="bg-white rounded-2xl p-6 w-[520px] shadow-xl">
        <div className="flex items-center justify-between">
          <div>
            <div className="font-semibold">{g.name}</div>
            <div className="text-xs text-slate-500">{g.phone}</div>
          </div>
          <button onClick={()=>setOpen(false)}>✕</button>
        </div>
        <div className="mt-4">
          <div className="text-sm font-medium">Tags</div>
          <div className="mt-2 flex gap-2">{(g.tags||[]).map(t => <div key={t} className="badge">{t}</div>)}</div>
        </div>
        <div className="mt-4">
          <div className="text-sm font-medium">Reservation History</div>
          <div className="mt-2 space-y-2 max-h-48 overflow-auto">
            {history.map(h => (
              <div key={h.id} className="text-xs border rounded p-2">
                <div><b>{h.id}</b> — {h.checkIn} → {h.checkOut}</div>
                <div className="text-slate-500">{h.roomId} • {h.source}</div>
              </div>
            ))}
            {history.length===0 && <div className="text-xs text-slate-400">No history</div>}
          </div>
        </div>
      </div>
    </div>
  )
}
