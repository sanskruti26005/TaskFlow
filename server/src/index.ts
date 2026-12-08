
import dotenv from "dotenv";
dotenv.config();

import http from "http";
import app from "./app.js";
import connectDB from "./config/db.js";
import initializeSocket from "./socket.js";

const PORT = process.env.PORT || 5000;

const startServer = async (): Promise<void> => {
  try {
    await connectDB();

    const server = http.createServer(app);

    const io = initializeSocket(server);
    app.set("io", io);

    server.listen(PORT, () => {
      console.log(`TaskFlow server running on port ${PORT}`);
      console.log("Socket.io server initialized");
    });
  } catch (error) {
    console.error("Failed to start server:", error);
    process.exit(1);
  }
};

startServer();
