// src/pages/Reservations.jsx
import { dbGet, updateReservation } from "../data/mock";
import { useNavigate } from "react-router-dom";
import { generateInvoicePDF } from "../components/InvoiceTemplate";
import { dbGet as dbLocal } from "../data/mock";
import { useMemo, useState } from "react";

export default function Reservations() {
  const db = dbGet();
  const navigate = useNavigate();

  const [editReservation, setEditReservation] = useState(null);
  const [form, setForm] = useState({});
  const [confirmDelete, setConfirmDelete] = useState(null);

  function openGuest(id) {
    window.dispatchEvent(new CustomEvent("guest:open", { detail: id }));
  }

  function printInvoice(r) {
    const db = dbLocal();
    const folio = r.folio ? r.folio : [];
    const payments = r.payments ? r.payments : [];
    const hotel = {
      name: "Grand NovaStay",
      address: "123 Luxury Lane, Metropolis",
      phone: "+91-9876543210",
      terms: "All invoices are subject to hotel T&C.",
    };
    const doc = generateInvoicePDF({ reservation: r, folio, payments, hotel });
    const blob = doc.output("bloburl");
    window.open(blob, "_blank");
    doc.save(`${r.id}-invoice.pdf`);
  }

  function openEdit(res) {
    setEditReservation(res);
    setForm({
      guest: res.guest || "",
      roomId: res.roomId || "",
      checkIn: res.checkIn || "",
      checkOut: res.checkOut || "",
      source: res.source || "",
    });
  }

  function saveEdit() {
    if (!editReservation) return;
    updateReservation(editReservation.id, form);
    setEditReservation(null);
    window.dispatchEvent(new Event("storage"));
  }

  function confirmDeleteAction() {
    if (!confirmDelete) return;
    updateReservation(confirmDelete.id, { status: "cancelled" });
    setConfirmDelete(null);
    window.dispatchEvent(new Event("storage"));
  }

  const reservationsSorted = useMemo(
    () => [...db.reservations].sort((a, b) => new Date(a.checkIn) - new Date(b.checkIn)),
    [db.reservations]
  );

  const cardClass =
    "rounded-xl shadow-sm border bg-white text-slate-800 border-slate-200 " +
    "dark:bg-slate-900 dark:text-slate-100 dark:border-slate-700";

  const inputClass = [
    "w-full rounded-lg border px-3 py-2 text-sm shadow-sm",
    "bg-white text-slate-900 border-slate-300 placeholder-slate-400 hover:border-slate-400",
    "focus:outline-none focus:ring-2 focus:ring-indigo-500",
    "dark:bg-slate-800 dark:text-slate-100 dark:border-slate-600 dark:hover:border-slate-500 dark:placeholder-slate-400",
  ].join(" ");

  const pill = (txt, tone = "slate") => {
    const tones = {
      slate:
        "bg-slate-100 text-slate-700 dark:bg-slate-700/60 dark:text-slate-100 border border-slate-200 dark:border-slate-600",
      green:
        "bg-emerald-100 text-emerald-700 dark:bg-emerald-600/20 dark:text-emerald-200 border border-emerald-200/60 dark:border-emerald-700/60",
      red:
        "bg-rose-100 text-rose-700 dark:bg-rose-600/20 dark:text-rose-200 border border-rose-200/60 dark:border-rose-700/60",
      blue:
        "bg-blue-100 text-blue-700 dark:bg-blue-600/20 dark:text-blue-200 border border-blue-200/60 dark:border-blue-700/60",
    };
    return (
      <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs ${tones[tone]}`}>
        {txt}
      </span>
    );
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">Reservations</h1>
        <button
          onClick={() => navigate("/insert")}
          className="px-4 py-2 rounded-xl bg-indigo-600 text-white font-medium shadow-sm hover:bg-indigo-700"
        >
          Add Reservation
        </button>
      </div>

      {/* Table Card */}
      <div className={`${cardClass} overflow-auto`}>
        <table className="min-w-[760px] w-full text-sm">
          <thead className="text-left text-xs uppercase">
            <tr className="text-slate-500 dark:text-slate-400">
              <th className="p-3 font-medium">Guest</th>
              <th className="p-3 font-medium">Room</th>
              <th className="p-3 font-medium">Check-in</th>
              <th className="p-3 font-medium">Check-out</th>
              <th className="p-3 font-medium">Source</th>
              <th className="p-3 font-medium">Status</th>
              <th className="p-3 font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {reservationsSorted.map((r) => (
              <tr
                key={r.id}
                className={`border-t border-slate-200 dark:border-slate-700 ${
                  r.status === "cancelled" ? "opacity-70" : ""
                } hover:bg-slate-50 dark:hover:bg-slate-800/60`}
              >
                <td className="p-3">
                  <button
                    className="text-indigo-600 hover:underline dark:text-indigo-400"
                    onClick={() => openGuest(r.guestId)}
                  >
                    {r.guest}
                  </button>
                </td>
                <td className="p-3">{r.roomId}</td>
                <td className="p-3">{r.checkIn}</td>
                <td className="p-3">{r.checkOut}</td>
                <td className="p-3">{r.source || "-"}</td>
                <td className="p-3">
                  {r.status === "cancelled"
                    ? pill("Cancelled", "red")
                    : r.status
                    ? pill(r.status, "green")
                    : pill("Active", "slate")}
                </td>
                <td className="p-3">
                  <div className="flex flex-wrap gap-2">
                    <button
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 text-xs hover:bg-slate-50 dark:hover:bg-slate-800"
                      onClick={() => printInvoice(r)}
                    >
                      Invoice
                    </button>
                    <button
                      className="px-2.5 py-1.5 rounded-lg text-xs bg-blue-600 text-white hover:bg-blue-700"
                      onClick={() => openEdit(r)}
                    >
                      Edit
                    </button>
                    <button
                      className="px-2.5 py-1.5 rounded-lg text-xs bg-rose-600 text-white hover:bg-rose-700"
                      onClick={() => setConfirmDelete(r)}
                    >
                      Delete
                    </button>
                  </div>
                </td>
              </tr>
            ))}

            {reservationsSorted.length === 0 && (
              <tr>
                <td colSpan={7} className="p-6 text-center text-slate-500 dark:text-slate-400">
                  No reservations yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Edit Modal */}
      {editReservation && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-[1px] flex items-center justify-center z-50">
          <div
            className={`${cardClass} w-[92%] max-w-md p-6 relative animate-scaleIn`}
            role="dialog"
            aria-modal="true"
          >
            <button
              className="absolute top-3 right-3 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
              onClick={() => setEditReservation(null)}
              aria-label="Close"
            >
              ✕
            </button>

            <h2 className="text-lg font-semibold mb-4">Edit Reservation</h2>

            <div className="space-y-4">
              <div>
                <label className="text-sm text-slate-700 dark:text-slate-300">Guest Name</label>
                <input
                  type="text"
                  value={form.guest}
                  onChange={(e) => setForm({ ...form, guest: e.target.value })}
                  className={inputClass}
                  placeholder="Guest Name"
                  required
                />
              </div>

              <div>
                <label className="text-sm text-slate-700 dark:text-slate-300">Room ID</label>
                <input
                  type="text"
                  value={form.roomId}
                  onChange={(e) => setForm({ ...form, roomId: e.target.value })}
                  className={inputClass}
                  placeholder="e.g. 101"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-sm text-slate-700 dark:text-slate-300">Check-in</label>
                  <input
                    type="date"
                    value={form.checkIn}
                    onChange={(e) => setForm({ ...form, checkIn: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="text-sm text-slate-700 dark:text-slate-300">Check-out</label>
                  <input
                    type="date"
                    value={form.checkOut}
                    onChange={(e) => setForm({ ...form, checkOut: e.target.value })}
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <label className="text-sm text-slate-700 dark:text-slate-300">Booking Source</label>
                <input
                  type="text"
                  value={form.source}
                  onChange={(e) => setForm({ ...form, source: e.target.value })}
                  className={inputClass}
                  placeholder="Direct / OTA / Agent"
                />
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <button
                onClick={() => setEditReservation(null)}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 text-sm hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                onClick={saveEdit}
                className="px-3 py-2 rounded-lg bg-indigo-600 text-white text-sm hover:bg-indigo-700"
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {confirmDelete && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-[1px] flex items-center justify-center z-50">
          <div className={`${cardClass} w-[92%] max-w-md p-6 text-center animate-scaleIn`}>
            <h2 className="text-lg font-bold mb-3 text-rose-600 dark:text-rose-400">
              Delete Reservation
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 mb-6">
              Are you sure you want to delete the reservation for{" "}
              <span className="font-semibold">{confirmDelete.guest}</span>? This will mark it as{" "}
              <span className="font-semibold">Cancelled</span>.
            </p>
            <div className="flex justify-center gap-3">
              <button
                onClick={() => setConfirmDelete(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-600 text-sm hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                onClick={confirmDeleteAction}
                className="px-4 py-2 rounded-lg bg-rose-600 text-white text-sm hover:bg-rose-700"
              >
                Yes, Cancel Reservation
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick modal animations */}
      <style>{`
        @keyframes scaleIn { 0%{opacity:0; transform:translateY(6px) scale(.98)} 100%{opacity:1; transform:translateY(0) scale(1)} }
        .animate-scaleIn{ animation: scaleIn .18s cubic-bezier(.2,.9,.2,1) forwards; }
      `}</style>
    </div>
  );
}