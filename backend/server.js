const express = require("express");
const cors = require("cors");
require("dotenv").config();

const pool = require("./db");

const userRoutes = require("./routes/users");
const commentRoutes = require("./routes/comments");
const friendshipRoutes = require("./routes/friendships");
const likeRoutes = require("./routes/likes");
const notificationRoutes = require("./routes/notifications");
const postRoutes = require("./routes/posts");

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

app.use("/api/users", userRoutes);
app.use("/api/comments", commentRoutes);
app.use("/api/friendships", friendshipRoutes);
app.use("/api/likes", likeRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/posts", postRoutes);

app.get("/", (req, res) => {
  res.json({ message: "Social Media API is running" });
});

app.get("/api/db-test", async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT CURRENT_USER AS db_user, CURRENT_DATABASE() AS db_name, NOW() AS current_time",
    );

    res.json({
      message: "PostgreSQL connected successfully",
      currentTime: result.rows[0].current_time,
      dbUser: result.rows[0].db_user,
      dbName: result.rows[0].db_name,
    });
  } catch (error) {
    console.error("Database connection error:", error.message);

    res.status(500).json({
      message: "Database connection failed",
    });
  }
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
