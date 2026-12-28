import type { Server } from "node:http";
import { defineConfig } from "vitest/config";
import { attachGameServer } from "./server/attach";

export default defineConfig({
  plugins: [
    {
      // Saat development, server game menumpang di server Vite. Jadi cukup satu perintah: npm run dev.
      name: "sanggom-server",
      configureServer(server) {
        if (server.httpServer) attachGameServer(server.httpServer as Server);
      },
    },
  ],
  server: {
    port: 5173,
    // Supaya bisa dibuka dari HP di Wi-Fi yang sama.
    host: true,
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
  },
});
