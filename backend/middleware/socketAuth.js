const jwt = require("jsonwebtoken");
const User = require("../models/User");

module.exports = async function socketAuth(socket, next) {
  try {
    const payload = jwt.verify(socket.handshake.auth.token, process.env.JWT_SECRET, { algorithms: ["HS256"] });
    const user = await User.exists({ _id: payload.userId });
    if (!user) throw new Error("User not found");
    socket.data.userId = String(payload.userId);
    socket.data.tokenExpiresAt = payload.exp * 1000;
    next();
  } catch (error) {
    next(new Error("Invalid or expired token"));
  }
};
