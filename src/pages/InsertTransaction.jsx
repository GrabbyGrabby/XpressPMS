// src/pages/InsertTransaction.jsx
import { useState } from "react";
import { addReservation, dbGet } from "../data/mock";
import { formatISO } from "date-fns";
import ModernDropdown from "../components/ModernDropdown";
import { Country, State, City } from "country-state-city";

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
    adults: "",
    children: "",
    checkIn: formatISO(new Date(), { representation: "date" }),
    checkOut: formatISO(new Date(), { representation: "date" }),
    status: "Reserved",
    folio: [],
    payments: [],
    billTo: "Guest",
    companyName: "",
    paymentMode: "Cash/Bank",
    taxExempt: false,
    specialInstructions: "",
    internalNotes: "",
    roomCharge: "",
    extraCharges: "",
    discount: "",
    taxes: "",
  });

  const numberKeys = ["adults", "children", "roomCharge", "extraCharges", "discount", "taxes"];

  function update(k, v) {
    setForm((prev) => ({
      ...prev,
      [k]: numberKeys.includes(k) ? (v === "" ? "" : Number(v)) : v,
    }));
  }

  // Charges
  function addCharge() {
    setForm((prev) => ({
      ...prev,
      folio: [...prev.folio, { id: Date.now(), label: "", amount: "" }],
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
    setForm((prev) => ({ ...prev, folio: prev.folio.filter((c) => c.id !== id) }));
  }

  // Payments
  function addPayment() {
    setForm((prev) => ({
      ...prev,
      payments: [...prev.payments, { id: Date.now(), mode: "", amount: "" }],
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
    setForm((prev) => ({ ...prev, payments: prev.payments.filter((p) => p.id !== id) }));
  }

  function submit(e) {
    e.preventDefault();
    addReservation(form);
    alert("Reservation saved successfully!");
  }

  const totalCharges = form.folio.reduce((s, i) => s + Number(i.amount || 0), 0);
  const totalPaid = form.payments.reduce((s, i) => s + Number(i.amount || 0), 0);
  const netPayable =
    (Number(form.roomCharge) || 0) +
    (Number(form.extraCharges) || 0) +
    (Number(form.taxes) || 0) +
    totalCharges -
    (Number(form.discount) || 0);
  const balance = netPayable - totalPaid;

  // Shared classes with complete light/dark variants for inputs/selects/textareas
  const inputClass = [
    "mt-1 w-full rounded-xl border px-3 py-2 shadow-sm",
    "focus:outline-none focus:ring-2 focus:ring-indigo-500",
    // light
    "bg-white text-slate-900 border-slate-500 placeholder-slate-400",
    "hover:border-slate-400",
    // dark
    "dark:bg-slate-800 dark:text-slate-100 dark:border-slate-600 dark:placeholder-slate-400",
    "dark:hover:border-slate-900",
  ].join(" ");

  const cardClass = [
    "card p-4 rounded-xl shadow-sm space-y-4",
    "bg-white text-slate-800",
    "dark:bg-slate-900 dark:text-slate-100",
    "border border-slate-200 dark:border-slate-700",
  ].join(" ");

  const sectionLabel = "font-medium mb-2 text-slate-700 dark:text-slate-100";
  const smallLabel = "text-sm text-gray-700 dark:text-slate-100";

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
        Insert Transaction
      </h1>

      <form onSubmit={submit} className="space-y-6">
        {/* Reservation Details */}
        <div className={cardClass}>
          <div className={sectionLabel}>Reservation Details</div>
          <div className="grid gap-3 md:grid-cols-3">
            <div>
              <label className={smallLabel}>Check-in</label>
              <input
                type="date"
                value={form.checkIn}
                onChange={(e) => update("checkIn", e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className={smallLabel}>Check-out</label>
              <input
                type="date"
                value={form.checkOut}
                onChange={(e) => update("checkOut", e.target.value)}
                className={inputClass}
              />
            </div>
            <ModernDropdown
              label="Booking Source"
              options={["Direct", "OTA", "Agent"]}
              value={form.source}
              onChange={(v) => update("source", v)}
            />
            <ModernDropdown
              label="Status"
              options={["Reserved", "Checked-in", "Cancelled"]}
              value={form.status}
              onChange={(v) => update("status", v)}
            />
            <div>
              <label className={smallLabel}>Adults</label>
              <input
                type="number"
                value={form.adults}
                min={0}
                onChange={(e) => update("adults", e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className={smallLabel}>Children</label>
              <input
                type="number"
                value={form.children}
                min={0}
                onChange={(e) => update("children", e.target.value)}
                className={inputClass}
              />
            </div>
            <ModernDropdown
              label="Room Type"
              options={roomTypes}
              value={form.roomType}
              onChange={(v) => update("roomType", v)}
            />
            <ModernDropdown
              label="Room"
              options={rooms
                .filter((r) => !form.roomType || r.type === form.roomType)
                .map((r) => r.name)}
              value={rooms.find((r) => r.id === form.roomId)?.name || ""}
              onChange={(v) => {
                const room = rooms.find((r) => r.name === v);
                update("roomId", room?.id || "");
              }}
            />
          </div>
        </div>

        {/* Guest Information */}
        <div className={cardClass}>
          <div className={sectionLabel}>Guest Information</div>
          <div className="grid gap-3">
            <div>
              <label className={smallLabel}>Full Name</label>
              <input
                value={form.guest}
                onChange={(e) => update("guest", e.target.value)}
                className={inputClass}
                placeholder="Full Name"
              />
            </div>

            <div className="grid md:grid-cols-2 gap-3">
              <div>
                <label className={smallLabel}>Mobile</label>
                <input
                  value={form.mobile}
                  onChange={(e) => update("mobile", e.target.value)}
                  className={inputClass}
                  placeholder="Mobile"
                />
              </div>
              <div>
                <label className={smallLabel}>Email</label>
                <input
                  value={form.email}
                  onChange={(e) => update("email", e.target.value)}
                  className={inputClass}
                  placeholder="Email"
                />
              </div>
            </div>

            <div>
              <label className={smallLabel}>Address</label>
              <input
                value={form.address}
                onChange={(e) => update("address", e.target.value)}
                className={inputClass}
                placeholder="Address"
              />
            </div>

            {/* Country / State / City / Zip */}
            <div className="grid md:grid-cols-4 gap-3">
              {/* Country */}
              <div>
                <label className={smallLabel}>Country</label>
                <select
                  value={form.country}
                  onChange={(e) => {
                    update("country", e.target.value);
                    update("state", "");
                    update("city", "");
                  }}
                  className={inputClass}
                >
                  <option value="">Select Country</option>
                  {Country.getAllCountries().map((c) => (
                    <option key={c.isoCode} value={c.isoCode}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* State */}
              <div>
                <label className={smallLabel}>State</label>
                <select
                  value={form.state}
                  onChange={(e) => {
                    update("state", e.target.value);
                    update("city", "");
                  }}
                  className={inputClass}
                  disabled={!form.country}
                >
                  <option value="">Select State</option>
                  {form.country &&
                    State.getStatesOfCountry(form.country).map((s) => (
                      <option key={s.isoCode} value={s.isoCode}>
                        {s.name}
                      </option>
                    ))}
                </select>
              </div>

              {/* City */}
              <div>
                <label className={smallLabel}>City</label>
                <select
                  value={form.city}
                  onChange={(e) => update("city", e.target.value)}
                  className={inputClass}
                  disabled={!form.state}
                >
                  <option value="">Select City</option>
                  {form.country &&
                    form.state &&
                    City.getCitiesOfState(form.country, form.state).map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                </select>
              </div>

              {/* Zip */}
              <div>
                <label className={smallLabel}>Zip</label>
                <input
                  value={form.zip}
                  onChange={(e) => update("zip", e.target.value)}
                  className={inputClass}
                  placeholder="Zip Code"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Folio & Payments */}
        <div className={cardClass}>
          <div className="flex items-center justify-between">
            <div className={sectionLabel}>Folio & Payments</div>
            <div className="text-sm text-slate-500 dark:text-slate-400">
              Charges total: ₹{totalCharges.toFixed(2)}
            </div>
          </div>

          <div className="md:flex md:gap-4 mt-2">
            {/* Charges */}
            <div className="flex-1 mb-4 md:mb-0">
              <div className="text-xs text-slate-500 dark:text-slate-400 mb-2">Charges</div>
              <div className="max-h-56 overflow-auto space-y-2">
                {form.folio.length === 0 && (
                  <div className="text-xs text-slate-400">No charges yet</div>
                )}
                {form.folio.map((c) => (
                  <div
                    key={c.id}
                    className="flex gap-2 items-center border rounded-xl px-3 py-2
                               border-slate-200 dark:border-slate-700"
                  >
                    <input
                      value={c.label}
                      onChange={(e) => updateCharge(c.id, "label", e.target.value)}
                      placeholder="Description"
                      className={inputClass + " flex-1"}
                    />
                    <input
                      type="number"
                      step="0.01"
                      value={c.amount}
                      onChange={(e) => updateCharge(c.id, "amount", e.target.value)}
                      className={inputClass + " w-28"}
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
                className="mt-2 px-3 py-1 rounded-xl border text-sm
                           border-slate-300 dark:border-slate-600
                           hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                + Add Charge
              </button>
            </div>

            {/* Payments */}
            <div className="flex-1">
              <div className="text-xs text-slate-500 dark:text-slate-400 mb-2">Payments</div>
              <div className="max-h-56 overflow-auto space-y-2">
                {form.payments.length === 0 && (
                  <div className="text-xs text-slate-400">No payments</div>
                )}
                {form.payments.map((p) => (
                  <div
                    key={p.id}
                    className="flex gap-2 items-center border rounded-xl px-3 py-2
                               border-slate-200 dark:border-slate-700"
                  >
                    <input
                      value={p.mode}
                      onChange={(e) => updatePayment(p.id, "mode", e.target.value)}
                      placeholder="Mode"
                      className={inputClass + " flex-1"}
                    />
                    <input
                      type="number"
                      step="0.01"
                      value={p.amount}
                      onChange={(e) => updatePayment(p.id, "amount", e.target.value)}
                      className={inputClass + " w-28"}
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
                className="mt-2 px-3 py-1 rounded-xl border text-sm
                           border-slate-300 dark:border-slate-600
                           hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                + Add Payment
              </button>
              <div className="mt-3 text-sm text-slate-700 dark:text-slate-300">
                Total Paid: ₹{totalPaid.toFixed(2)}
              </div>
            </div>
          </div>
        </div>

        {/* Reservation Summary */}
        <div className={cardClass}>
          <div className={sectionLabel + " mb-2"}>Reservation Summary</div>
          <div className="grid gap-3 md:grid-cols-2">
            {["roomCharge", "extraCharges", "discount", "taxes"].map((field) => (
              <div key={field}>
                <label className={smallLabel}>
                  {field.replace(/([A-Z])/g, " $1").replace(/^./, (str) => str.toUpperCase())}
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={form[field]}
                  onChange={(e) => update(field, e.target.value)}
                  disabled={field === "taxes" && form.taxExempt}
                  className={inputClass}
                />
              </div>
            ))}
          </div>

          <div className="grid md:grid-cols-2 gap-3 mt-4">
            <ModernDropdown
              label="Bill To"
              options={["Guest", "Company"]}
              value={form.billTo}
              onChange={(v) => update("billTo", v)}
            />
            {form.billTo === "Company" && (
              <div>
                <label className={smallLabel}>Company Name</label>
                <input
                  value={form.companyName}
                  onChange={(e) => update("companyName", e.target.value)}
                  className={inputClass}
                  placeholder="Company Name"
                />
              </div>
            )}
          </div>

          <div className="mt-4 flex justify-between text-sm font-medium">
            <span className="text-slate-700 dark:text-slate-300">Net Payable</span>
            <span className="text-slate-900 dark:text-slate-100">
              ₹{netPayable.toFixed(2)}
            </span>
          </div>
          <div className="flex justify-between text-sm font-medium text-red-600">
            <span>Balance</span>
            <span>₹{balance.toFixed(2)}</span>
          </div>
        </div>

        {/* Notes */}
        <div className={cardClass}>
          <div>
            <label className={smallLabel}>Special Instructions</label>
            <textarea
              value={form.specialInstructions}
              onChange={(e) => update("specialInstructions", e.target.value)}
              className={inputClass}
              rows={2}
            />
          </div>
          <div>
            <label className={smallLabel}>Internal Notes</label>
            <textarea
              value={form.internalNotes}
              onChange={(e) => update("internalNotes", e.target.value)}
              className={inputClass}
              rows={2}
            />
          </div>
        </div>

        {/* Footer Buttons */}
        <div className="flex flex-wrap justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-700">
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