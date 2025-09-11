import { useEffect, useState } from 'react'
import { dbGet, updateReservation } from '../data/mock'

export default function AssignModal(){
  const [open, setOpen] = useState(false)
  const [reservation, setReservation] = useState(null)
  const [selectedRoom, setSelectedRoom] = useState('')

  useEffect(()=>{
    const handler = (ev) => {
      setReservation(ev.detail)
      setOpen(true)
      setSelectedRoom(ev.detail.roomId || '')
    }
    window.addEventListener('assign:open', handler)
    return ()=> window.removeEventListener('assign:open', handler)
  },[])

  if(!open || !reservation) return null
  const db = dbGet()
  function save(){
    updateReservation(reservation.id, { roomId: selectedRoom })
    setOpen(false)
    setReservation(null)
    window.dispatchEvent(new Event('storage'))
  }

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
      <div className="bg-white rounded-2xl p-6 w-[520px] shadow-xl">
        <div className="flex items-center justify-between">
          <div>
            <div className="font-semibold">Assign Room</div>
            <div className="text-xs text-slate-500">{reservation.guest} ({reservation.id})</div>
          </div>
          <button className="text-slate-400" onClick={()=>setOpen(false)}>✕</button>
        </div>
        <div className="mt-4">
          <label className="text-sm">Room Type</label>
          <input className="mt-1 w-full rounded-xl border px-3 py-2" value={reservation.roomType || ''} disabled />
        </div>
        <div className="mt-3">
          <label className="text-sm">Select Room</label>
          <select className="mt-1 w-full rounded-xl border px-3 py-2" value={selectedRoom} onChange={(e)=>setSelectedRoom(e.target.value)}>
            <option value="">-Select-</option>
            {db.rooms.map(r => <option key={r.id} value={r.id}>{r.name} — {r.type}</option>)}
          </select>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <button className="px-3 py-2 rounded-xl border" onClick={()=>setOpen(false)}>Cancel</button>
          <button className="px-3 py-2 rounded-xl bg-indigo-600 text-white" onClick={save}>Assign</button>
        </div>
      </div>
    </div>
  )
}
