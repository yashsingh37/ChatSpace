const mongoose = require("mongoose");
const Message = require("../models/Message");
const { findConversation } = require("../services/messageService");
const { userRooms } = require("../services/rooms");

module.exports = function receiptSocket(io, socket) {
  async function updateReceipt(messageId, status, callback) {
    const reply = typeof callback === "function" ? callback : () => {};
    try {
      if (typeof messageId !== "string" || !mongoose.isValidObjectId(messageId)) throw new Error("Invalid ID");
      const message = await Message.findById(messageId).select("conversationId sender");
      if (!message || String(message.sender) === socket.data.userId) throw new Error("Invalid receipt");
      const conversation = await findConversation(String(message.conversationId), socket.data.userId);
      const fields = { deliveredTo: socket.data.userId };
      if (status === "read") fields.readBy = socket.data.userId;
      const result = await Message.updateOne({ _id: messageId }, { $addToSet: fields });
      if (result.modifiedCount) io.to(userRooms(conversation.participants)).emit("messageReceipt", {
        messageId, conversationId: message.conversationId, userId: socket.data.userId, status,
      });
      reply({ success: true });
    } catch (error) {
      reply({ success: false, message: "Receipt update failed" });
    }
  }
  socket.on("messageDelivered", (id, callback) => updateReceipt(id, "delivered", callback));
  socket.on("messageRead", (id, callback) => updateReceipt(id, "read", callback));
};
