import { dbGet } from '../data/mock'
export default function Housekeeping(){
  const db = dbGet()
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Housekeeping</h1>
      <div className="card">
        <div className="grid md:grid-cols-3 gap-3">
          {db.rooms.map(r => (
            <div key={r.id} className="border rounded-xl p-3 flex items-center justify-between">
              <div>
                <div className="font-medium">{r.name}</div>
                <div className="text-xs text-slate-500">{r.type}</div>
              </div>
              <div className="text-xs badge">{r.status}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
