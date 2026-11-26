const express = require("express");

const pool = require("../db");
const Q = require("../db/queries");
const requireAuth = require("../middleware/authMiddleware");

const { parseId } = require("../utils/validation");

const router = express.Router();

// All like routes require authentication.
router.use(requireAuth);

// GET /api/likes/:postId
router.get("/:postId", async (req, res) => {
  try {
    const postId = parseId(req.params.postId);

    if (postId === null) {
      return res.status(400).json({
        message: "Invalid post ID",
      });
    }

    const post = await pool.query(Q.posts.details, [postId, req.user.userId]);

    if (post.rowCount === 0) {
      return res.status(404).json({
        message: "Post not found",
      });
    }

    const result = await pool.query(Q.likes.likers, [postId]);

    return res.json({
      likers: result.rows,
    });
  } catch (error) {
    console.error("Retrieve likes error:", error);

    return res.status(500).json({
      message: "Failed to retrieve likes",
    });
  }
});

// POST /api/likes/:postId
router.post("/:postId", async (req, res) => {
  try {
    const postId = parseId(req.params.postId);

    if (postId === null) {
      return res.status(400).json({
        message: "Invalid post ID",
      });
    }

    const result = await pool.query(Q.likes.like, [req.user.userId, postId]);

    if (result.rowCount === 0) {
      return res.json({
        message: "Post already liked",
        liked: true,
        changed: false,
      });
    }

    return res.status(201).json({
      message: "Post liked successfully",
      liked: true,
      changed: true,
    });
  } catch (error) {
    if (error.code === "23503") {
      return res.status(404).json({
        message: "Post or user not found",
      });
    }

    console.error("Like post error:", error);

    return res.status(500).json({
      message: "Failed to like post",
    });
  }
});

// DELETE /api/likes/:postId
router.delete("/:postId", async (req, res) => {
  try {
    const postId = parseId(req.params.postId);

    if (postId === null) {
      return res.status(400).json({
        message: "Invalid post ID",
      });
    }

    const post = await pool.query(Q.posts.details, [postId, req.user.userId]);

    if (post.rowCount === 0) {
      return res.status(404).json({
        message: "Post not found",
      });
    }

    const result = await pool.query(Q.likes.unlike, [req.user.userId, postId]);

    if (result.rowCount === 0) {
      return res.json({
        message: "Post already unliked",
        liked: false,
        changed: false,
      });
    }

    return res.json({
      message: "Post unliked successfully",
      liked: false,
      changed: true,
    });
  } catch (error) {
    console.error("Unlike post error:", error);

    return res.status(500).json({
      message: "Failed to unlike post",
    });
  }
});

module.exports = router;
