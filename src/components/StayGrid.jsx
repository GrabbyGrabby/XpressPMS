import { useMemo, useState, useRef, useEffect } from "react";
import {
  addDays,
  format,
  startOfDay,
  parseISO,
  differenceInCalendarDays,
  isAfter,
} from "date-fns";
import { useNavigate } from "react-router-dom";
import * as ReactDOM from "react-dom";

import DatePickerInput from "../components/DatePickerInput";
import {
  dbGet,
  updateReservation,
  addReservation,
  deleteReservation,
  getGuestByEmail,
  addGuest,
} from "../data/mock";

export default function StayGrid() {
  const [start] = useState(startOfDay(new Date()));
  const days = useMemo(
    () => Array.from({ length: 21 }).map((_, i) => addDays(start, i)),
    [start]
  );
  const gridStart = start;
  const gridEndExclusive = addDays(start, days.length);

  const db = dbGet();
  const gridRef = useRef(null);
  const [dragging, setDragging] = useState(null);
  const [selectedReservation, setSelectedReservation] = useState(null);
  const [hoverGuest, setHoverGuest] = useState(null);
  const [newBooking, setNewBooking] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);

  const navigate = useNavigate();

  // Lock body scroll ONLY for the small info/delete modals (NOT for Quick Reservation)
  const bodyLockNeeded = Boolean(selectedReservation || confirmDelete);
  useEffect(() => {
    if (!bodyLockNeeded) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [bodyLockNeeded]);

  // Validation
  const [errors, setErrors] = useState({});
  const NAME_RE = /^[A-Za-z\s'.-]{2,50}$/;
  const MOBILE_RE = /^\d{10}$/;
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  const validateBooking = (b = {}) => {
    const e = {};
    if (!b.guest || !NAME_RE.test(b.guest))
      e.guest = "Enter a valid name (letters only, 2–50).";
    if (!b.mobile || !MOBILE_RE.test(b.mobile))
      e.mobile = "Enter a 10-digit mobile number.";
    if (!b.email || !EMAIL_RE.test(b.email)) e.email = "Enter a valid email.";
    if (b.rate === "" || b.rate === null || isNaN(Number(b.rate)))
      e.rate = "Enter a numeric rate.";
    return e;
  };
  const setFieldError = (f, msg) =>
    setErrors((p) => {
      const n = { ...p };
      if (msg) n[f] = msg;
      else delete n[f];
      return n;
    });
  const validateField = (f) => {
    const e = validateBooking(newBooking);
    setFieldError(f, e[f]);
  };
  const validateAndSave = () => {
    const e = validateBooking(newBooking);
    setErrors(e);
    if (Object.keys(e).length) return;
    handleSave();
  };

  const toDay = (d) =>
    startOfDay(typeof d === "string" ? parseISO(d) : d || new Date());

  useEffect(() => {
    const el = gridRef.current?.querySelector("thead th[data-day]");
    if (el) gridRef.current.dayWidth = el.getBoundingClientRect().width;
  }, []);

  const reservationsWithColor = useMemo(() => {
    const colors = [
      "bg-yellow-500 text-white",
      "bg-blue-600 text-white",
      "bg-rose-500 text-white",
      "bg-emerald-500 text-white",
      "bg-purple-500 text-white",
      "bg-pink-500 text-white",
      "bg-indigo-500 text-white",
    ];
    return db.reservations.map((res, i) => ({
      ...res,
      color: colors[i % colors.length],
    }));
  }, [db.reservations]);

  const grid = useMemo(() => {
    const map = new Map();
    db.rooms.forEach((r) => map.set(r.id, []));
    reservationsWithColor.forEach((res) => map.get(res.roomId)?.push(res));
    return map;
  }, [db.rooms, reservationsWithColor]);

  function onDragStart(e, res) {
    setDragging(res);
    e.dataTransfer.effectAllowed = "move";
  }
  function onDragEnd() {
    setDragging(null);
  }
  function onDragOver(e) {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
  }
  function onDrop(e, roomId, day) {
    e.preventDefault();
    if (!dragging) return;

    const origStart = toDay(dragging.checkIn);
    const origEnd = toDay(dragging.checkOut);
    const length = differenceInCalendarDays(origEnd, origStart);
    const newStart = toDay(day);
    const newEnd = addDays(newStart, length);

    updateReservation(dragging.id, {
      roomId,
      checkIn: format(newStart, "yyyy-MM-dd"),
      checkOut: format(newEnd, "yyyy-MM-dd"),
    });

    setDragging(null);
    window.dispatchEvent(new Event("storage"));
  }

  function handleEmptyClick(roomId, day) {
    setNewBooking({
      roomId,
      checkIn: format(toDay(day), "yyyy-MM-dd"),
      checkOut: format(addDays(toDay(day), 1), "yyyy-MM-dd"),
      guest: "",
      mobile: "",
      email: "",
      status: "pending",
      reservationType: "Confirm",
      rate: "",
      roomType: "",
      roomName: "",
    });
    setErrors({});
  }

  function saveNewBooking() {
    if (!newBooking || !newBooking.guest) return;

    addReservation(newBooking);

    const email = newBooking.email?.trim();
    const mobile = newBooking.mobile?.trim();
    let existingGuest = null;
    if (email) existingGuest = getGuestByEmail(email);

    if (!existingGuest) {
      addGuest({
        name: newBooking.guest,
        email: email || "",
        mobile: mobile || "",
        address: newBooking.address || "",
        idProof: newBooking.idProof || "",
        idNumber: newBooking.idNumber || "",
      });
    }

    setNewBooking(null);
    window.dispatchEvent(new Event("storage"));
  }

  function handleSave() {
    if (!newBooking) return;
    addReservation(newBooking);
    setNewBooking(null);
    window.dispatchEvent(new Event("storage"));
  }

  function confirmDeleteReservation(res) {
    setConfirmDelete(res);
    setDragging(null);
  }
  function handleDeleteConfirmed() {
    if (confirmDelete) {
      deleteReservation(confirmDelete.id);
      setConfirmDelete(null);
      setSelectedReservation(null);
      window.dispatchEvent(new Event("storage"));
    }
  }

  const renderHeaderRowChildren = () => {
    const cells = [
      <th
        key="room"
        className="p-3 text-left w-56 font-semibold text-slate-700 dark:text-slate-200"
      >
        Room
      </th>,
      ...days.map((d) => (
        <th
          key={d.toISOString()}
          data-day
          className="p-2 text-center border-l border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300"
        >
          <div>{format(d, "EEE")}</div>
          <div>{format(d, "dd MMM")}</div>
        </th>
      )),
    ];
    return cells;
  };

  const renderRoomRowChildren = (room) => {
    const firstCell = (
      <td key="room-meta" className="p-3 align-top">
        <div className="font-medium text-slate-800 dark:text-slate-100">
          {room.name}
        </div>
        <div className="text-xs text-slate-500 dark:text-slate-400">
          {room.type}
        </div>
      </td>
    );

    const dayCells = days.map((d) => {
      const key = format(d, "yyyy-MM-dd");

      const match = grid.get(room.id)?.find((res) => {
        const ci =
          typeof res.checkIn === "string" ? parseISO(res.checkIn) : res.checkIn;
        const co =
          typeof res.checkOut === "string"
            ? parseISO(res.checkOut)
            : res.checkOut;
        return ci <= d && co > d;
      });

      return (
        <td
          key={key}
          className="h-12 border-l border-slate-200 dark:border-slate-700 relative align-top cursor-pointer"
          onDragOver={onDragOver}
          onDrop={(e) => onDrop(e, room.id, d)}
          onClick={() => {
            if (!match) handleEmptyClick(room.id, d);
          }}
        >
          {match &&
            (() => {
              const ciRaw =
                typeof match.checkIn === "string"
                  ? parseISO(match.checkIn)
                  : match.checkIn;
              const coRaw =
                typeof match.checkOut === "string"
                  ? parseISO(match.checkOut)
                  : match.checkOut;

              const prevDay = addDays(d, -1);
              const prevInsideGrid = prevDay >= gridStart;
              const coveredToday = ciRaw <= d && coRaw > d;
              const coveredYesterday =
                prevInsideGrid && ciRaw <= prevDay && coRaw > prevDay;
              const isFirstVisibleCell =
                coveredToday && !coveredYesterday;

              if (!isFirstVisibleCell) return null;

              const endVisible = isAfter(gridEndExclusive, coRaw)
                ? coRaw
                : gridEndExclusive;
              const spanDays = Math.max(
                1,
                differenceInCalendarDays(endVisible, d)
              );
              const style = {
                width: `calc(${spanDays * 100}% + ${
                  (spanDays - 1) * 1
                }px)`,
              };
              const statusColor = match.color;

              return (
                <div
                  className={[
                    "absolute left-1 top-1 bottom-1 rounded-lg flex items-center px-2 gap-2 shadow-lg cursor-pointer",
                    statusColor,
                    dragging?.id === match.id
                      ? "opacity-50"
                      : "opacity-90",
                  ].join(" ")}
                  style={style}
                  draggable
                  onDragStart={(ev) => onDragStart(ev, match)}
                  onDragEnd={onDragEnd}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedReservation(match);
                  }}
                  onMouseEnter={() => setHoverGuest(match.guest)}
                  onMouseLeave={() => setHoverGuest(null)}
                >
                  <span className="truncate w-full text-xs font-medium">
                    {match.guest}
                  </span>
                </div>
              );
            })()}
        </td>
      );
    });

    return [firstCell, ...dayCells];
  };

  return (
    <>
      {/* Grid */}
      <div
        className="overflow-auto border rounded-2xl bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-sm"
        ref={gridRef}
      >
        <table className="min-w-[1100px] w-full text-sm">
          {[
            <thead
              key="thead"
              className="bg-slate-50 dark:bg-slate-800/60 sticky top-0 z-10"
            >
              <tr>{renderHeaderRowChildren()}</tr>
            </thead>,
            <tbody key="tbody">
              {db.rooms.map((room) => (
                <tr
                  key={room.id}
                  className="border-t border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                >
                  {renderRoomRowChildren(room)}
                </tr>
              ))}
            </tbody>,
          ]}
        </table>
      </div>

      {/* Tooltip */}
      {hoverGuest && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 bg-gray-900 text-white text-sm px-3 py-2 rounded-lg shadow-lg z-[10000]">
          {hoverGuest}
        </div>
      )}

      {/* Modals */}
      {selectedReservation &&
        ReactDOM.createPortal(
          <ModalShell onClose={() => setSelectedReservation(null)}>
            <div className="relative bg-white dark:bg-slate-900 rounded-3xl shadow-2xl p-6 w-96 max-w-full animate-fadeIn border border-slate-200 dark:border-slate-800">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                  {selectedReservation.guest}
                </h2>
                <button
                  className="text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                  onClick={() => setSelectedReservation(null)}
                >
                  ✕
                </button>
              </div>

              <div className="space-y-3 text-sm text-slate-700 dark:text-slate-200">
                <div>
                  <strong>Room:</strong>{" "}
                  {
                    db.rooms.find(
                      (r) => r.id === selectedReservation.roomId
                    )?.name
                  }
                </div>
                <div>
                  <strong>Type:</strong>{" "}
                  {
                    db.rooms.find(
                      (r) => r.id === selectedReservation.roomId
                    )?.type
                  }
                </div>
                <div>
                  <strong>Check-in:</strong>{" "}
                  {format(
                    parseISO(selectedReservation.checkIn),
                    "dd MMM yyyy"
                  )}
                </div>
                <div>
                  <strong>Check-out:</strong>{" "}
                  {format(
                    parseISO(selectedReservation.checkOut),
                    "dd MMM yyyy"
                  )}
                </div>
                <div>
                  <strong>Status:</strong>{" "}
                  {selectedReservation.status || "N/A"}
                </div>
                <div>
                  <strong>Mobile:</strong>{" "}
                  {selectedReservation.mobile || "-"}
                </div>
                <div>
                  <strong>Email:</strong>{" "}
                  {selectedReservation.email || "-"}
                </div>
              </div>
            </div>
          </ModalShell>,
          document.body
        )}

      {dragging &&
        ReactDOM.createPortal(
          <div
            className="fixed bottom-20 left-1/2 -translate-x-1/2 bg-rose-600 text-white px-6 py-3 rounded-2xl shadow-xl cursor-pointer hover:bg-rose-700 transition-all animate-fadeIn z-[10000]"
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => confirmDeleteReservation(dragging)}
          >
            🗑 Drop here to delete
          </div>,
          document.body
        )}

      {confirmDelete &&
        ReactDOM.createPortal(
          <ModalShell onClose={() => setConfirmDelete(null)}>
            <div className="relative bg-white dark:bg-slate-900 rounded-2xl shadow-2xl p-6 w-96 animate-fadeIn border border-slate-200 dark:border-slate-800">
              <h2 className="text-xl font-bold mb-4 text-center text-slate-900 dark:text-slate-100">
                Confirm Delete
              </h2>
              <p className="text-center mb-6 text-sm text-slate-700 dark:text-slate-300">
                Are you sure you want to delete{" "}
                <strong>{confirmDelete.guest}</strong>’s reservation?
              </p>
              <div className="flex justify-center gap-4">
                <button
                  className="bg-rose-600 text-white px-4 py-2 rounded-lg hover:bg-rose-700"
                  onClick={handleDeleteConfirmed}
                >
                  Delete
                </button>
                <button
                  className="bg-gray-300 dark:bg-slate-700 dark:text-slate-100 px-4 py-2 rounded-lg hover:bg-gray-400 dark:hover:bg-slate-600"
                  onClick={() => setConfirmDelete(null)}
                >
                  Cancel
                </button>
              </div>
            </div>
          </ModalShell>,
          document.body
        )}

      {newBooking &&
        ReactDOM.createPortal(
          <ModalShell onClose={() => setNewBooking(null)}>
            {/* OUTER: visible overflow so popper isn't clipped */}
            <div
              className="relative w-[960px] max-w-[95vw] bg-white dark:bg-slate-900 rounded-3xl shadow-2xl max-h-[92vh] overflow-visible animate-fadeIn border border-slate-200 dark:border-slate-800"
              style={{
                fontFamily:
                  '"Poppins", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
              }}
            >
              {/* Header */}
              <div className="rounded-t-3xl px-6 py-5 border-b border-slate-200 dark:border-slate-800 bg-gradient-to-r from-slate-50 to-slate-100 dark:from-slate-800 dark:to-slate-800/60">
                <h2 className="text-2xl font-bold text-center text-slate-900 dark:text-slate-100">
                  Quick Reservation
                </h2>
              </div>

              {/* INNER scroll wrapper */}
              <div className="p-6 max-h-[74vh] overflow-y-auto">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
                  <FieldGrid
                    newBooking={newBooking}
                    setNewBooking={setNewBooking}
                    validateField={validateField}
                    errors={errors}
                  />

                  <div className="col-span-full flex justify-center gap-4 mt-6">
                    <button
                      className="px-6 py-2 rounded-lg bg-blue-600 text-white hover:bg-blue-700"
                      onClick={validateAndSave}
                    >
                      Save
                    </button>
                    <button
                      className="px-6 py-2 rounded-lg bg-gray-300 hover:bg-gray-400 dark:bg-slate-700 dark:text-slate-100 dark:hover:bg-slate-600"
                      onClick={() => setNewBooking(null)}
                    >
                      Cancel
                    </button>
                    <button
                      className="px-6 py-2 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700"
                      onClick={() => navigate("/insert")}
                    >
                      More Options
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </ModalShell>,
          document.body
        )}
    </>
  );
}

