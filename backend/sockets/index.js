const { Server } = require("socket.io");
const { createAdapter } = require("@socket.io/redis-adapter");
const { redisClient } = require("../config/redis");
const socketAuth = require("../middleware/socketAuth");
const conversationSocket = require("./conversationSocket");
const messageSocket = require("./messageSocket");
const presenceSocket = require("./presenceSocket");
const typingSocket = require("./typingSocket");
const receiptSocket = require("./receiptSocket");

module.exports = async function initializeSocket(server) {
  const origin = process.env.CLIENT_URL || "http://localhost:5173";
  const io = new Server(server, {
    cors: { origin, methods: ["GET", "POST"] },
    transports: ["websocket"],
    allowRequest: (req, callback) => callback(null, !req.headers.origin || req.headers.origin === origin),
  });
  const pubClient = redisClient.duplicate();
  const subClient = redisClient.duplicate();
  pubClient.on("error", console.error);
  subClient.on("error", console.error);
  await Promise.all([pubClient.connect(), subClient.connect()]);
  io.adapter(createAdapter(pubClient, subClient));
  io.use(socketAuth);
  io.on("connection", (socket) => {
    console.log("User connected:", socket.data.userId);
    socket.join("user:" + socket.data.userId);
    const expiry = setTimeout(() => socket.disconnect(true), Math.max(0, socket.data.tokenExpiresAt - Date.now()));
    conversationSocket(socket);
    messageSocket(io, socket);
    presenceSocket(io, socket);
    typingSocket(socket);
    receiptSocket(io, socket);
    socket.on("disconnect", () => {
      clearTimeout(expiry);
      console.log("User disconnected:", socket.data.userId);
    });
  });
  return io;
};
