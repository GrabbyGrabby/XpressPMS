import { useState, useEffect, useMemo, useRef } from "react";
import { useNavigate } from "react-router-dom";

/* ---------------- DualPie (animated, theme-aware ring) ---------------- */
function DualPie({
  values = [0, 0],
  size = 80,
  colors = ["#06b6d4", "#22d3ee"], // default cyan palette
  duration = 800,
  showTotal = false,
}) {
  const total = useMemo(() => values.reduce((a, b) => a + b, 0), [values]);
  const [progress, setProgress] = useState(0);
  const rafRef = useRef(null);
  const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);

  useEffect(() => {
    let start = performance.now();
    const tick = (now) => {
      const raw = Math.min(1, Math.max(0, (now - start) / duration));
      setProgress(easeOutCubic(raw));
      if (raw < 1) rafRef.current = requestAnimationFrame(tick);
    };
    cancelAnimationFrame(rafRef.current || 0);
    setProgress(0);
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current || 0);
  }, [values, duration]);

  const r = size / 2 - 6;
  const c = 2 * Math.PI * r;

  const v0 = (values[0] || 0) * progress;
  const v1 = (values[1] || 0) * progress;
  const partialTotal = v0 + v1 || 1;

  const dash0 = (v0 / partialTotal) * c;
  const dash1 = (v1 / partialTotal) * c;
  const rotate1 = -90 + (dash0 / c) * 360;

  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size}>
        <g transform={`translate(${size / 2},${size / 2})`}>
          {/* base track uses CSS var that swaps in dark mode */}
          <circle r={r} fill="none" stroke="var(--pie-bg-stroke)" strokeWidth="10" />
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
            transform={`rotate(${rotate1})`}
          />
        </g>
      </svg>

      {showTotal && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            {Math.round(total * progress)}
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------------- Mock Data ---------------- */
const kpis = {
  arrivalsArrived: 5,
  arrivalsPending: 3,
  departuresCheckedOut: 4,
  departuresPending: 2,
  inHouse: 10,
  reserved: 6,
};

const arrivalsList = [
  { id: 1, name: "Mr. Akash Sawant", room: "RSN240", type: "Double Deluxe", date: "04 Mar" },
  { id: 2, name: "Ms. Priya Rao", room: "RSN241", type: "Single Deluxe", date: "04 Mar" },
  { id: 3, name: "Mr. Rajesh Kumar", room: "RSN242", type: "Suite",        date: "04 Mar" },
];

const departuresList = [
  { id: 4, name: "Mr. Rohan Patil", room: "RSN220", type: "Suite",           date: "04 Mar" },
  { id: 5, name: "Ms. Sneha Kulkarni", room: "RSN221", type: "Double Deluxe", date: "04 Mar" },
];

/* ---------------- Tone helpers (with dark variants) ---------------- */
const toneStyles = {
  emerald: {
    bg: "from-emerald-50/70 dark:from-emerald-900/20",
    ring: "ring-emerald-100 dark:ring-emerald-800/60",
    hoverRing: "group-hover:ring-emerald-300/60 dark:group-hover:ring-emerald-500/40",
    text: "text-emerald-700 dark:text-emerald-300",
    chipBg: "bg-emerald-100 dark:bg-emerald-900/40",
    chipText: "text-emerald-800 dark:text-emerald-200",
    border: "border-emerald-200 dark:border-emerald-800/60",
    pie: ["#10b981", "#86efac"], // emerald 500 / 300
  },
  rose: {
    bg: "from-rose-50/70 dark:from-rose-900/20",
    ring: "ring-rose-100 dark:ring-rose-800/60",
    hoverRing: "group-hover:ring-rose-300/60 dark:group-hover:ring-rose-500/40",
    text: "text-rose-700 dark:text-rose-300",
    chipBg: "bg-rose-100 dark:bg-rose-900/40",
    chipText: "text-rose-800 dark:text-rose-200",
    border: "border-rose-200 dark:border-rose-800/60",
    pie: ["#f43f5e", "#ef9ba5"], // rose 500 / 200
  },
  cyan: {
    bg: "from-cyan-50/70 dark:from-cyan-900/20",
    ring: "ring-cyan-100 dark:ring-cyan-800/60",
    hoverRing: "group-hover:ring-cyan-300/60 dark:group-hover:ring-cyan-500/40",
    text: "text-cyan-700 dark:text-cyan-300",
    chipBg: "bg-cyan-100 dark:bg-cyan-900/40",
    chipText: "text-cyan-800 dark:text-cyan-200",
    border: "border-cyan-200 dark:border-cyan-800/60",
    pie: ["#06b6d4", "#67e8f9"], // cyan 600 / 300
  },
  amber: {
    bg: "from-amber-50/70 dark:from-amber-900/20",
    ring: "ring-amber-100 dark:ring-amber-800/60",
    hoverRing: "group-hover:ring-amber-300/60 dark:group-hover:ring-amber-500/40",
    text: "text-amber-700 dark:text-amber-300",
    chipBg: "bg-amber-100 dark:bg-amber-900/40",
    chipText: "text-amber-800 dark:text-amber-200",
    border: "border-amber-200 dark:border-amber-800/60",
    pie: ["#f59e0b", "#fde68a"], // amber 500 / 200
  },
};

const cardClass = (tone) =>
  `group relative p-4 rounded-2xl bg-gradient-to-br ${toneStyles[tone].bg} to-white dark:to-slate-900 ring-1 ${toneStyles[tone].ring} shadow-sm hover:shadow-lg transition-all`;
const hoverRingOverlay = (tone) =>
  `absolute inset-0 rounded-2xl pointer-events-none ring-1 ring-transparent ${toneStyles[tone].hoverRing}`;

/* ---------------- Page ---------------- */
export default function Dashboard() {
  const navigate = useNavigate();

  return (
    <div className="space-y-6 text-slate-900 dark:text-slate-100">
      {/* CSS var so the pies switch track color with the global .dark class */}
      <style>{`
        :root { --pie-bg-stroke: #e2f2f7; }
        .dark { --pie-bg-stroke: #334155; } /* slate-700 */
      `}</style>

      {/* Page title */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">Dashboard</h1>
          <div className="text-sm text-slate-500 dark:text-slate-400">Overview of today&apos;s performance</div>
        </div>
        <div className="flex items-center gap-2">
          <button
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
            onClick={() => navigate("/export")}
          >
            Export
          </button>
          <button
            className="px-3 py-2 rounded-xl bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white/90"
            onClick={() => navigate("/reservations")}
          >
            New Reservation
          </button>
        </div>
      </div>

      {/* KPI Cards (milky tones) */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {/* Arrivals → milky green */}
        <div className={cardClass("emerald")} role="button" onClick={() => navigate("/guests?tab=arrivals")}>
          <div className="flex items-center gap-4">
            <div className="flex flex-col items-center">
              <div className="font-bold text-slate-800 dark:text-slate-100 mb-1">Arrivals</div>
              <DualPie values={[kpis.arrivalsArrived, kpis.arrivalsPending]} colors={toneStyles.emerald.pie} showTotal />
            </div>
            <div className="flex flex-col">
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Arrived: <span className={toneStyles.emerald.text}>{kpis.arrivalsArrived}</span>
              </div>
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Pending: <span className={toneStyles.emerald.text}>{kpis.arrivalsPending}</span>
              </div>
            </div>
          </div>
          <div className={hoverRingOverlay("emerald")} />
        </div>

        {/* Departures → milky red */}
        <div className={cardClass("rose")} role="button" onClick={() => navigate("/guests?tab=departures")}>
          <div className="flex items-center gap-4">
            <div className="flex flex-col items-center">
              <div className="font-bold text-slate-800 dark:text-slate-100 mb-1">Departures</div>
              <DualPie values={[kpis.departuresCheckedOut, kpis.departuresPending]} colors={toneStyles.rose.pie} showTotal />
            </div>
            <div className="flex flex-col">
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Checked-out: <span className={toneStyles.rose.text}>{kpis.departuresCheckedOut}</span>
              </div>
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Pending: <span className={toneStyles.rose.text}>{kpis.departuresPending}</span>
              </div>
            </div>
          </div>
          <div className={hoverRingOverlay("rose")} />
        </div>

        {/* In-House → milky cyan */}
        <div className={cardClass("cyan")} role="button" onClick={() => navigate("/guests?tab=inhouse")}>
          <div className="flex items-center gap-4">
            <div className="flex flex-col items-center">
              <div className="font-bold text-slate-800 dark:text-slate-100 mb-1">In-House</div>
              <DualPie values={[kpis.inHouse, kpis.reserved]} colors={toneStyles.cyan.pie} showTotal />
            </div>
            <div className="flex flex-col">
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Current: <span className={toneStyles.cyan.text}>{kpis.inHouse}</span>
              </div>
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Reserved: <span className={toneStyles.cyan.text}>{kpis.reserved}</span>
              </div>
            </div>
          </div>
          <div className={hoverRingOverlay("cyan")} />
        </div>

        {/* Reserved → milky amber */}
        <div className={cardClass("amber") + " flex flex-col justify-between"}>
          <div className="flex justify-between items-start">
            <div>
              <div className={`text-xs ${toneStyles.amber.text.replace("text-", "text-")}/80`}>Reserved</div>
              <div className="text-2xl font-semibold text-slate-900 dark:text-slate-100">{kpis.reserved}</div>
              <div className="text-xs text-slate-400 dark:text-slate-500 mt-1">Total reservations</div>
            </div>
            <div
              className={`text-sm ${toneStyles.amber.text} cursor-pointer hover:underline`}
              onClick={() => navigate("/reservations")}
            >
              View
            </div>
          </div>
          <div className="mt-4 text-xs text-slate-500 dark:text-slate-400">Quick actions</div>
          <div className="mt-3 flex gap-2">
            <button
              onClick={() => navigate("/insert")}
              className={`px-3 py-2 rounded-xl border ${toneStyles.amber.border} text-slate-900 dark:text-slate-100 hover:bg-amber-50 dark:hover:bg-amber-900/20 transition`}
            >
              Add
            </button>
            <button
              onClick={() => navigate("/reservations")}
              className="px-3 py-2 rounded-xl bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white/90 transition"
            >
              Reservations
            </button>
          </div>
          <div className={hoverRingOverlay("amber")} />
        </div>
      </div>

      {/* Detailed Lists (match tones) */}
      <div className="grid md:grid-cols-2 gap-4">
        {/* Today's Arrivals → milky green */}
        <div className={`p-4 rounded-2xl bg-gradient-to-br ${toneStyles.emerald.bg} to-white dark:to-slate-900 ring-1 ${toneStyles.emerald.ring} shadow-sm`}>
          <div className="font-medium text-slate-900 dark:text-slate-100 mb-2">Today&apos;s Arrivals</div>
          <div className="text-sm text-slate-600 dark:text-slate-400">List of expected arrivals.</div>
          <div className="mt-3 space-y-2">
            {arrivalsList.map((guest) => (
              <div
                key={guest.id}
                className={`flex items-center justify-between py-2 border-b ${toneStyles.emerald.border} cursor-pointer hover:bg-emerald-50 dark:hover:bg-emerald-900/20 rounded-md px-2`}
                onClick={() => navigate(`/reservations/${guest.id}`)}
              >
                <div>
                  <div className="font-medium text-slate-900 dark:text-slate-100">{guest.name}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {guest.room} — {guest.type} — {guest.date}
                  </div>
                </div>
                <div className={`px-2 py-1 rounded-full text-xs ${toneStyles.emerald.chipBg} ${toneStyles.emerald.chipText}`}>
                  Due In
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Today's Departures → milky red */}
        <div className={`p-4 rounded-2xl bg-gradient-to-br ${toneStyles.rose.bg} to-white dark:to-slate-900 ring-1 ${toneStyles.rose.ring} shadow-sm`}>
          <div className="font-medium text-slate-900 dark:text-slate-100 mb-2">Today&apos;s Departures</div>
          <div className="text-sm text-slate-600 dark:text-slate-400">List of expected check-outs.</div>
          <div className="mt-3 space-y-2">
            {departuresList.map((guest) => (
              <div
                key={guest.id}
                className={`flex items-center justify-between py-2 border-b ${toneStyles.rose.border} cursor-pointer hover:bg-rose-50 dark:hover:bg-rose-900/20 rounded-md px-2`}
                onClick={() => navigate(`/reservations/${guest.id}`)}
              >
                <div>
                  <div className="font-medium text-slate-900 dark:text-slate-100">{guest.name}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {guest.room} — {guest.type} — {guest.date}
                  </div>
                </div>
                <div className={`px-2 py-1 rounded-full text-xs ${toneStyles.rose.chipBg} ${toneStyles.rose.chipText}`}>
                  Check-out
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}