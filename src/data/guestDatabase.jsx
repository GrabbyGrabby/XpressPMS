// src/data/guestDatabase.jsx
import { read, write } from "../lib/store";

const KEY = "guests";

// 🔹 Get all guests
export function getAllGuests() {
  return read(KEY, []);
}

// 🔹 Add a new guest
export function addGuest(guest) {
  const guests = getAllGuests();
  const newGuest = { id: Date.now(), ...guest };
  guests.push(newGuest);
  write(KEY, guests);
  return newGuest;
}

// 🔹 Get guest by ID
export function getGuestById(id) {
  return getAllGuests().find((g) => g.id === id);
}

// 🔹 Get guest by Email
export function getGuestByEmail(email) {
  if (!email) return null;
  return getAllGuests().find(
    (g) => g.email?.toLowerCase() === email.toLowerCase()
  );
}

// 🔹 Get guest by Mobile
export function getGuestByMobile(mobile) {
  if (!mobile) return null;
  return getAllGuests().find((g) => g.mobile === mobile);
}

// 🔹 Update guest details
export function updateGuest(id, updates) {
  const guests = getAllGuests();
  const idx = guests.findIndex((g) => g.id === id);
  if (idx !== -1) {
    guests[idx] = { ...guests[idx], ...updates };
    write(KEY, guests);
    return guests[idx];
  }
  return null;
}

// 🔹 Delete guest
export function deleteGuest(id) {
  let guests = getAllGuests();
  guests = guests.filter((g) => g.id !== id);
  write(KEY, guests);
}
