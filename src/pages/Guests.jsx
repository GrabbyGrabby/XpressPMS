import { dbGet } from '../data/mock'

export default function Guests(){
  const db = dbGet()
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Guest Database</h1>
      <div className="card">This is a simple placeholder. In a full system, link reservations and folios here. Guests in current reservations: <b>{db.reservations.length}</b>.</div>
    </div>
  )
}
