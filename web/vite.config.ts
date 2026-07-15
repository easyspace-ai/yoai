import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./"),
    },
  },
  optimizeDeps: {
    include: ["radix-ui"],
  },
  server: {
    port: 37429,
    fs: {
      allow: [
        // Project root
        path.resolve(__dirname, "."),
        // Workspace packages
        path.resolve(__dirname, "../packages"),
      ],
    },
    proxy: {
      "/api": "http://localhost:38430",
      "/ws": {
        target: "ws://localhost:38430",
        ws: true,
      },
    },
  },
});
