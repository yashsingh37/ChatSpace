const { sendMessage, editMessage } = require("../services/messageService");

module.exports = function messageSocket(io, socket) {
  socket.on("sendMessage", async (data, callback) => {
    const reply = typeof callback === "function" ? callback : () => {};
    try {
      const message = await sendMessage(io, socket.data.userId, data);
      reply({ success: true, message });
    } catch (error) {
      if (!error.status) console.error(error);
      reply({ success: false, message: error.status ? error.message : "Unable to send message" });
    }
  });
  socket.on("editMessage", async (data, callback) => {
    const reply = typeof callback === "function" ? callback : () => {};
    try {
      const message = await editMessage(io, socket.data.userId, data);
      reply({ success: true, message });
    } catch (error) {
      if (!error.status) console.error(error);
      reply({ success: false, message: error.status ? error.message : "Unable to edit message" });
    }
  });
};
