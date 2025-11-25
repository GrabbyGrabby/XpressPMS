import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    host: true, // 👈 allows LAN access (0.0.0.0)
    port: 5173, // optional, default is 5173
    open: true, // 👈 auto opens browser
    proxy: {
      "/api": {
        target: "https://membership.xpresshotelpos.com",
        changeOrigin: true,
        secure: false, // set false if backend uses self-signed SSL
        rewrite: (path) => path.replace(/^\/api/, "/cloudpms"),
      },
    },
  },
});
