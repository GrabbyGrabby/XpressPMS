// src/lib/store.js

// Read from localStorage
export function read(key, fallback = null) {
  try {
    const data = localStorage.getItem(key);
    return data ? JSON.parse(data) : fallback;
  } catch (err) {
    console.error("Error reading from localStorage:", err);
    return fallback;
  }
}

// Write to localStorage
export function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.error("Error writing to localStorage:", err);
  }
}
