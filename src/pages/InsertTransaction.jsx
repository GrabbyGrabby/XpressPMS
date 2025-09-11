import { useState } from "react";
import { addReservation, dbGet } from "../data/mock";
import { formatISO } from "date-fns";

export default function InsertTransaction() {
  const { rooms } = dbGet();
  const roomTypes = [...new Set(rooms.map((r) => r.type))];

  const [form, setForm] = useState({
    id: "RSN" + Math.floor(Math.random() * 900 + 100),
    guest: "",
    mobile: "",
    email: "",
    address: "",
    country: "",
    state: "",
    city: "",
    zip: "",
    roomType: "",
    roomId: "",
    source: "Direct",
    adults: 1,
    children: 0,
    checkIn: formatISO(new Date(), { representation: "date" }),
    checkOut: formatISO(new Date(), { representation: "date" }),
    status: "Reserved",

    // Billing
    folio: [],
    payments: [],
    billTo: "Guest",
    companyName: "",
    paymentMode: "Cash/Bank",
    taxExempt: false,

    // Notes
    specialInstructions: "",
    internalNotes: "",

    // Reservation summary fields
    roomCharge: 0,
    extraCharges: 0,
    discount: 0,
    taxes: 0,
  });

  // smart update: convert numeric fields to numbers (so calculations are correct)
  function update(k, v) {
    const numberKeys = [
      "adults",
      "children",
      "roomCharge",
      "extraCharges",
      "discount",
      "taxes",
    ];
    setForm((prev) => ({
      ...prev,
      [k]: numberKeys.includes(k) ? (v === "" ? 0 : Number(v)) : v,
    }));
  }

  // ---------------- Charges ----------------
  function addCharge() {
    setForm((prev) => ({
      ...prev,
      folio: [...prev.folio, { id: Date.now(), label: "", amount: 0 }],
    }));
  }
  function updateCharge(id, field, value) {
    setForm((prev) => ({
      ...prev,
      folio: prev.folio.map((c) =>
        c.id === id ? { ...c, [field]: field === "amount" ? Number(value || 0) : value } : c
      ),
    }));
  }
  function removeCharge(id) {
    setForm((prev) => ({
      ...prev,
      folio: prev.folio.filter((c) => c.id !== id),
    }));
  }

  // ---------------- Payments ----------------
  function addPayment() {
    setForm((prev) => ({
      ...prev,
      payments: [...prev.payments, { id: Date.now(), mode: "", amount: 0 }],
    }));
  }
  function updatePayment(id, field, value) {
    setForm((prev) => ({
      ...prev,
      payments: prev.payments.map((p) =>
        p.id === id ? { ...p, [field]: field === "amount" ? Number(value || 0) : value } : p
      ),
    }));
  }
  function removePayment(id) {
    setForm((prev) => ({
      ...prev,
      payments: prev.payments.filter((p) => p.id !== id),
    }));
  }

  // ---------------- Submit ----------------
  function submit(e) {
    e.preventDefault();
    addReservation(form);
    alert("Reservation saved successfully!");
  }

  // ---------------- Totals ----------------
  const totalCharges = form.folio.reduce((s, i) => s + Number(i.amount || 0), 0);
  const totalPaid = form.payments.reduce((s, i) => s + Number(i.amount || 0), 0);

  // include folio item totals in net payable
  const netPayable =
    Number(form.roomCharge || 0) +
    Number(form.extraCharges || 0) +
    Number(form.taxes || 0) +
    totalCharges -
    Number(form.discount || 0);

  const balance = netPayable - totalPaid;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Insert Transaction</h1>

      <form onSubmit={submit} className="space-y-6">
        {/* Reservation Details */}
        <div className="card p-4">
          <div className="font-medium mb-3">Reservation Details</div>
          <div className="grid gap-3 md:grid-cols-3">
            <div>
              <label className="text-sm">Check-in</label>
              <input
                type="date"
                value={form.checkIn}
                onChange={(e) => update("checkIn", e.target.value)}
                className="mt-1 w-full rounded-xl border px-2 py-1"
              />
            </div>
            <div>
              <label className="text-sm">Check-out</label>
              <input
                type="date"
                value={form.checkOut}
                onChange={(e) => update("checkOut", e.target.value)}
                className="mt-1 w-full rounded-xl border px-2 py-1"
              />
            </div>
            <div>
              <label className="text-sm">Booking Source</label>
              <select
                value={form.source}
                onChange={(e) => update("source", e.target.value)}
                className="mt-1 w-full rounded-xl border px-2 py-1"
              >
                <option>Direct</option>
                <option>OTA</option>
                <option>Agent</option>
              </select>
            </div>
            <div>
              <label className="text-sm">Status</label>
              <select
                value={form.status}
                onChange={(e) => update("status", e.target.value)}
                className="mt-1 w-full rounded-xl border px-2 py-1"
              >
                <option>Reserved</option>
                <option>Checked-in</option>
                <option>Cancelled</option>
              </select>
            </div>
            <div>
              <label className="text-sm">Adults</label>
              <input
                type="number"
                value={form.adults}
                onChange={(e) => update("adults", e.target.value)}
                className="mt-1 w-full rounded-xl border px-2 py-1"
                min={0}
              />
            </div>
            <div>
              <label className="text-sm">Children</label>
              <input
                type="number"
                value={form.children}
                onChange={(e) => update("children", e.target.value)}
                className="mt-1 w-full rounded-xl border px-2 py-1"
                min={0}
              />
            </div>
            <div>
              <label className="text-sm">Room Type</label>
              <select
                value={form.roomType}
                onChange={(e) => update("roomType", e.target.value)}
                className="mt-1 w-full rounded-xl border px-2 py-1"
              >
                <option value="">-Select-</option>
                {roomTypes.map((rt) => (
                  <option key={rt} value={rt}>
                    {rt}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-sm">Room</label>
              <select
                value={form.roomId}
                onChange={(e) => update("roomId", e.target.value)}
                className="mt-1 w-full rounded-xl border px-2 py-1"
              >
                <option value="">-Select-</option>
                {rooms
                  .filter((r) => !form.roomType || r.type === form.roomType)
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
              </select>
            </div>
          </div>
        </div>

        {/* Guest Information */}
        <div className="card p-4">
          <div className="font-medium mb-3">Guest Information</div>
          <div className="grid gap-3">
            <div>
              <label className="text-sm">Full Name</label>
              <input
                value={form.guest}
                onChange={(e) => update("guest", e.target.value)}
                className="mt-1 w-full rounded-xl border px-2 py-1"
                placeholder="Full Name"
              />
            </div>
            <div className="grid md:grid-cols-2 gap-3">
              <div>
                <label className="text-sm">Mobile</label>
                <input
                  value={form.mobile}
                  onChange={(e) => update("mobile", e.target.value)}
                  className="mt-1 w-full rounded-xl border px-2 py-1"
                  placeholder="Mobile"
                />
              </div>
              <div>
                <label className="text-sm">Email</label>
                <input
                  value={form.email}
                  onChange={(e) => update("email", e.target.value)}
                  className="mt-1 w-full rounded-xl border px-2 py-1"
                  placeholder="Email"
                />
              </div>
            </div>
            <div>
              <label className="text-sm">Address</label>
              <input
                value={form.address}
                onChange={(e) => update("address", e.target.value)}
                className="mt-1 w-full rounded-xl border px-2 py-1"
                placeholder="Address"
              />
            </div>
            <div className="grid md:grid-cols-4 gap-3">
              <div>
                <label className="text-sm">Country</label>
                <input
                  value={form.country}
                  onChange={(e) => update("country", e.target.value)}
                  className="mt-1 w-full rounded-xl border px-2 py-1"
                  placeholder="Country"
                />
              </div>
              <div>
                <label className="text-sm">State</label>
                <input
                  value={form.state}
                  onChange={(e) => update("state", e.target.value)}
                  className="mt-1 w-full rounded-xl border px-2 py-1"
                  placeholder="State"
                />
              </div>
              <div>
                <label className="text-sm">City</label>
                <input
                  value={form.city}
                  onChange={(e) => update("city", e.target.value)}
                  className="mt-1 w-full rounded-xl border px-2 py-1"
                  placeholder="City"
                />
              </div>
              <div>
                <label className="text-sm">Zip</label>
                <input
                  value={form.zip}
                  onChange={(e) => update("zip", e.target.value)}
                  className="mt-1 w-full rounded-xl border px-2 py-1"
                  placeholder="Zip Code"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Folio & Payments */}
        <div className="card p-4">
          <div className="flex items-center justify-between">
            <div className="font-medium">Folio & Payments</div>
            <div className="text-sm text-slate-500">Charges total: ₹{totalCharges.toFixed(2)}</div>
          </div>

          <div className="mt-3 md:flex md:gap-4">
            {/* Charges column */}
            <div className="flex-1">
              <div className="text-xs text-slate-500 mb-2">Charges</div>
              <div className="max-h-56 overflow-auto space-y-2">
                {form.folio.length === 0 && (
                  <div className="text-xs text-slate-400">No charges yet</div>
                )}
                {form.folio.map((c) => (
                  <div
                    key={c.id}
                    className="flex gap-2 items-center border rounded-xl px-3 py-2"
                  >
                    <input
                      value={c.label}
                      onChange={(e) => updateCharge(c.id, "label", e.target.value)}
                      placeholder="Description"
                      className="flex-1 text-sm border rounded px-2 py-1"
                    />
                    <input
                      type="number"
                      step="0.01"
                      value={c.amount}
                      onChange={(e) =>
                        updateCharge(c.id, "amount", e.target.value)
                      }
                      className="w-28 text-sm border rounded px-2 py-1"
                    />
                    <button
                      type="button"
                      onClick={() => removeCharge(c.id)}
                      className="text-red-500 text-xs"
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={addCharge}
                className="mt-2 px-3 py-1 rounded-xl border text-sm"
              >
                + Add Charge
              </button>
            </div>

            {/* Payments column */}
            <div className="flex-1 mt-4 md:mt-0">
              <div className="text-xs text-slate-500 mb-2">Payments</div>
              <div className="max-h-56 overflow-auto space-y-2">
                {form.payments.length === 0 && (
                  <div className="text-xs text-slate-400">No payments</div>
                )}
                {form.payments.map((p) => (
                  <div
                    key={p.id}
                    className="flex gap-2 items-center border rounded-xl px-3 py-2"
                  >
                    <input
                      value={p.mode}
                      onChange={(e) => updatePayment(p.id, "mode", e.target.value)}
                      placeholder="Mode"
                      className="flex-1 text-sm border rounded px-2 py-1"
                    />
                    <input
                      type="number"
                      step="0.01"
                      value={p.amount}
                      onChange={(e) =>
                        updatePayment(p.id, "amount", e.target.value)
                      }
                      className="w-28 text-sm border rounded px-2 py-1"
                    />
                    <button
                      type="button"
                      onClick={() => removePayment(p.id)}
                      className="text-red-500 text-xs"
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={addPayment}
                className="mt-2 px-3 py-1 rounded-xl border text-sm"
              >
                + Add Payment
              </button>

              <div className="mt-3 text-sm">
                <div>Total Paid: ₹{totalPaid.toFixed(2)}</div>
              </div>
            </div>
          </div>
        </div>

        {/* Reservation Summary */}
        <div className="card p-4">
          <div className="font-medium mb-3">Reservation Summary</div>
          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <label className="text-sm">Room Charges</label>
              <input
                type="number"
                step="0.01"
                value={form.roomCharge}
                onChange={(e) => update("roomCharge", e.target.value)}
                className="mt-1 w-full rounded-xl border px-2 py-1"
              />
            </div>
            <div>
              <label className="text-sm">Extra Charges</label>
              <input
                type="number"
                step="0.01"
                value={form.extraCharges}
                onChange={(e) => update("extraCharges", e.target.value)}
                className="mt-1 w-full rounded-xl border px-2 py-1"
              />
            </div>
            <div>
              <label className="text-sm">Discount</label>
              <input
                type="number"
                step="0.01"
                value={form.discount}
                onChange={(e) => update("discount", e.target.value)}
                className="mt-1 w-full rounded-xl border px-2 py-1"
              />
            </div>
            <div>
              <label className="text-sm">Taxes</label>
              <input
                type="number"
                step="0.01"
                value={form.taxes}
                onChange={(e) => update("taxes", e.target.value)}
                disabled={form.taxExempt}
                className="mt-1 w-full rounded-xl border px-2 py-1"
              />
            </div>
          </div>

          {/* Bill To Section */}
          <div className="mt-4 grid md:grid-cols-2 gap-3">
            <div>
              <label className="text-sm">Bill To</label>
              <select
                value={form.billTo}
                onChange={(e) => update("billTo", e.target.value)}
                className="mt-1 w-full rounded-xl border px-2 py-1"
              >
                <option>Guest</option>
                <option>Company</option>
              </select>
            </div>
            {form.billTo === "Company" && (
              <div>
                <label className="text-sm">Company Name</label>
                <input
                  value={form.companyName}
                  onChange={(e) => update("companyName", e.target.value)}
                  className="mt-1 w-full rounded-xl border px-2 py-1"
                  placeholder="Company Name"
                />
              </div>
            )}
          </div>

          <div className="mt-4 flex justify-between text-sm font-medium">
            <span>Net Payable</span>
            <span>₹{netPayable.toFixed(2)}</span>
          </div>
          <div className="flex justify-between text-sm font-medium text-red-600">
            <span>Balance</span>
            <span>₹{balance.toFixed(2)}</span>
          </div>
        </div>

        {/* Notes */}
        <div className="card p-4 space-y-3">
          <div>
            <label className="text-sm">Special Instructions</label>
            <textarea
              value={form.specialInstructions}
              onChange={(e) => update("specialInstructions", e.target.value)}
              className="mt-1 w-full rounded-xl border px-2 py-1"
              rows={2}
            />
          </div>
          <div>
            <label className="text-sm">Internal Notes</label>
            <textarea
              value={form.internalNotes}
              onChange={(e) => update("internalNotes", e.target.value)}
              className="mt-1 w-full rounded-xl border px-2 py-1"
              rows={2}
            />
          </div>
        </div>

        {/* Footer Buttons */}
        <div className="flex flex-wrap justify-end gap-3 pt-4 border-t">
          <button
            type="submit"
            className="px-5 py-2 rounded-xl bg-indigo-600 text-white font-medium shadow-sm hover:bg-indigo-700"
          >
            SAVE
          </button>
          <button
            type="button"
            onClick={addPayment}
            className="px-5 py-2 rounded-xl bg-emerald-600 text-white font-medium shadow-sm hover:bg-emerald-700"
          >
            ADD PAYMENT
          </button>
          <button
            type="button"
            onClick={() => alert("Confirmation email sent!")}
            className="px-5 py-2 rounded-xl bg-blue-600 text-white font-medium shadow-sm hover:bg-blue-700"
          >
            CONFIRM & EMAIL
          </button>
          <button
            type="button"
            onClick={() => window.history.back()}
            className="px-5 py-2 rounded-xl bg-red-600 text-white font-medium shadow-sm hover:bg-red-700"
          >
            CANCEL MORE
          </button>
        </div>
      </form>
    </div>
  );
}