/* ----------------------------- Reusable modal shell (Portal) ----------------------------- */
function ModalShell({ children, onClose }) {
  return (
    <div className="fixed inset-0 z-[9999]">
      <div
        className="fixed inset-0 bg-black/40"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="fixed inset-0 flex items-center justify-center p-4">
        {children}
      </div>
    </div>
  );
}

/* ----------------------------- Fields ----------------------------- */
const inputCls = [
  "w-full px-3 py-2 rounded-lg border transition",
  "bg-white text-slate-900 border-slate-300 placeholder-slate-400",
  "hover:border-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500",
  "dark:bg-slate-800 dark:text-slate-100 dark:border-slate-600 dark:placeholder-slate-400",
].join(" ");

function FieldGrid({ newBooking, setNewBooking, validateField, errors }) {
  return (
    <>
      {/* Guest Name */}
      <div>
        <label className="block font-medium text-slate-700 dark:text-slate-200 mb-1">
          Guest Name
        </label>
        <input
          type="text"
          className={inputCls}
          value={newBooking.guest || ""}
          required
          onChange={(e) =>
            setNewBooking({ ...newBooking, guest: e.target.value })
          }
          onBlur={() => validateField("guest")}
        />
        {errors.guest && (
          <p className="mt-1 text-xs text-rose-500">{errors.guest}</p>
        )}
      </div>

      {/* Mobile */}
      <div>
        <label className="block font-medium text-slate-700 dark:text-slate-200 mb-1">
          Mobile
        </label>
        <input
          type="text"
          className={inputCls}
          value={newBooking.mobile || ""}
          required
          inputMode="numeric"
          maxLength={10}
          onChange={(e) =>
            setNewBooking({
              ...newBooking,
              mobile: e.target.value.replace(/\D/g, "").slice(0, 10),
            })
          }
          onBlur={() => validateField("mobile")}
        />
        {errors.mobile && (
          <p className="mt-1 text-xs text-rose-500">{errors.mobile}</p>
        )}
      </div>

      {/* Email */}
      <div>
        <label className="block font-medium text-slate-700 dark:text-slate-200 mb-1">
          Email
        </label>
        <input
          type="email"
          className={inputCls}
          value={newBooking.email || ""}
          required
          onChange={(e) =>
            setNewBooking({ ...newBooking, email: e.target.value })
          }
          onBlur={() => validateField("email")}
        />
        {errors.email && (
          <p className="mt-1 text-xs text-rose-500">{errors.email}</p>
        )}
      </div>

      {/* Check-in */}
      <div className="sm:col-span-1">
        <DatePickerInput
          label="Check-in"
          selectedDate={
            newBooking.checkIn ? parseISO(newBooking.checkIn) : null
          }
          onSelect={(date) =>
            setNewBooking({
              ...newBooking,
              checkIn: date ? format(date, "yyyy-MM-dd") : "",
              checkOut:
                newBooking.checkOut &&
                parseISO(newBooking.checkOut) < date
                  ? ""
                  : newBooking.checkOut,
            })
          }
          minDate={startOfDay(new Date())}
        />
      </div>

      {/* Check-out */}
      <div className="sm:col-span-1">
        <DatePickerInput
          label="Check-out"
          selectedDate={
            newBooking.checkOut ? parseISO(newBooking.checkOut) : null
          }
          onSelect={(date) =>
            setNewBooking({
              ...newBooking,
              checkOut: date ? format(date, "yyyy-MM-dd") : "",
            })
          }
          minDate={
            newBooking.checkIn
              ? parseISO(newBooking.checkIn)
              : startOfDay(new Date())
          }
        />
      </div>

      {/* Rate */}
      <div>
        <label className="block font-medium text-slate-700 dark:text-slate-200 mb-1">
          Rate
        </label>
        <input
          type="number"
          className={inputCls}
          value={newBooking.rate ?? ""}
          required
          min="0"
          step="0.01"
          onChange={(e) =>
            setNewBooking({ ...newBooking, rate: e.target.value })
          }
          onBlur={() => validateField("rate")}
        />
        {errors.rate && (
          <p className="mt-1 text-xs text-rose-500">{errors.rate}</p>
        )}
      </div>

      {/* Room Type */}
      <div>
        <label className="block font-medium text-slate-700 dark:text-slate-200 mb-1">
          Room Type
        </label>
        <input
          type="text"
          className={inputCls}
          value={newBooking.roomType || ""}
          onChange={(e) =>
            setNewBooking({ ...newBooking, roomType: e.target.value })
          }
        />
      </div>

      {/* Room Name */}
      <div>
        <label className="block font-medium text-slate-700 dark:text-slate-200 mb-1">
          Room Name
        </label>
        <input
          type="text"
          className={inputCls}
          value={newBooking.roomName || ""}
          onChange={(e) =>
            setNewBooking({ ...newBooking, roomName: e.target.value })
          }
        />
      </div>

      {/* Status */}
      <div>
        <label className="block font-medium text-slate-700 dark:text-slate-200 mb-1">
          Status
        </label>
        <select
          className={[inputCls, "appearance-none"].join(" ")}
          value={newBooking.status || ""}
          onChange={(e) =>
            setNewBooking({ ...newBooking, status: e.target.value })
          }
        >
          <option value="">Select Status</option>
          <option value="pending">Pending</option>
          <option value="confirmed">Confirmed</option>
          <option value="checked-in">Checked-in</option>
          <option value="checked-out">Checked-out</option>
        </select>
      </div>
    </>
  );
}
