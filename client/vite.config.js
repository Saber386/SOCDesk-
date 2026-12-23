import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// The API only allows CORS from CLIENT_URL (localhost:5173), so fail if the port is taken.
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, strictPort: true },
});
