// src/config/api.js
export const API_BASE = "/api"; // Vite proxy

export const API_CREDENTIALS = {
  ApiUser: import.meta.env.VITE_PMS_API_USER ?? "pmsuser",
  ApiPass: import.meta.env.VITE_PMS_API_PASS ?? "pms@123",
};
