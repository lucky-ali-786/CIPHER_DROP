import Redis from "ioredis";

// Centralized Redis connection instance specifically configured for BullMQ
export const connection = new Redis({
  username: "default",
  password: process.env.REDIS_PASSWORD,
  host: process.env.REDIS_HOST || "redis-15744.c278.us-east-1-4.ec2.cloud.redislabs.com",
  port: process.env.REDIS_PORT ? Number(process.env.REDIS_PORT) : 15744,
  maxRetriesPerRequest: null, 
});

// Production best practice: Catch connection errors so they don't crash your Node process
connection.on("connect", () => {
  console.log("✅ Redis/BullMQ Queue Connected");
});

connection.on("error", (error) => {
  console.error("❌ Redis Connection Error:", error.message);
});