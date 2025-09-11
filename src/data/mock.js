// src/data/mock.js
import { addDays, formatISO, startOfDay } from "date-fns";
import { v4 as uuid } from "uuid";

const today = startOfDay(new Date());
const DB_KEY = "novaStayDB";

// ---------- Default Data ----------
export const rooms = [
  { id: "V101", name: "V101", type: "4 ICR Villa", status: "Clean" },
  { id: "V102", name: "V102", type: "4 ICR Villa", status: "Dirty" },
  { id: "3011", name: "3011", type: "Deluxe King Room", status: "Maintenance" },
  { id: "11", name: "11", type: "Double Deluxe", status: "Clean" },
  { id: "MIN1", name: "Mint-01", type: "Mint Room", status: "Clean" },
];

export const guests = [
  { id: "G1", name: "Mr. Akash Sawant", phone: "+91-99999", tags: ["VIP"] },
  { id: "G2", name: "Mr. ABC", phone: "+91-88888", tags: [] },
];

export const reservations = [
  {
    id: "RSN240",
    guest: "Mr. Akash Sawant",
    guestId: "G1",
    roomType: "Double Deluxe",
    roomId: "11",
    source: "Direct",
    adults: 2,
    children: 0,
    checkIn: formatISO(today, { representation: "date" }),
    checkOut: formatISO(addDays(today, 1), { representation: "date" }),
    status: "Due In",
    color: "#e879f9",
  },
  {
    id: "RSN300",
    guest: "Mr. ABC",
    guestId: "G2",
    roomType: "Double Deluxe",
    roomId: "3011",
    source: "OTA",
    adults: 2,
    children: 1,
    checkIn: formatISO(addDays(today, 1), { representation: "date" }),
    checkOut: formatISO(addDays(today, 3), { representation: "date" }),
    status: "Reserved",
    color: "#60a5fa",
  },
];

// ---------- Internal Helpers ----------
function ensure() {
  const raw = localStorage.getItem(DB_KEY);
  if (!raw) {
    localStorage.setItem(
      DB_KEY,
      JSON.stringify({ rooms, reservations, guests })
    );
  }
  return JSON.parse(localStorage.getItem(DB_KEY));
}

export function dbGet() {
  return ensure();
}

export function dbSet(next) {
  localStorage.setItem(DB_KEY, JSON.stringify(next));
  window.dispatchEvent(new Event("storage"));
}

// ---------- Reservation Actions ----------
export function addReservation(r) {
  const db = ensure();
  const newRes = { id: uuid(), ...r };
  db.reservations.push(newRes);
  dbSet(db);

  // audit log
  const a = JSON.parse(localStorage.getItem("ns:audit") || "[]");
  a.unshift({ action: `Added reservation ${newRes.id}`, by: "System", at: Date.now() });
  localStorage.setItem("ns:audit", JSON.stringify(a.slice(0, 50)));

  return newRes;
}

export function updateReservation(id, patch) {
  const db = ensure();
  db.reservations = db.reservations.map((x) =>
    x.id === id ? { ...x, ...patch } : x
  );
  dbSet(db);

  const a = JSON.parse(localStorage.getItem("ns:audit") || "[]");
  a.unshift({ action: `Updated reservation ${id}`, by: "System", at: Date.now() });
  localStorage.setItem("ns:audit", JSON.stringify(a.slice(0, 50)));
}

export function deleteReservation(id) {
  const db = ensure();
  db.reservations = db.reservations.filter((r) => r.id !== id);
  dbSet(db);

  const a = JSON.parse(localStorage.getItem("ns:audit") || "[]");
  a.unshift({ action: `Deleted reservation ${id}`, by: "System", at: Date.now() });
  localStorage.setItem("ns:audit", JSON.stringify(a.slice(0, 50)));
}

// ---------- KPI Generator ----------
export function getKpis() {
  const db = ensure();
  const todayStr = formatISO(today, { representation: "date" });

  const arrivals = db.reservations.filter((r) => r.checkIn === todayStr).length;
  const departures = db.reservations.filter((r) => r.checkOut === todayStr).length;
  const inHouse = db.reservations.filter(
    (r) => r.checkIn <= todayStr && r.checkOut > todayStr
  ).length;

  return { arrivals, departures, inHouse, reserved: db.reservations.length };
}
