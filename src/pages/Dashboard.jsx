import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'

// Animated Dual-Pie Component with center total
function DualPie({ values = [0, 0], size = 80, colors = ["#6366f1", "#facc15"], delay = 0, showTotal = false }) {
  const total = values.reduce((a, b) => a + b, 0)
  const [pct, setPct] = useState([0, 0])

  useEffect(() => {
    const startTime = performance.now()
    const animate = (time) => {
      const elapsed = time - startTime - delay
      const progress = Math.min(Math.max(elapsed / 800, 0), 1)
      setPct(values.map(v => Math.round(v * progress)))
      if (progress < 1) requestAnimationFrame(animate)
    }
    requestAnimationFrame(animate)
  }, [values, delay])

  const r = size / 2 - 6
  const c = 2 * Math.PI * r
  const dash0 = (pct[0] / total) * c || 0
  const dash1 = (pct[1] / total) * c || 0

  return (
    <div className="relative w-[80px] h-[80px]">
      <svg width={size} height={size}>
        <g transform={`translate(${size / 2},${size / 2})`}>
          <circle r={r} fill="none" stroke="#eef2ff" strokeWidth="10" />
          <circle
            r={r}
            fill="none"
            stroke={colors[0]}
            strokeWidth="10"
            strokeDasharray={`${dash0} ${c - dash0}`}
            strokeLinecap="round"
            transform="rotate(-90)"
          />
          <circle
            r={r}
            fill="none"
            stroke={colors[1]}
            strokeWidth="10"
            strokeDasharray={`${dash1} ${c - dash1}`}
            strokeLinecap="round"
            transform={`rotate(${-90 + (dash0 / c) * 360})`}
          />
        </g>
      </svg>
      {showTotal && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="text-lg font-semibold">{total}</div>
        </div>
      )}
    </div>
  )
}

// Mock KPI Data
const kpis = {
  arrivalsArrived: 5,
  arrivalsPending: 3,
  departuresCheckedOut: 4,
  departuresPending: 2,
  inHouse: 10,
  reserved: 6,
}

// Mock list data
const arrivalsList = [
  { id: 1, name: "Mr. Akash Sawant", room: "RSN240", type: "Double Deluxe", date: "04 Mar" },
  { id: 2, name: "Ms. Priya Rao", room: "RSN241", type: "Single Deluxe", date: "04 Mar" },
  { id: 3, name: "Mr. Rajesh Kumar", room: "RSN242", type: "Suite", date: "04 Mar" },
]

const departuresList = [
  { id: 4, name: "Mr. Rohan Patil", room: "RSN220", type: "Suite", date: "04 Mar" },
  { id: 5, name: "Ms. Sneha Kulkarni", room: "RSN221", type: "Double Deluxe", date: "04 Mar" },
]

