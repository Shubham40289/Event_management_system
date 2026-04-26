import { defineConfig } from "vite";
import { resolve } from "node:path";

export default defineConfig({
  server: {
    port: 5173,
    proxy: {
      "/api": "http://localhost:8787"
    }
  },
  build: {
    rollupOptions: {
      input: {
        home: resolve(__dirname, "index.html"),
        events: resolve(__dirname, "events.html"),
        details: resolve(__dirname, "event-details.html"),
        seats: resolve(__dirname, "seats.html"),
        checkout: resolve(__dirname, "checkout.html"),
        confirmation: resolve(__dirname, "confirmation.html"),
        admin: resolve(__dirname, "admin.html")
      }
    }
  }
});
