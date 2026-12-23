
import "dotenv/config";

import app from "./app.js";
import { connectDatabase, disconnectDatabase } from "./config/database.js";

const PORT = process.env.PORT || 5000;
// Only this machine can connect unless HOST says otherwise.
const HOST = process.env.HOST || "127.0.0.1";

async function startServer() {
  await connectDatabase();

  const server = app.listen(PORT, HOST, () => {
    console.log(`SOCDesk API running at http://localhost:${PORT}`);
  });

  const shutdown = async (signal) => {
    console.log(`${signal} received. Shutting down SOCDesk...`);

    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}

startServer().catch((error) => {
  console.error("Failed to start SOCDesk:", error);
  process.exit(1);
});
