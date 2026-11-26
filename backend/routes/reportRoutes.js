const express = require("express");

const pool = require("../db");
const Q = require("../db/queries");
const requireAuth = require("../middleware/authMiddleware");

const { parseLimit } = require("../utils/validation");

const router = express.Router();

// All report routes require authentication.
router.use(requireAuth);

// GET /api/reports/top-posts?limit=20
router.get("/top-posts", async (req, res) => {
  try {
    const limit = parseLimit(req.query.limit);

    if (limit === null) {
      return res.status(400).json({
        message: "Invalid limit",
      });
    }

    const result = await pool.query(Q.reports.topPosts, [limit]);

    return res.json({
      posts: result.rows,
    });
  } catch (error) {
    console.error("Retrieve top posts report error:", error);

    return res.status(500).json({
      message: "Failed to retrieve top posts report",
    });
  }
});

// GET /api/reports/active-users?limit=20
router.get("/active-users", async (req, res) => {
  try {
    const limit = parseLimit(req.query.limit);

    if (limit === null) {
      return res.status(400).json({
        message: "Invalid limit",
      });
    }

    const result = await pool.query(Q.reports.mostActiveUsers, [limit]);

    return res.json({
      users: result.rows,
    });
  } catch (error) {
    console.error("Retrieve active users report error:", error);

    return res.status(500).json({
      message: "Failed to retrieve active users report",
    });
  }
});

// GET /api/reports/users-without-posts
router.get("/users-without-posts", async (req, res) => {
  try {
    const result = await pool.query(Q.reports.usersWithoutPosts);

    return res.json({
      users: result.rows,
    });
  } catch (error) {
    console.error("Retrieve users without posts report error:", error);

    return res.status(500).json({
      message: "Failed to retrieve users without posts report",
    });
  }
});

module.exports = router;
