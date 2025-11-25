// src/Context/UserContext.jsx
import React, { createContext, useContext, useEffect, useState } from "react";

const UserContext = createContext({
  user: null,
  ready: false,
  login: () => {},
  logout: () => {},
});

function normalizeUser(raw) {
  if (!raw) return null;
  const toNum = (v) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  };
  // Accept many possible incoming key names and normalize
  const userId =
    toNum(raw.userId) ?? toNum(raw.UserId) ?? toNum(raw.user_id) ?? toNum(raw.userid);
  const hotelId =
    toNum(raw.hotelId) ??
    toNum(raw.HotelId) ??
    toNum(raw.hotel_id) ??
    toNum(raw.HotelID) ??
    toNum(raw.hotelid);

  return {
    userId,
    hotelId,
    name: raw.name ?? raw.UserName ?? "",
    token: raw.token ?? raw.Token ?? null,
    company: raw.company ?? null,
    year: raw.year ?? null,
  };
}

export function UserProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const stored = localStorage.getItem("user");
      if (stored) setUser(normalizeUser(JSON.parse(stored)));
    } finally {
      setReady(true);
    }
  }, []);

  const login = (userData) => {
    const normalized = normalizeUser(userData);
    setUser(normalized);
    localStorage.setItem("user", JSON.stringify(normalized));
  };

  const logout = () => {
    setUser(null);
    localStorage.removeItem("user");
  };

  return (
    <UserContext.Provider value={{ user, ready, login, logout }}>
      {children}
    </UserContext.Provider>
  );
}

export function useUser() {
  return useContext(UserContext);
}
