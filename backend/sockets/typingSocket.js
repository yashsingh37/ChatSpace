const { randomUUID } = require("crypto");

module.exports = function typingSocket(socket) {
  const timers = new Map();
  function stop(conversationId) {
    const entry = timers.get(conversationId);
    if (!entry) return;
    clearTimeout(entry.timer);
    timers.delete(conversationId);
    socket.to("conversation:" + conversationId).emit("typingUpdate", {
      conversationId, userId: socket.data.userId, typingId: entry.typingId, isTyping: false,
    });
  }
  socket.on("typingStart", (conversationId) => {
    if (typeof conversationId !== "string" || !socket.rooms.has("conversation:" + conversationId)) return;
    const previous = timers.get(conversationId);
    const typingId = previous?.typingId || randomUUID();
    if (previous) clearTimeout(previous.timer);
    socket.to("conversation:" + conversationId).emit("typingUpdate", {
      conversationId, userId: socket.data.userId, typingId, isTyping: true,
    });
    timers.set(conversationId, { typingId, timer: setTimeout(() => stop(conversationId), 3000) });
  });
  socket.on("typingStop", stop);
  socket.on("leaveConversation", stop);
  socket.on("disconnecting", () => {
    for (const conversationId of timers.keys()) stop(conversationId);
  });
};
