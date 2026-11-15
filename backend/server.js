const express = require("express");
const cors = require("cors");
require("dotenv").config();

const pool = require("./db");

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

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