export default function Dashboard() {
  const navigate = useNavigate()

  const cardClasses =
    "card flex items-center justify-start p-4 rounded-xl shadow hover:shadow-lg transition-shadow bg-white"

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Dashboard</h1>
          <div className="text-sm text-slate-500">Overview of today's performance</div>
        </div>
        <div className="flex items-center gap-2">
          <button 
            className="px-3 py-2 rounded-xl border"
            onClick={() => navigate('/export')}
          >
            Export
          </button>
          <button 
            className="px-3 py-2 rounded-xl bg-indigo-600 text-white"
            onClick={() => navigate('/reservations')}
          >
            New Reservation
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {/* Arrivals */}
        <div className={cardClasses}>
          <div className="flex flex-col items-center mr-3">
            <div className="font-bold mb-1">Arrivals</div>
            <DualPie 
              values={[kpis.arrivalsArrived, kpis.arrivalsPending]} 
              colors={["#6366f1", "#facc15"]} 
              delay={0} 
              showTotal={true} 
            />
          </div>
          <div className="flex flex-col">
            <div className="text-sm font-semibold cursor-pointer" onClick={() => navigate('/arrivals')}>
              Arrived: {kpis.arrivalsArrived}
            </div>
            <div className="text-sm font-semibold cursor-pointer" onClick={() => navigate('/arrivals')}>
              Pending: {kpis.arrivalsPending}
            </div>
          </div>
        </div>

        {/* Departures */}
        <div className={cardClasses}>
          <div className="flex flex-col items-center mr-3">
            <div className="font-bold mb-1">Departures</div>
            <DualPie 
              values={[kpis.departuresCheckedOut, kpis.departuresPending]} 
              colors={["#6366f1", "#facc15"]} 
              delay={200} 
              showTotal={true} 
            />
          </div>
          <div className="flex flex-col">
            <div className="text-sm font-semibold cursor-pointer" onClick={() => navigate('/departures')}>
              Checked-out: {kpis.departuresCheckedOut}
            </div>
            <div className="text-sm font-semibold cursor-pointer" onClick={() => navigate('/departures')}>
              Pending: {kpis.departuresPending}
            </div>
          </div>
        </div>

        {/* In-House */}
        <div className={cardClasses}>
          <div className="flex flex-col items-center mr-3">
            <div className="font-bold mb-1">In-House</div>
            <DualPie values={[kpis.inHouse, kpis.reserved]} colors={["#6366f1","#facc15"]} delay={400} />
          </div>
          <div className="flex flex-col">
            <div className="text-sm font-semibold cursor-pointer" onClick={() => navigate('/inhouse')}>
              Current: {kpis.inHouse}
            </div>
            <div className="text-sm font-semibold cursor-pointer" onClick={() => navigate('/reserved')}>
              Reserved: {kpis.reserved}
            </div>
          </div>
        </div>

        {/* Reserved / Quick Actions */}
        <div className="card p-4 rounded-xl shadow hover:shadow-lg transition-shadow bg-white flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <div>
              <div className="text-xs text-slate-500">Reserved</div>
              <div className="text-2xl font-semibold">{kpis.reserved}</div>
              <div className="text-xs text-slate-400 mt-1">Total reservations</div>
            </div>
            <div className="text-sm text-indigo-600 cursor-pointer" onClick={() => navigate('/reservations')}>
              View
            </div>
          </div>
          <div className="mt-4 text-xs text-slate-500">Quick actions</div>
          <div className="mt-3 flex gap-2">
            <button
              onClick={() => navigate('/insert')}
              className="px-3 py-2 rounded-xl border border-gray-300 hover:bg-gray-50 transition"
            >
              Add
            </button>
            <button
              onClick={() => navigate('/reservations')}
              className="px-3 py-2 rounded-xl bg-indigo-600 text-white hover:bg-indigo-500 transition"
            >
              Reservations
            </button>
          </div>
        </div>
      </div>

      {/* Detailed Lists */}
      <div className="grid md:grid-cols-2 gap-4">
        {/* Today's Arrivals */}
        <div className="card">
          <div className="font-medium mb-2">Today's Arrivals</div>
          <div className="text-sm text-slate-600">List of expected arrivals.</div>
          <div className="mt-3 space-y-2">
            {arrivalsList.map(guest => (
              <div
                key={guest.id}
                className="flex items-center justify-between py-2 border-b cursor-pointer hover:bg-gray-50 rounded-md px-2"
                onClick={() => navigate(`/reservations/${guest.id}`)}
              >
                <div>
                  <div className="font-medium">{guest.name}</div>
                  <div className="text-xs text-slate-500">{guest.room} — {guest.type} — {guest.date}</div>
                </div>
                <div className="badge">Due In</div>
              </div>
            ))}
          </div>
        </div>

        {/* Today's Departures */}
        <div className="card">
          <div className="font-medium mb-2">Today's Departures</div>
          <div className="text-sm text-slate-600">List of expected check-outs.</div>
          <div className="mt-3 space-y-2">
            {departuresList.map(guest => (
              <div
                key={guest.id}
                className="flex items-center justify-between py-2 border-b cursor-pointer hover:bg-gray-50 rounded-md px-2"
                onClick={() => navigate(`/reservations/${guest.id}`)}
              >
                <div>
                  <div className="font-medium">{guest.name}</div>
                  <div className="text-xs text-slate-500">{guest.room} — {guest.type} — {guest.date}</div>
                </div>
                <div className="badge">Check-out</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
