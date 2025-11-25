// src/pages/GuestsPage.jsx
import { useEffect, useMemo, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { dbGet } from "../data/mock";
import { parseISO, isToday, isAfter, isBefore } from "date-fns";

export default function GuestsPage() {
  const navigate = useNavigate();
  const location = useLocation();

  const [reservations, setReservations] = useState([]);
  const [search, setSearch] = useState("");
  const [activeTab, setActiveTab] = useState("arrivals"); // arrivals | departures | inhouse

  /* ----------------------------- Load & live refresh ----------------------------- */
  const load = () => {
    const db = dbGet();
    setReservations(db.reservations || []);
  };

  useEffect(() => {
    load();
    const onStorage = () => load();
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  /* ------------------------------ Sync tab with URL ------------------------------ */
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const tab = params.get("tab");
    if (tab && ["arrivals", "departures", "inhouse"].includes(tab)) {
      setActiveTab(tab);
    }
  }, [location.search]);

  /* --------------------------- Derived / filter logic ---------------------------- */
  const today = new Date();

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();

    return (reservations || [])
      .filter((r) => {
        // Normalize dates
        const ci = r.checkIn ? parseISO(r.checkIn) : null;
        const co = r.checkOut ? parseISO(r.checkOut) : null;

        if (activeTab === "arrivals") {
          return ci && isToday(ci);
        }
        if (activeTab === "departures") {
          return co && isToday(co);
        }
        if (activeTab === "inhouse") {
          // “In-house” as: today is within [checkIn, checkOut) OR explicit status checked-in
          const duringStay =
            ci && co && (isAfter(today, ci) || isToday(ci)) && isBefore(today, co);
          return r.status === "checked-in" || duringStay;
        }
        return true;
      })
      .filter((r) => {
        if (!q) return true;
        const guest = (r.guest || "").toLowerCase();
        const room = String(r.roomId ?? "").toLowerCase();
        return guest.includes(q) || room.includes(q);
      });
  }, [reservations, search, activeTab]);

  const counts = useMemo(() => {
    const ciToday = reservations.filter((r) => r.checkIn && isToday(parseISO(r.checkIn))).length;
    const coToday = reservations.filter((r) => r.checkOut && isToday(parseISO(r.checkOut))).length;
    const inHouse = reservations.filter((r) => {
      const ci = r.checkIn ? parseISO(r.checkIn) : null;
      const co = r.checkOut ? parseISO(r.checkOut) : null;
      const duringStay =
        ci && co && (isAfter(today, ci) || isToday(ci)) && isBefore(today, co);
      return r.status === "checked-in" || duringStay;
    }).length;
    return { arrivals: ciToday, departures: coToday, inhouse: inHouse };
  }, [reservations]);

  /* --------------------------------- Styling --------------------------------- */
  const card =
    "rounded-xl shadow-sm border bg-white text-slate-800 border-slate-200 " +
    "dark:bg-slate-900 dark:text-slate-100 dark:border-slate-700";

  const inputClass = [
    "w-full md:w-1/3 px-3 py-2 rounded-lg border text-sm shadow-sm",
    "bg-white text-slate-900 border-slate-300 placeholder-slate-400 hover:border-slate-400",
    "focus:outline-none focus:ring-2 focus:ring-indigo-500",
    "dark:bg-slate-800 dark:text-slate-100 dark:border-slate-600 dark:hover:border-slate-500 dark:placeholder-slate-400",
  ].join(" ");

  const tabBtn = (tabKey, label) => {
    const active = activeTab === tabKey;
    return (
      <button
        key={tabKey}
        onClick={() => setActiveTab(tabKey)}
        className={
          "px-4 py-2 rounded-lg font-medium transition " +
          (active
            ? "bg-indigo-600 text-white shadow-sm"
            : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700")
        }
      >
        {label}
        <span
          className={
            "ml-2 inline-flex items-center justify-center text-xs rounded-full px-2 py-0.5 " +
            (active
              ? "bg-white/20 text-white"
              : "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200")
          }
        >
          {counts[tabKey]}
        </span>
      </button>
    );
  };

  const statusPill = (status) => {
    if (!status) return null;
    const s = status.toLowerCase();
    const base = "inline-flex items-center px-2 py-0.5 rounded-full text-xs border";
    if (s === "checked-in")
      return (
        <span className={`${base} bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-600/20 dark:text-emerald-200 dark:border-emerald-700/60`}>
          Checked-in
        </span>
      );
    if (s === "confirmed" || s === "reserved")
      return (
        <span className={`${base} bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-600/20 dark:text-blue-200 dark:border-blue-700/60`}>
          {status}
        </span>
      );
    if (s === "cancelled")
      return (
        <span className={`${base} bg-rose-100 text-rose-700 border-rose-200 dark:bg-rose-600/20 dark:text-rose-200 dark:border-rose-700/60`}>
          Cancelled
        </span>
      );
    return (
      <span className={`${base} bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-700/40 dark:text-slate-200 dark:border-slate-600`}>
        {status}
      </span>
    );
  };

  /* ---------------------------------- UI ---------------------------------- */
  return (
    <div className="p-6 space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
          Guest Database
        </h1>
        <button
          onClick={() => navigate("/")}
          className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 shadow-sm
                     dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
        >
          ← Dashboard
        </button>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 mt-2">
        {tabBtn("arrivals", "Arrivals")}
        {tabBtn("departures", "Departures")}
        {tabBtn("inhouse", "In-House")}
      </div>

      {/* Search */}
      <div className="mt-2">
        <input
          type="text"
          placeholder="Search by guest or room…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className={inputClass}
        />
      </div>

      {/* Guest Cards */}
      <div className="mt-2 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {filtered.length === 0 ? (
          <p className="text-slate-500 dark:text-slate-400 mt-4">No guests found.</p>
        ) : (
          filtered.map((g) => (
            <div
              key={g.id}
              className={`${card} p-4 cursor-pointer hover:shadow-md transition`}
              onClick={() => navigate(`/reservations/${g.id}`)}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-semibold text-lg leading-tight">
                    {g.guest || "Unknown Guest"}
                  </div>
                  <div className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                    Room: {g.roomId || "N/A"}
                  </div>
                </div>
                {statusPill(g.status)}
              </div>

              <div className="text-sm text-slate-600 dark:text-slate-300 mt-3 space-y-1">
                <div>
                  <span className="text-slate-500 dark:text-slate-400">Check-in:</span>{" "}
                  {g.checkIn ? new Date(g.checkIn).toLocaleDateString() : "N/A"}
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400">Check-out:</span>{" "}
                  {g.checkOut ? new Date(g.checkOut).toLocaleDateString() : "N/A"}
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}