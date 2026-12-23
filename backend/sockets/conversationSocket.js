const mongoose = require("mongoose");
const { findConversation } = require("../services/messageService");

module.exports = function conversationSocket(socket) {
  socket.on("joinConversation", async (conversationId, callback) => {
    const reply = typeof callback === "function" ? callback : () => {};
    try {
      const conversation = await findConversation(conversationId, socket.data.userId);
      await socket.join("conversation:" + conversation._id);
      reply({ success: true });
    } catch (error) {
      reply({ success: false, message: error.status ? error.message : "Unable to join conversation" });
    }
  });
  socket.on("leaveConversation", (conversationId) => {
    if (typeof conversationId === "string" && mongoose.isValidObjectId(conversationId)) {
      socket.leave("conversation:" + conversationId);
    }
  });
};
