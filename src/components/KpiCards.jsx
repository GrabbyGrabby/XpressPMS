import { getKpis } from "../data/mock";

// Dual-color static pie chart
function DualPie({ values = [0, 0], size = 80, colors = ["#6366f1", "#facc15"] }) {
  const total = values.reduce((a, b) => a + b, 0);
  const r = size / 2 - 6;
  const c = 2 * Math.PI * r;

  const dash0 = (values[0] / total) * c || 0;
  const dash1 = (values[1] / total) * c || 0;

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
    </div>
  );
}

// Main KPI Cards
export default function KpiCards({ onCardClick }) {
  const k = getKpis();

  const cardClasses =
    "card flex items-center justify-start p-4 rounded-xl shadow hover:shadow-lg transition-shadow bg-white";

  return (
    <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
      {/* Arrivals / Pending vs Arrived */}
      <div className={cardClasses}>
        <div className="flex flex-col items-center mr-3">
          <div className="font-bold mb-1">Arrivals</div>
          <DualPie values={[k.arrivalsArrived, k.arrivalsPending]} colors={["#6366f1", "#facc15"]} />
        </div>
        <div className="flex flex-col">
          <div className="text-sm font-semibold">Arrived: {k.arrivalsArrived}</div>
          <div className="text-sm font-semibold">Pending: {k.arrivalsPending}</div>
        </div>
      </div>

      {/* Departures / Checked-out vs Pending */}
      <div className={cardClasses}>
        <div className="flex flex-col items-center mr-3">
          <div className="font-bold mb-1">Departures</div>
          <DualPie values={[k.departuresCheckedOut, k.departuresPending]} colors={["#6366f1", "#facc15"]} />
        </div>
        <div className="flex flex-col">
          <div className="text-sm font-semibold">Checked-out: {k.departuresCheckedOut}</div>
          <div className="text-sm font-semibold">Pending: {k.departuresPending}</div>
        </div>
      </div>

      {/* In-House */}
      <div className={cardClasses}>
        <div className="flex flex-col items-center mr-3">
          <div className="font-bold mb-1">In-House</div>
          <DualPie values={[k.inHouse, k.reserved]} colors={["#6366f1", "#facc15"]} />
        </div>
        <div className="flex flex-col">
          <div className="text-sm font-semibold">Current: {k.inHouse}</div>
          <div className="text-sm font-semibold">Reserved: {k.reserved}</div>
        </div>
      </div>

      {/* Reserved / Actions */}
      <div className="card p-4 rounded-xl shadow hover:shadow-lg transition-shadow bg-white flex flex-col justify-between">
        <div className="flex justify-between items-start">
          <div>
            <div className="text-xs text-slate-500">Reserved</div>
            <div className="text-2xl font-semibold">{k.reserved}</div>
            <div className="text-xs text-slate-400 mt-1">Total reservations</div>
          </div>
          <div
            className="text-sm text-indigo-600 cursor-pointer"
            onClick={() => onCardClick?.("/reservations")}
          >
            View
          </div>
        </div>
        <div className="mt-4 text-xs text-slate-500">Quick actions</div>
        <div className="mt-3 flex gap-2">
          <button
            onClick={() => onCardClick?.("/insert")}
            className="px-3 py-2 rounded-xl border border-gray-300 hover:bg-gray-50 transition"
          >
            Add
          </button>
          <button
            onClick={() => onCardClick?.("/reservations")}
            className="px-3 py-2 rounded-xl bg-indigo-600 text-white hover:bg-indigo-500 transition"
          >
            Reservations
          </button>
        </div>
      </div>
    </div>
  );
}
