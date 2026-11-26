const express = require("express");

const pool = require("../db");
const Q = require("../db/queries");
const requireAuth = require("../middleware/authMiddleware");

const { parseId, parseText } = require("../utils/validation");

const router = express.Router();

// All comment routes require authentication.
router.use(requireAuth);

// GET /api/comments/post/:postId
router.get("/post/:postId", async (req, res) => {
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

    const result = await pool.query(Q.comments.forPost, [postId]);

    return res.json({
      comments: result.rows,
    });
  } catch (error) {
    console.error("Retrieve comments error:", error);

    return res.status(500).json({
      message: "Failed to retrieve comments",
    });
  }
});

// POST /api/comments
router.post("/", async (req, res) => {
  try {
    const postId = parseId(req.body?.post_id);
    const content = parseText(req.body?.content, 1000);

    if (postId === null) {
      return res.status(400).json({
        message: "Invalid post ID",
      });
    }

    if (content === null) {
      return res.status(400).json({
        message: "Invalid comment content",
      });
    }

    const result = await pool.query(Q.comments.create, [
      postId,
      req.user.userId,
      content,
    ]);

    return res.status(201).json({
      message: "Comment created successfully",
      comment: result.rows[0],
    });
  } catch (error) {
    if (error.code === "23503") {
      return res.status(404).json({
        message: "Post or user not found",
      });
    }

    console.error("Create comment error:", error);

    return res.status(500).json({
      message: "Failed to create comment",
    });
  }
});

// PATCH /api/comments/:id
router.patch("/:id", async (req, res) => {
  try {
    const commentId = parseId(req.params.id);
    const content = parseText(req.body?.content, 1000);

    if (commentId === null) {
      return res.status(400).json({
        message: "Invalid comment ID",
      });
    }

    if (content === null) {
      return res.status(400).json({
        message: "Invalid comment content",
      });
    }

    const result = await pool.query(Q.comments.update, [
      commentId,
      req.user.userId,
      content,
    ]);

    if (result.rowCount === 0) {
      return res.status(404).json({
        message: "Comment not found or access denied",
      });
    }

    return res.json({
      message: "Comment updated successfully",
      comment: result.rows[0],
    });
  } catch (error) {
    console.error("Update comment error:", error);

    return res.status(500).json({
      message: "Failed to update comment",
    });
  }
});

// DELETE /api/comments/:id
router.delete("/:id", async (req, res) => {
  try {
    const commentId = parseId(req.params.id);

    if (commentId === null) {
      return res.status(400).json({
        message: "Invalid comment ID",
      });
    }

    const result = await pool.query(Q.comments.remove, [
      commentId,
      req.user.userId,
    ]);

    if (result.rowCount === 0) {
      return res.status(404).json({
        message: "Comment not found or access denied",
      });
    }

    return res.json({
      message: "Comment deleted successfully",
    });
  } catch (error) {
    console.error("Delete comment error:", error);

    return res.status(500).json({
      message: "Failed to delete comment",
    });
  }
});

module.exports = router;
