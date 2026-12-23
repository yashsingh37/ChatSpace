const { createClient } = require("redis");

const redisClient = createClient({
  url: process.env.REDIS_URL || "redis://127.0.0.1:6379",
});

redisClient.on("error", (error) => console.error("Redis:", error));

async function connectRedis() {
  await redisClient.connect();
  console.log("Redis connected successfully");
}

module.exports = { redisClient, connectRedis };
