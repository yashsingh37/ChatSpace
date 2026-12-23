const mongoose = require("mongoose");
const { redisClient } = require("../config/redis");
const User = require("../models/User");
const Conversation = require("../models/Conversation");
const { userRooms } = require("../services/rooms");
const presenceKey = (userId) => "presence:v2:" + userId;

async function broadcastPresence(io, userId, online, lastSeen = null) {
  const participants = await Conversation.distinct("participants", { participants: userId });
  io.to(userRooms([...participants, userId])).emit("presenceUpdate", { userId, online, lastSeen });
}

module.exports = function presenceSocket(io, socket) {
  const userId = socket.data.userId;
  const key = presenceKey(userId);
  let work = Promise.resolve();
  function schedule(task) { work = work.then(task).catch(console.error); }
  async function refresh() {
    const now = Date.now();
    await redisClient.multi().zRemRangeByScore(key, "-inf", now)
      .zAdd(key, { score: now + 45000, value: socket.id }).expire(key, 60).exec();
  }
  schedule(async () => {
    await refresh();
    await broadcastPresence(io, userId, true);
  });
  const heartbeat = setInterval(() => schedule(refresh), 15000);
  socket.on("getPresence", async (targetId, callback) => {
    const reply = typeof callback === "function" ? callback : () => {};
    try {
      if (typeof targetId !== "string" || !mongoose.isValidObjectId(targetId)) return reply({ success: false });
      if (targetId !== userId && !await Conversation.exists({ participants: { $all: [userId, targetId] } })) return reply({ success: false });
      const [, count] = await redisClient.multi()
        .zRemRangeByScore(presenceKey(targetId), "-inf", Date.now())
        .zCard(presenceKey(targetId)).exec();
      const user = await User.findById(targetId).select("lastSeen");
      reply({ success: true, userId: targetId, online: count > 0, lastSeen: user?.lastSeen || null });
    } catch (error) {
      reply({ success: false });
    }
  });
  socket.on("disconnect", () => {
    clearInterval(heartbeat);
    schedule(async () => {
      const [, , count] = await redisClient.multi().zRem(key, socket.id)
        .zRemRangeByScore(key, "-inf", Date.now()).zCard(key).exec();
      if (!count) {
        const lastSeen = new Date();
        await User.findByIdAndUpdate(userId, { lastSeen });
        await broadcastPresence(io, userId, false, lastSeen);
      }
    });
  });
};
