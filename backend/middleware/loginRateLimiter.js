const { createHash } = require("crypto");
const { redisClient } = require("../config/redis");

module.exports = async function loginRateLimiter(req, res, next) {
  try {
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const hash = createHash("sha256").update(req.ip + ":" + email).digest("hex");
    const key = "chatspace:login:" + hash;
    const ipKey = "chatspace:login:ip:" + createHash("sha256").update(req.ip).digest("hex");
    const [count, , ipCount] = await redisClient.multi()
      .incr(key).expire(key, 60, "NX")
      .incr(ipKey).expire(ipKey, 60, "NX")
      .exec();
    if (count > 5 || ipCount > 30) {
      const ttl = await redisClient.ttl(count > 5 ? key : ipKey);
      res.set("Retry-After", String(Math.max(ttl, 1)));
      return res.status(429).json({ message: "Too many login attempts. Try again shortly." });
    }
    next();
  } catch (error) {
    res.status(503).json({ message: "Login temporarily unavailable" });
  }
};
