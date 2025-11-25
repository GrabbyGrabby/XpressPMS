import { addDays } from "date-fns";

// ------------------ ROOMS ------------------
const defaultRooms = [
  { id: "101", name: "Deluxe Room 101", type: "Deluxe" },
  { id: "102", name: "Suite 102", type: "Suite" },
  { id: "103", name: "Executive 103", type: "Executive" },
  { id: "104", name: "Penthouse 104", type: "Luxury" },
  { id: "105", name: "Family Room 105", type: "Family" },
];

// ------------------ SEED DB ------------------
function seedDB() {
  return {
    rooms: defaultRooms,
    reservations: [
      {
        id: "r1",
        guestName: "John Doe",
        roomId: "101",
        checkIn: new Date().toISOString(),
        checkOut: addDays(new Date(), 2).toISOString(),
        status: "confirmed",
      },
    ],
    guests: [],
  };
}

// ------------------ DB FUNCTIONS ------------------
export function dbGet() {
  let db = JSON.parse(localStorage.getItem("db"));

  if (!db) {
    db = seedDB();
    localStorage.setItem("db", JSON.stringify(db));
  } else {
    db.rooms = defaultRooms;
    localStorage.setItem("db", JSON.stringify(db));
  }

  return db;
}

export function dbSet(db) {
  localStorage.setItem("db", JSON.stringify(db));
}

export function dbReset() {
  const fresh = seedDB();
  localStorage.setItem("db", JSON.stringify(fresh));
  return fresh;
}

// ------------------ GUESTS ------------------
export function addGuest(guest) {
  const db = dbGet();
  const newGuest = {
    id: `g${Date.now()}`,
    ...guest,
  };
  db.guests.push(newGuest);
  dbSet(db);
  return newGuest;
}

export function getGuestByEmail(email) {
  const db = dbGet();
  return db.guests.find((g) => g.email === email);
}

// ------------------ RESERVATIONS ------------------
export function addReservation(reservation) {
  const db = dbGet();
  const newReservation = { ...reservation, id: `r${Date.now()}` };
  db.reservations.push(newReservation);
  dbSet(db);
  window.dispatchEvent(new Event("storage"));
  return newReservation;
}

export function updateReservation(id, updates) {
  const db = dbGet();
  const index = db.reservations.findIndex((r) => r.id === id);
  if (index !== -1) {
    db.reservations[index] = { ...db.reservations[index], ...updates };
    dbSet(db);
    window.dispatchEvent(new Event("storage"));
  }
}

export function deleteReservation(id) {
  const db = dbGet();
  db.reservations = db.reservations.filter((r) => r.id !== id);
  dbSet(db);
  window.dispatchEvent(new Event("storage"));
}

// ------------------ KPIS ------------------
export function getKpis() {
  const db = dbGet();
  const today = new Date();

  const arrivals = db.reservations.filter((r) =>
    r.checkIn.startsWith(today.toISOString().slice(0, 10))
  ).length;

  const departures = db.reservations.filter((r) =>
    r.checkOut.startsWith(today.toISOString().slice(0, 10))
  ).length;

  const inHouse = db.reservations.filter((r) => r.status === "confirmed").length;

  // 7-day occupancy trend (mocked)
  const occupancyTrend = Array.from({ length: 7 }).map((_, i) => ({
    day: addDays(today, i - 6),
    occupancyRate: Math.floor(Math.random() * 100), // random %
  }));

  return { arrivals, departures, inHouse, occupancyTrend };
}

// ------------------ MOCK LISTS FOR PAGES ------------------
export const arrivals = [
  { id: 1, name: "Mr. Akash Sawant", room: "RSN240", type: "Double Deluxe", date: "04 Mar" },
  { id: 2, name: "Ms. Priya Rao", room: "RSN241", type: "Single Deluxe", date: "04 Mar" },
  { id: 3, name: "Mr. Rajesh Kumar", room: "RSN242", type: "Suite", date: "04 Mar" },
];

export const departures = [
  { id: 4, name: "Mr. Rohan Patil", room: "RSN220", type: "Suite", date: "04 Mar" },
  { id: 5, name: "Ms. Sneha Kulkarni", room: "RSN221", type: "Double Deluxe", date: "04 Mar" },
];
