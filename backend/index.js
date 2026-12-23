require("dotenv").config();
const express = require("express");
const http = require("http");
const cors = require("cors");
const connectDB = require("./config/db");
const { connectRedis } = require("./config/redis");
const initializeSocket = require("./sockets");
const User = require("./models/User");
const Conversation = require("./models/Conversation");
const Message = require("./models/Message");

const app = express();
const server = http.createServer(app);

app.use(cors({ origin: process.env.CLIENT_URL || "http://localhost:5173" }));
app.use(express.json({ limit: "100kb" }));
app.get("/api/health", (req, res) => res.json({ status: "ok" }));
app.use("/api/auth", require("./routes/authRoutes"));
app.use("/api/users", require("./routes/userRoutes"));
app.use("/api/conversations", require("./routes/conversationRoutes"));
app.use("/api/messages", require("./routes/messageRoutes"));
app.use("/api/groups", require("./routes/groupRoutes"));
app.use((req, res) => res.status(404).json({ message: "Route not found" }));
app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  const status = error.status >= 400 && error.status < 500 ? error.status : 500;
  if (status === 500) console.error(error);
  res.status(status).json({ message: status === 500 ? "Server error" : error.message });
});

async function start() {
  if (!process.env.JWT_SECRET || !process.env.MONGO_URI) throw new Error("Set JWT_SECRET and MONGO_URI in backend/.env");
  await connectDB();
  await connectRedis();
  await Promise.all([User.init(), Conversation.init(), Message.init()]);
  app.set("io", await initializeSocket(server));
  server.listen(process.env.PORT || 5000, () => console.log("Server running on port " + (process.env.PORT || 5000)));
}

start().catch((error) => { console.error(error); process.exit(1); });
