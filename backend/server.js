const express = require("express");
const cors = require("cors");
const { rateLimit } = require("express-rate-limit");
require("dotenv").config();

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.trim().length < 32) {
  console.error(
    "Configuration error: JWT_SECRET must contain at least 32 characters.",
  );

  process.exit(1);
}

const pool = require("./db");

const authRoutes = require("./routes/authRoutes");
const userRoutes = require("./routes/userRoutes");
const postRoutes = require("./routes/postRoutes");
const commentRoutes = require("./routes/commentRoutes");
const likeRoutes = require("./routes/likeRoutes");
const friendshipRoutes = require("./routes/friendshipRoutes");
const notificationRoutes = require("./routes/notificationRoutes");
const reportRoutes = require("./routes/reportRoutes");

const app = express();
const PORT = process.env.PORT || 5000;

const allowedOrigins = (
  process.env.CORS_ORIGIN || "http://localhost:5173,http://127.0.0.1:5173"
)
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      // Allow non-browser clients.
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
  }),
);

app.use(express.json());

// Basic authentication protection for public deployment.
if (process.env.NODE_ENV === "production") {
  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 100,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: {
      message: "Too many authentication requests. Please try again later.",
    },
  });

  app.post("/api/auth/login", authLimiter);
  app.post("/api/auth/register", authLimiter);
}

app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/comments", commentRoutes);
app.use("/api/friendships", friendshipRoutes);
app.use("/api/likes", likeRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/posts", postRoutes);
app.use("/api/reports", reportRoutes);

app.get("/", (req, res) => {
  res.json({ message: "Social Media API is running" });
});

app.get("/api/db-test", async (req, res) => {
  // Development and test diagnostics only.
  if (process.env.NODE_ENV === "production") {
    return res.status(404).json({
      message: "Not found",
    });
  }

  try {
    const result = await pool.query(
      "SELECT CURRENT_USER AS db_user, CURRENT_DATABASE() AS db_name, NOW() AS current_time",
    );

    return res.json({
      message: "PostgreSQL connected successfully",
      currentTime: result.rows[0].current_time,
      dbUser: result.rows[0].db_user,
      dbName: result.rows[0].db_name,
    });
  } catch (error) {
    console.error("Database connection error:", error.message);

    return res.status(500).json({
      message: "Database connection failed",
    });
  }
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
