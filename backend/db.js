const { Pool } = require("pg");
const fs = require("node:fs");

const useSSL = process.env.DB_SSL === "true";

if (useSSL && !process.env.DB_SSL_CA_PATH) {
  throw new Error("DB_SSL_CA_PATH is required when DB_SSL is enabled.");
}

if (process.env.NODE_ENV === "production" && !useSSL) {
  throw new Error("SSL is required for production database connections.");
}

const pool = new Pool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  max: 5,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
  ssl: useSSL
    ? {
        ca: fs.readFileSync(process.env.DB_SSL_CA_PATH, "utf8"),
        rejectUnauthorized: true,
      }
    : false,
});

pool.on("error", (error) => {
  console.error("Database pool error:", error.message);
});

module.exports = pool;
