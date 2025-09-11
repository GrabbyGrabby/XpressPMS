import { useMemo, useState, useRef, useEffect } from "react";
import {
  addDays,
  format,
  startOfDay,
  parseISO,
  differenceInCalendarDays,
} from "date-fns";
import { useNavigate } from "react-router-dom";
// guest DB functions
import { addGuest, getGuestByEmail } from "../data/guestDatabase";

import {
  dbGet,
  updateReservation,
  addReservation,
  deleteReservation,
} from "../data/mock";

export default function StayGrid() {
  const [start] = useState(startOfDay(new Date()));
  const days = Array.from({ length: 21 }).map((_, i) => addDays(start, i));
  const db = dbGet();
  const gridRef = useRef(null);
  const [dragging, setDragging] = useState(null);
  const [selectedReservation, setSelectedReservation] = useState(null);
  const [hoverGuest, setHoverGuest] = useState(null);
  const [newBooking, setNewBooking] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);

  const navigate = useNavigate();

  useEffect(() => {
    const el = gridRef.current?.querySelector("thead th[data-day]");
    if (el) {
      gridRef.current.dayWidth = el.getBoundingClientRect().width;
    }
  }, []);

  // Assign fixed colors to reservations
  const reservationsWithColor = useMemo(() => {
    const colors = [
      "bg-yellow-400 text-white",
      "bg-blue-500 text-white",
      "bg-red-400 text-white",
      "bg-green-400 text-white",
      "bg-purple-400 text-white",
      "bg-pink-400 text-white",
      "bg-indigo-400 text-white",
    ];

    return db.reservations.map((res, i) => ({
      ...res,
      color: colors[i % colors.length], // fixed color per reservation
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

    const origStart =
      typeof dragging.checkIn === "string"
        ? parseISO(dragging.checkIn)
        : dragging.checkIn;
    const origEnd =
      typeof dragging.checkOut === "string"
        ? parseISO(dragging.checkOut)
        : dragging.checkOut;

    const length = differenceInCalendarDays(origEnd, origStart);
    const newStart = day;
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
      checkIn: format(day, "yyyy-MM-dd"),
      checkOut: format(addDays(day, 1), "yyyy-MM-dd"),
      guest: "",
      mobile: "",
      email: "",
      status: "pending",
      adults: 1,
      children: 0,
      businessSource: "",
      reservationType: "Confirm",
      rate: 0,
      roomType: "",
      rateType: "",
      roomName: "",
      salutation: "Mr.",
    });
  }

  function saveNewBooking() {
    if (!newBooking || !newBooking.guest) return;

    // Save reservation to mock DB
    addReservation(newBooking);

    // Save guest if new (check by email first, then by mobile)
    const email = newBooking.email?.trim();
    const mobile = newBooking.mobile?.trim();

    let existingGuest = null;
    if (email) existingGuest = getGuestByEmail(email);

    // If guest not found by email, try to find by mobile (if guestDatabase has such helper,
    // we try email-only here; fallback: if no email, we'll still add by mobile uniqueness)
    if (!existingGuest) {
      // if no email provided, or no guest with that email, try a safer heuristic:
      // check if getGuestByEmail was able to detect — if not and mobile exists, we'll create guest using mobile uniqueness.
      // (We don't call getGuestByMobile because original guest DB may not expose it.)
      // So: only add guest if no existingGuest and (email || mobile) is present.
      if (mobile && !email) {
        // no email provided, but mobile exists — create guest (avoid duplicate prevention if DB lacks mobile lookup).
        addGuest({
          name: newBooking.guest,
          email: newBooking.email || "",
          mobile: newBooking.mobile || "",
          address: newBooking.address || "",
          idProof: newBooking.idProof || "",
          idNumber: newBooking.idNumber || "",
        });
      } else if (!existingGuest && email) {
        // email present and no existing guest with that email — create guest
        addGuest({
          name: newBooking.guest,
          email: newBooking.email || "",
          mobile: newBooking.mobile || "",
          address: newBooking.address || "",
          idProof: newBooking.idProof || "",
          idNumber: newBooking.idNumber || "",
        });
      }
    }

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

  // Lookup guest info for the selected reservation (if available in guest DB)
  const selectedGuestInfo = useMemo(() => {
    if (!selectedReservation) return null;
    const email = selectedReservation.email?.trim();
    const mobile = selectedReservation.mobile?.trim();
    if (email) {
      const g = getGuestByEmail(email);
      if (g) return g;
    }
    // If no email-match, we can't reliably lookup by mobile (mock DB might not expose it).
    // So return null and use reservation fields instead.
    return null;
  }, [selectedReservation]);

  return (
    <>
      {/* Stay Grid */}
      <div
        className="overflow-auto border rounded-2xl bg-white shadow-sm"
        ref={gridRef}
      >
        <table className="min-w-[1100px] w-full text-sm">
          <thead className="bg-slate-50 sticky top-0 z-10">
            <tr>
              <th className="p-3 text-left w-56 font-semibold text-slate-700">
                Room
              </th>
              {days.map((d) => (
                <th
                  key={d.toISOString()}
                  data-day
                  className="p-2 text-center border-l text-xs font-medium text-slate-600"
                >
                  <div>{format(d, "EEE")}</div>
                  <div>{format(d, "dd MMM")}</div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {db.rooms.map((room) => (
              <tr
                key={room.id}
                className="border-t hover:bg-slate-50 transition-colors"
              >
                <td className="p-3 align-top">
                  <div className="font-medium text-slate-800">{room.name}</div>
                  <div className="text-xs text-slate-500">{room.type}</div>
                </td>
                {days.map((d) => {
                  const key = format(d, "yyyy-MM-dd");
                  const match = grid.get(room.id)?.find((res) => {
                    const checkIn =
                      typeof res.checkIn === "string"
                        ? parseISO(res.checkIn)
                        : res.checkIn;
                    const checkOut =
                      typeof res.checkOut === "string"
                        ? parseISO(res.checkOut)
                        : res.checkOut;
                    return checkIn <= d && checkOut > d;
                  });

                  return (
                    <td
                      key={key}
                      className="h-12 border-l relative align-top"
                      onDragOver={onDragOver}
                      onDrop={(e) => onDrop(e, room.id, d)}
                      onClick={() => !match && handleEmptyClick(room.id, d)}
                    >
                      {match &&
                        (() => {
                          const checkIn =
                            typeof match.checkIn === "string"
                              ? parseISO(match.checkIn)
                              : match.checkIn;
                          const checkOut =
                            typeof match.checkOut === "string"
                              ? parseISO(match.checkOut)
                              : match.checkOut;
                          if (format(checkIn, "yyyy-MM-dd") !== key) return null;

                          const totalDays =
                            differenceInCalendarDays(checkOut, checkIn) + 0.5;

                          const style = {
                            width: `calc(${totalDays * 100}% + ${
                              (totalDays - 1) * 1
                            }px)`,
                          };
                          const statusColor = match.color;

                          return (
                            <div
                              className={`absolute left-1 top-1 bottom-1 rounded-lg flex items-center px-2 gap-2 shadow-lg ${statusColor} cursor-pointer ${
                                dragging?.id === match.id ? "opacity-50" : "opacity-90"
                              }`}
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
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Tooltip */}
      {hoverGuest && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 bg-gray-900 text-white text-sm px-3 py-2 rounded-lg shadow-lg z-50">
          {hoverGuest}
        </div>
      )}

      {/* Guest Detail Card */}
      {selectedReservation && (
        <div className="fixed inset-0 flex justify-center items-center z-50">
          <div
            className="absolute inset-0 bg-black/40"
            onClick={() => setSelectedReservation(null)}
          />
          <div className="relative bg-white rounded-3xl shadow-2xl p-6 w-96 max-w-full animate-fadeIn">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-2xl font-bold">
                {selectedReservation.guest}
              </h2>
              <button
                className="text-gray-500 hover:text-gray-800"
                onClick={() => setSelectedReservation(null)}
              >
                ✕
              </button>
            </div>
            <div className="space-y-3 text-sm">
              <div>
                <strong>Room:</strong>{" "}
                {db.rooms.find((r) => r.id === selectedReservation.roomId)?.name}
              </div>
              <div>
                <strong>Type:</strong>{" "}
                {db.rooms.find((r) => r.id === selectedReservation.roomId)?.type}
              </div>
              <div>
                <strong>Check-in:</strong>{" "}
                {format(parseISO(selectedReservation.checkIn), "dd MMM yyyy")}
              </div>
              <div>
                <strong>Check-out:</strong>{" "}
                {format(parseISO(selectedReservation.checkOut), "dd MMM yyyy")}
              </div>
              <div>
                <strong>Status:</strong> {selectedReservation.status || "N/A"}
              </div>
              <div>
                <strong>Mobile:</strong> {selectedReservation.mobile || "-"}
              </div>
              <div>
                <strong>Email:</strong> {selectedReservation.email || "-"}
              </div>

              {/* Additional guest details from guest DB if available */}
              {selectedGuestInfo && (
                <>
                  <div>
                    <strong>Address:</strong> {selectedGuestInfo.address || "-"}
                  </div>
                  <div>
                    <strong>ID Proof:</strong> {selectedGuestInfo.idProof || "-"}
                  </div>
                  <div>
                    <strong>ID Number:</strong> {selectedGuestInfo.idNumber || "-"}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Common Delete Drop Zone */}
      {dragging && (
        <div
          className="fixed bottom-20 left-1/2 -translate-x-1/2 bg-red-600 text-white px-6 py-3 rounded-2xl shadow-xl cursor-pointer hover:bg-red-700 transition-all animate-fadeIn z-50"
          onDragOver={(e) => e.preventDefault()}
          onDrop={() => confirmDeleteReservation(dragging)}
        >
          🗑 Drop here to Delete
        </div>
      )}

      {/* Delete Confirmation Card */}
      {confirmDelete && (
        <div className="fixed inset-0 flex justify-center items-center z-50">
          <div
            className="absolute inset-0 bg-black/40"
            onClick={() => setConfirmDelete(null)}
          />
          <div className="relative bg-white rounded-2xl shadow-2xl p-6 w-96 animate-fadeIn">
            <h2 className="text-xl font-bold mb-4 text-center">Confirm Delete</h2>
            <p className="text-center mb-6 text-sm text-gray-600">
              Are you sure you want to delete <strong>{confirmDelete.guest}</strong>’s reservation?
            </p>
            <div className="flex justify-center gap-4">
              <button
                className="bg-red-600 text-white px-4 py-2 rounded-lg hover:bg-red-700"
                onClick={handleDeleteConfirmed}
              >
                Delete
              </button>
              <button
                className="bg-gray-300 px-4 py-2 rounded-lg hover:bg-gray-400"
                onClick={() => setConfirmDelete(null)}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Reservation Card */}
      {newBooking && (
        <div className="fixed inset-0 flex justify-center items-center z-50">
          <div
            className="absolute inset-0 bg-black/40"
            onClick={() => setNewBooking(null)}
          />
          
          <div className="relative w-[950px] bg-white rounded-3xl shadow-2xl max-h-[90vh] overflow-y-auto animate-fadeIn">
            <div className="bg-gradient-to-r from-blue-100 to-blue-200 rounded-t-3xl p-6 text-black">
              <h2 className="text-2xl font-bold text-center">Quick Reservation</h2>
            </div>

            <div className="p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
              <div>
                <label className="block font-semibold">Guest Name</label>
                <input
                  type="text"
                  className="w-full border p-2 rounded-lg"
                  value={newBooking.guest}
                  onChange={(e) =>
                    setNewBooking({ ...newBooking, guest: e.target.value })
                  }
                />
              </div>
              <div>
                <label className="block font-semibold">Mobile</label>
                <input
                  type="text"
                  className="w-full border p-2 rounded-lg"
                  value={newBooking.mobile}
                  onChange={(e) =>
                    setNewBooking({ ...newBooking, mobile: e.target.value })
                  }
                />
              </div>
              <div>
                <label className="block font-semibold">Email</label>
                <input
                  type="email"
                  className="w-full border p-2 rounded-lg"
                  value={newBooking.email}
                  onChange={(e) =>
                    setNewBooking({ ...newBooking, email: e.target.value })
                  }
                />
              </div>

              <div>
                <label className="block font-semibold">Check-in</label>
                <input
                  type="datetime-local"
                  className="w-full border p-2 rounded-lg"
                  value={`${newBooking.checkIn}T15:00`}
                  onChange={(e) =>
                    setNewBooking({
                      ...newBooking,
                      checkIn: e.target.value.split("T")[0],
                    })
                  }
                />
              </div>
              <div>
                <label className="block font-semibold">Check-out</label>
                <input
                  type="datetime-local"
                  className="w-full border p-2 rounded-lg"
                  value={`${newBooking.checkOut}T11:00`}
                  onChange={(e) =>
                    setNewBooking({
                      ...newBooking,
                      checkOut: e.target.value.split("T")[0],
                    })
                  }
                />
              </div>
              <div>
                <label className="block font-semibold">Adults</label>
                <input
                  type="number"
                  min="1"
                  className="w-full border p-2 rounded-lg"
                  value={newBooking.adults}
                  onChange={(e) =>
                    setNewBooking({ ...newBooking, adults: e.target.value })
                  }
                />
              </div>

              <div>
                <label className="block font-semibold">Children</label>
                <input
                  type="number"
                  min="0"
                  className="w-full border p-2 rounded-lg"
                  value={newBooking.children}
                  onChange={(e) =>
                    setNewBooking({ ...newBooking, children: e.target.value })
                  }
                />
              </div>
              <div>
                <label className="block font-semibold">Rate (₹)</label>
                <input
                  type="number"
                  min="0"
                  className="w-full border p-2 rounded-lg"
                  value={newBooking.rate}
                  onChange={(e) =>
                    setNewBooking({ ...newBooking, rate: e.target.value })
                  }
                />
              </div>
              <div>
                <label className="block font-semibold">Room Type</label>
                <input
                  type="text"
                  className="w-full border p-2 rounded-lg"
                  value={newBooking.roomType}
                  onChange={(e) =>
                    setNewBooking({ ...newBooking, roomType: e.target.value })
                  }
                />
              </div>
            </div>

            {/* Footer Buttons */}
            <div className="flex justify-between p-6 border-t">
              <button
                className="px-4 py-2 rounded-lg bg-teal-200/40 backdrop-blur-md text-black-800 hover:bg-teal-300/50 transition"
                onClick={() => navigate("/insert")}
              >
                More Options
              </button>
              <div className="space-x-2">
                <button
                  className="bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700"
                  onClick={saveNewBooking}
                >
                  Confirm
                </button>
                <button
                  className="bg-gray-300 px-4 py-2 rounded-lg hover:bg-gray-400"
                  onClick={() => setNewBooking(null)}
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
