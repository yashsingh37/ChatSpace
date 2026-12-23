const Conversation = require("../models/Conversation");

const userRooms = (participants) => [...new Set(participants.map((id) => "user:" + String(id)))];

async function notifyContacts(io, userId) {
  if (!io) return;
  const participants = await Conversation.distinct("participants", { participants: userId });
  io.to(userRooms([...participants, userId])).emit("conversationUpdated", { userId: String(userId) });
}

module.exports = { userRooms, notifyContacts };
